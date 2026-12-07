package expo.modules.framegrabber

import android.graphics.Bitmap
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import java.io.File
import java.io.FileOutputStream
import kotlin.math.max

class GrabOptions : Record {
  @Field var positionsMs: List<Double> = emptyList()
  @Field var targetWidth: Int = 640
  @Field var minScore: Double = 0.0
  @Field var quality: Double = 0.8
  @Field var outPath: String = ""
  /**
   * Seek to the exact frame instead of the nearest keyframe. Costs a decode
   * forward from the preceding keyframe, so it is opt-in: poster frames and
   * scrub previews do not care which frame in the neighbourhood they get, and
   * a saved moment cares about nothing else.
   */
  @Field var exact: Boolean = false
}

class FrameGrabberModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("FrameGrabber")

    /**
     * Walks `positionsMs` in order and stops at the first frame scoring at least
     * `minScore`, so the common case costs a single decode. If nothing clears the
     * bar, the best-scoring candidate is written anyway — a mediocre frame beats a
     * blank tile. Returns null only when no position decodes at all.
     *
     * Runs on [appContext.backgroundCoroutineScope] rather than the implicit
     * `Queues.DEFAULT`: decoding + scoring several keyframes can take hundreds of ms
     * to seconds on large/high-res sources, and `Queues.DEFAULT` is a single
     * app-wide `HandlerThread` shared by every Expo module's `AsyncFunction`.
     * Staying on it would starve unrelated native calls (expo-file-system,
     * expo-media-library, expo-brightness, ...) during a library-wide sweep.
     */
    AsyncFunction("grabFrame") { sourceUri: String, options: GrabOptions ->
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val retriever = MediaMetadataRetriever()
      try {
        // expo-media-library percent-encodes its `file://` uris, so a path segment
        // like `His and Hers` arrives as `His%20and%20Hers` and must be decoded
        // before it names a real file. Uri.decode() is the right tool and not
        // Uri.parse().getPath(): the latter also applies uri *structure*, so a
        // filename containing `#` or `?` would be truncated at a phantom fragment
        // or query. Uri.decode only reverses %XX escapes, which is exactly the one
        // transformation the encoder applied. Other schemes (`content://`) still
        // need real Uri resolution via the ContentResolver.
        if (sourceUri.startsWith("file://")) {
          retriever.setDataSource(Uri.decode(sourceUri.removePrefix("file://")))
        } else {
          retriever.setDataSource(context, Uri.parse(sourceUri))
        }

        var bestBitmap: Bitmap? = null
        var bestScore = -1.0
        var bestPositionMs = 0.0

        try {
          for (positionMs in options.positionsMs) {
            val bitmap =
              grabScaled(retriever, (positionMs * 1000).toLong(), options.targetWidth, options.exact)
                ?: continue
            val score = try {
              FrameScorer.score(bitmap)
            } catch (t: Throwable) {
              bitmap.recycle()
              throw t
            }
            if (score > bestScore) {
              bestBitmap?.recycle()
              bestBitmap = bitmap
              bestScore = score
              bestPositionMs = positionMs
            } else {
              bitmap.recycle()
            }
            if (score >= options.minScore) break
          }

          val winner = bestBitmap ?: return@AsyncFunction null
          val path = options.outPath.removePrefix("file://")
          writeJpeg(winner, path, options.quality)

          mapOf(
            "uri" to "file://$path",
            "positionMs" to bestPositionMs,
            "score" to bestScore,
          )
        } finally {
          bestBitmap?.recycle()
        }
      } finally {
        runCatching { retriever.release() }
      }
    }.runOnQueue(appContext.backgroundCoroutineScope)
  }

  /**
   * `exact = false` uses OPTION_CLOSEST_SYNC, which snaps to the nearest
   * keyframe — sub-second precision is irrelevant for a poster frame and exact
   * seeking is dramatically slower. `exact = true` uses OPTION_CLOSEST and pays
   * that cost, which is what a saved moment needs: at a 5-10s GOP the keyframe
   * next to the user's position can be an entirely different shot.
   *
   * The scale box is square so the aspect-preserving fit yields `targetWidth`
   * for landscape video and caps height for portrait.
   */
  private fun grabScaled(
    retriever: MediaMetadataRetriever,
    timeUs: Long,
    targetWidth: Int,
    exact: Boolean,
  ): Bitmap? {
    val safeWidth = targetWidth.coerceAtLeast(1)
    val option =
      if (exact) MediaMetadataRetriever.OPTION_CLOSEST
      else MediaMetadataRetriever.OPTION_CLOSEST_SYNC
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      return retriever.getScaledFrameAtTime(timeUs, option, safeWidth, safeWidth)
    }
    val full = retriever.getFrameAtTime(timeUs, option) ?: return null
    // Fit inside a safeWidth x safeWidth box on the longer edge, matching the
    // API >= O_MR1 path above. Scaling by width alone overshoots for portrait video:
    // a 1080x1920 source at targetWidth=640 would come out 640x1137 (longest edge
    // 1137, ~3.2x the intended pixel area) instead of 360x640.
    val longerEdge = max(full.width, full.height)
    if (longerEdge <= safeWidth) return full
    val scale = safeWidth.toFloat() / longerEdge
    val width = (full.width * scale).toInt().coerceAtLeast(1)
    val height = (full.height * scale).toInt().coerceAtLeast(1)
    val scaled = try {
      Bitmap.createScaledBitmap(full, width, height, true)
    } catch (t: Throwable) {
      full.recycle()
      throw t
    }
    if (scaled !== full) full.recycle()
    return scaled
  }

  private fun writeJpeg(bitmap: Bitmap, path: String, quality: Double) {
    val file = File(path)
    val parent = file.parentFile
    if (parent != null && !parent.exists() && !parent.mkdirs() && !parent.exists()) {
      // mkdirs() can race with another writer and return false even though the
      // directory now exists; only fail loudly if it's genuinely still missing.
      throw java.io.IOException("Could not create thumbnail directory: ${parent.path}")
    }
    // Write to a sibling temp file and atomically rename so a process kill or
    // concurrent reader never sees a truncated JPEG on disk.
    val tempFile = File.createTempFile(".tmp-", ".jpg", parent)
    var renamed = false
    try {
      val ok = FileOutputStream(tempFile).use { out ->
        bitmap.compress(Bitmap.CompressFormat.JPEG, (quality * 100).toInt().coerceIn(1, 100), out)
      }
      if (!ok) {
        throw java.io.IOException("Bitmap.compress returned false for $path")
      }
      if (!tempFile.renameTo(file)) {
        // Fallback when target exists on filesystems that refuse overwrite rename.
        if (file.exists() && !file.delete()) {
          throw java.io.IOException("Could not replace existing file: $path")
        }
        if (!tempFile.renameTo(file)) {
          throw java.io.IOException("Could not rename temp thumbnail to $path")
        }
      }
      renamed = true
    } finally {
      if (!renamed) tempFile.delete()
    }
  }
}
