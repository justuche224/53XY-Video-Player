package expo.modules.clipexporter

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.media.MediaMuxer
import android.net.Uri
import android.os.Build
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.IOException
import java.nio.ByteBuffer
import kotlin.math.max

class ClipExporterModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("ClipExporter")

    /**
     * Losslessly remuxes the video and audio tracks of [sourceUri] between
     * [startMs] and [endMs] into an MP4 at [outPath] using Android's
     * MediaExtractor + MediaMuxer (keyframe-aligned seek, PTS rebased to 0,
     * atomic temp-file write).
     *
     * Runs on [appContext.backgroundCoroutineScope] so remuxing never blocks
     * the shared `Queues.DEFAULT` HandlerThread.
     */
    AsyncFunction("exportClip") { sourceUri: String, startMs: Double, endMs: Double, outPath: String ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      if (!(startMs.isFinite() && endMs.isFinite() && startMs >= 0.0 && endMs > startMs)) {
        throw IllegalArgumentException("Invalid clip range: startMs=$startMs, endMs=$endMs")
      }

      val startUs = (startMs * 1000.0).toLong()
      val endUs = (endMs * 1000.0).toLong()

      val destPath = resolveDestPath(outPath)
      val destFile = File(destPath)
      val parent = destFile.parentFile
      if (parent != null && !parent.exists() && !parent.mkdirs() && !parent.exists()) {
        throw IOException("Could not create clip output directory: ${parent.path}")
      }

      val tempFile = File.createTempFile(".tmp-clip-", ".mp4", parent)
      var renamed = false
      var extractor: MediaExtractor? = null
      var muxer: MediaMuxer? = null
      var muxerStarted = false

      try {
        extractor = MediaExtractor()
        val sourcePath = resolveLocalSourcePath(sourceUri)
        if (sourcePath != null) {
          extractor.setDataSource(sourcePath)
        } else {
          extractor.setDataSource(context, Uri.parse(sourceUri), null)
        }

        muxer = MediaMuxer(tempFile.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)

        val trackIndexMap = HashMap<Int, Int>()
        var hasVideo = false
        var sawVideoTrack = false
        var videoTrackIndex = -1
        var hasAudio = false
        var maxBufferSize = DEFAULT_BUFFER_SIZE
        var rotation: Int? = null

        for (i in 0 until extractor.trackCount) {
          val format = extractor.getTrackFormat(i)
          val mime = format.getString(MediaFormat.KEY_MIME) ?: continue
          val isVideo = mime.startsWith("video/")
          val isAudio = mime.startsWith("audio/")

          if (isVideo && !hasVideo) {
            sawVideoTrack = true
            val muxerTrack = try {
              muxer.addTrack(format)
            } catch (_: Throwable) {
              continue
            }
            trackIndexMap[i] = muxerTrack
            extractor.selectTrack(i)
            hasVideo = true
            videoTrackIndex = i
            readMaxInputSize(format)?.let { maxBufferSize = max(maxBufferSize, it) }
            if (format.containsKey(MediaFormat.KEY_ROTATION)) {
              rotation = format.getInteger(MediaFormat.KEY_ROTATION)
            }
          } else if (isAudio && !hasAudio) {
            // Some containers carry audio codecs MP4 muxer cannot store (e.g. AC-3/DTS).
            // Skip unsupported audio rather than failing the whole clip export.
            val muxerTrack = try {
              muxer.addTrack(format)
            } catch (_: Throwable) {
              continue
            }
            trackIndexMap[i] = muxerTrack
            extractor.selectTrack(i)
            hasAudio = true
            readMaxInputSize(format)?.let { maxBufferSize = max(maxBufferSize, it) }
          }
        }

        if (sawVideoTrack && !hasVideo) {
          // Never silently produce an audio-only MP4 from a video source.
          throw IOException("Video codec is not supported for MP4 clip export")
        }

        if (trackIndexMap.isEmpty()) {
          throw IOException("No compatible video or audio tracks found in $sourceUri")
        }

        val resolvedRotation = rotation ?: readRotationHint(context, sourceUri)
        if (resolvedRotation != null && resolvedRotation in VALID_ROTATIONS) {
          muxer.setOrientationHint(resolvedRotation)
        }

        muxer.start()
        muxerStarted = true

        var buffer = ByteBuffer.allocate(maxBufferSize.coerceIn(DEFAULT_BUFFER_SIZE, MAX_BUFFER_SIZE))
        val bufferInfo = MediaCodec.BufferInfo()
        val finishedTracks = HashSet<Int>(trackIndexMap.size)
        val lastPtsByTrack = HashMap<Int, Long>(trackIndexMap.size)
        var baseTimeUs = -1L
        var lastWrittenUs = 0L
        var wroteSamples = false
        // First pass anchors on a flagged video sync sample. Some extractor /
        // container combinations (certain MPEG-TS, odd MKV remuxes) never set
        // SAMPLE_FLAG_SYNC; nothing is written before the anchor, so the muxer
        // is still empty and a second pass may anchor on the first video
        // sample after the keyframe seek instead of failing the export.
        var requireSyncAnchor = true
        var sawUnflaggedVideo = false

        passLoop@ while (true) {
          extractor.seekTo(startUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)
          finishedTracks.clear()
          lastPtsByTrack.clear()
          baseTimeUs = -1L
          lastWrittenUs = 0L
          sawUnflaggedVideo = false

          while (true) {
            val trackIndex = extractor.sampleTrackIndex
            if (trackIndex < 0) break

            val muxerTrack = trackIndexMap[trackIndex]
            if (muxerTrack == null) {
              extractor.advance()
              continue
            }

            // Once a track has passed endUs, drop all of its later samples (e.g.
            // B-frames that would otherwise dangle after a skipped P-frame).
            if (trackIndex in finishedTracks) {
              extractor.advance()
              continue
            }

            val sampleTimeUs = extractor.sampleTime
            if (sampleTimeUs < 0L) {
              extractor.advance()
              continue
            }

            if (sampleTimeUs > endUs) {
              finishedTracks.add(trackIndex)
              if (finishedTracks.size >= trackIndexMap.size || sampleTimeUs > endUs + INTERLEAVE_GRACE_US) {
                break
              }
              extractor.advance()
              continue
            }

            val isVideoSample = trackIndex == videoTrackIndex
            var isSync = (extractor.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC) != 0

            if (baseTimeUs < 0L) {
              // With a video track, anchor the clip to its first sync frame so the
              // output starts decodable; drop pre-roll audio/non-sync samples.
              if (hasVideo && isVideoSample && !isSync && !requireSyncAnchor) {
                // Fallback pass: trust the keyframe seek's landing sample.
                isSync = true
              }
              if (hasVideo && !(isVideoSample && isSync)) {
                if (isVideoSample) sawUnflaggedVideo = true
                extractor.advance()
                continue
              }
              baseTimeUs = sampleTimeUs
            }
            if (sampleTimeUs < baseTimeUs) {
              extractor.advance()
              continue
            }

            // Audio PTS must be monotonic for MediaMuxer; video may legitimately
            // be out of order in decode order (B-frames).
            if (!isVideoSample) {
              val lastAudioPts = lastPtsByTrack[trackIndex]
              if (lastAudioPts != null && sampleTimeUs < lastAudioPts) {
                extractor.advance()
                continue
              }
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
              val neededLong = extractor.sampleSize
              if (neededLong > MAX_BUFFER_SIZE.toLong()) {
                throw IOException("Sample of $neededLong bytes exceeds clip export buffer limit")
              }
              val needed = neededLong.toInt()
              if (needed > buffer.capacity()) {
                val newCapacity = max(needed, buffer.capacity() * 2).coerceAtMost(MAX_BUFFER_SIZE)
                buffer = ByteBuffer.allocate(newCapacity)
              }
            }

            buffer.clear()
            val sampleSize = extractor.readSampleData(buffer, 0)
            if (sampleSize < 0) break

            lastPtsByTrack[trackIndex] = sampleTimeUs
            val rebasedUs = (sampleTimeUs - baseTimeUs).coerceAtLeast(0L)
            if (rebasedUs > lastWrittenUs) {
              lastWrittenUs = rebasedUs
            }

            var codecFlags = 0
            if (isSync) {
              codecFlags = codecFlags or MediaCodec.BUFFER_FLAG_KEY_FRAME
            }

            bufferInfo.offset = 0
            bufferInfo.size = sampleSize
            bufferInfo.presentationTimeUs = rebasedUs
            bufferInfo.flags = codecFlags

            muxer.writeSampleData(muxerTrack, buffer, bufferInfo)
            wroteSamples = true
            extractor.advance()
          }

          if (!wroteSamples && hasVideo && requireSyncAnchor && sawUnflaggedVideo) {
            requireSyncAnchor = false
            continue@passLoop
          }
          break@passLoop
        }

        if (!wroteSamples) {
          throw IOException("No media samples found in range [$startMs, $endMs]")
        }

        // Finalize the MP4 (writes the moov atom) before renaming into place.
        muxer.stop()
        muxerStarted = false
        muxer.release()
        muxer = null

        if (!tempFile.renameTo(destFile)) {
          if (destFile.exists() && !destFile.delete()) {
            throw IOException("Could not replace existing clip: $destPath")
          }
          if (!tempFile.renameTo(destFile)) {
            throw IOException("Could not rename temp clip to $destPath")
          }
        }
        renamed = true

        mapOf(
          "uri" to Uri.fromFile(destFile).toString(),
          "durationMs" to (lastWrittenUs / 1000.0),
        )
      } finally {
        if (muxer != null) {
          if (muxerStarted) {
            runCatching { muxer.stop() }
          }
          runCatching { muxer.release() }
        }
        runCatching { extractor?.release() }
        if (!renamed) {
          tempFile.delete()
        }
      }
    }.runOnQueue(appContext.backgroundCoroutineScope)
  }

  private fun readRotationHint(context: Context, sourceUri: String): Int? {
    val retriever = MediaMetadataRetriever()
    return try {
      val sourcePath = resolveLocalSourcePath(sourceUri)
      if (sourcePath != null) {
        retriever.setDataSource(sourcePath)
      } else {
        retriever.setDataSource(context, Uri.parse(sourceUri))
      }
      retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull()
    } catch (_: Throwable) {
      null
    } finally {
      runCatching { retriever.release() }
    }
  }

  private fun readMaxInputSize(format: MediaFormat): Int? {
    if (!format.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) return null
    return runCatching { format.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE) }.getOrNull()
  }

  /**
   * Returns a filesystem path for local sources (`file://` URIs or absolute
   * paths), or null for anything that must go through a ContentResolver.
   * `file://` URIs are percent-decoded only when the decoded path exists, so
   * literal `%` characters in real filenames still resolve.
   */
  private fun resolveLocalSourcePath(uri: String): String? {
    if (uri.startsWith("file://")) {
      val raw = uri.removePrefix("file://")
      val decoded = Uri.decode(raw)
      return if (File(decoded).exists()) decoded else raw
    }
    if (uri.startsWith("/")) {
      return uri
    }
    return null
  }

  /**
   * Resolves the output path. The file itself usually does not exist yet, so
   * a decoded `file://` path is preferred unless only the raw path's parent
   * directory exists.
   */
  private fun resolveDestPath(outPath: String): String {
    if (!outPath.startsWith("file://")) {
      return outPath
    }
    val raw = outPath.removePrefix("file://")
    val decoded = Uri.decode(raw)
    if (decoded == raw) return raw
    val decodedParentExists = File(decoded).parentFile?.exists() == true
    val rawParentExists = File(raw).parentFile?.exists() == true
    return if (!decodedParentExists && rawParentExists) raw else decoded
  }

  companion object {
    private const val DEFAULT_BUFFER_SIZE = 1024 * 1024
    private const val MAX_BUFFER_SIZE = 16 * 1024 * 1024
    private const val INTERLEAVE_GRACE_US = 1_000_000L
    private val VALID_ROTATIONS = setOf(0, 90, 180, 270)
  }
}
