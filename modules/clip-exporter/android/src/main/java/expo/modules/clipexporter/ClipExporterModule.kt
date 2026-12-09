package expo.modules.clipexporter

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.media.MediaMuxer
import android.net.Uri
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
      if (!startMs.isFinite() || !endMs.isFinite() || endMs <= startMs) {
        throw IllegalArgumentException("Invalid clip range: startMs=$startMs, endMs=$endMs")
      }

      val startUs = (startMs.coerceAtLeast(0.0) * 1000.0).toLong()
      val endUs = (endMs * 1000.0).toLong()

      val destPath = Uri.decode(outPath.removePrefix("file://"))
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
        if (sourceUri.startsWith("file://")) {
          extractor.setDataSource(Uri.decode(sourceUri.removePrefix("file://")))
        } else {
          extractor.setDataSource(context, Uri.parse(sourceUri), null)
        }

        muxer = MediaMuxer(tempFile.absolutePath, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)

        val trackIndexMap = HashMap<Int, Int>()
        var hasVideo = false
        var hasAudio = false
        var maxBufferSize = DEFAULT_BUFFER_SIZE
        var rotation: Int? = null

        for (i in 0 until extractor.trackCount) {
          val format = extractor.getTrackFormat(i)
          val mime = format.getString(MediaFormat.KEY_MIME) ?: continue
          val isVideo = mime.startsWith("video/")
          val isAudio = mime.startsWith("audio/")

          if (isVideo && !hasVideo) {
            val muxerTrack = try {
              muxer.addTrack(format)
            } catch (_: Throwable) {
              continue
            }
            trackIndexMap[i] = muxerTrack
            extractor.selectTrack(i)
            hasVideo = true
            if (format.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) {
              maxBufferSize = max(maxBufferSize, format.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE))
            }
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
            if (format.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) {
              maxBufferSize = max(maxBufferSize, format.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE))
            }
          }
        }

        if (trackIndexMap.isEmpty()) {
          throw IOException("No compatible video or audio tracks found in $sourceUri")
        }

        val resolvedRotation = rotation ?: readRotationHint(context, sourceUri)
        if (resolvedRotation != null && resolvedRotation in VALID_ROTATIONS) {
          muxer.setOrientationHint(resolvedRotation)
        }

        extractor.seekTo(startUs, MediaExtractor.SEEK_TO_PREVIOUS_SYNC)

        muxer.start()
        muxerStarted = true

        val buffer = ByteBuffer.allocate(maxBufferSize)
        val bufferInfo = MediaCodec.BufferInfo()
        val finishedTracks = HashSet<Int>(trackIndexMap.size)
        var baseTimeUs = -1L
        var lastWrittenUs = 0L
        var wroteSamples = false

        while (true) {
          val trackIndex = extractor.sampleTrackIndex
          if (trackIndex < 0) break

          val muxerTrack = trackIndexMap[trackIndex]
          if (muxerTrack == null) {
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

          buffer.clear()
          val sampleSize = extractor.readSampleData(buffer, 0)
          if (sampleSize < 0) break

          if (baseTimeUs < 0L) {
            baseTimeUs = sampleTimeUs
          }
          val rebasedUs = (sampleTimeUs - baseTimeUs).coerceAtLeast(0L)
          if (rebasedUs > lastWrittenUs) {
            lastWrittenUs = rebasedUs
          }

          val extractorFlags = extractor.sampleFlags
          var codecFlags = 0
          if ((extractorFlags and MediaExtractor.SAMPLE_FLAG_SYNC) != 0) {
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
          "uri" to "file://$destPath",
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
      if (sourceUri.startsWith("file://")) {
        retriever.setDataSource(Uri.decode(sourceUri.removePrefix("file://")))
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

  companion object {
    private const val DEFAULT_BUFFER_SIZE = 1024 * 1024
    private const val INTERLEAVE_GRACE_US = 1_000_000L
    private val VALID_ROTATIONS = setOf(0, 90, 180, 270)
  }
}
