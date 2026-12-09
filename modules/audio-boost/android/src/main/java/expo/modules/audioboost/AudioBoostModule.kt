package expo.modules.audioboost

import android.media.audiofx.LoudnessEnhancer
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.ConcurrentHashMap

class AudioBoostModule : Module() {
  private val enhancers = ConcurrentHashMap<Int, LoudnessEnhancer>()
  private val lock = Any()

  override fun definition() = ModuleDefinition {
    Name("AudioBoost")

    Function("setBoost") { sessionId: Int, gainMb: Int ->
      if (sessionId <= 0) {
        return@Function false
      }
      val clampedGainMb = gainMb.coerceIn(0, MAX_GAIN_MB)
      synchronized(lock) {
        if (clampedGainMb == 0) {
          releaseSessionLocked(sessionId)
          return@Function true
        }

        val existing = enhancers[sessionId]
        val enhancer = try {
          existing ?: LoudnessEnhancer(sessionId)
        } catch (_: UnsupportedOperationException) {
          return@Function false
        } catch (_: RuntimeException) {
          return@Function false
        }

        try {
          enhancer.setTargetGain(clampedGainMb)
          enhancer.enabled = true
          if (existing == null) {
            enhancers[sessionId] = enhancer
          }
          true
        } catch (_: UnsupportedOperationException) {
          if (existing == null) {
            safeRelease(enhancer)
          } else {
            releaseSessionLocked(sessionId)
          }
          false
        } catch (_: RuntimeException) {
          if (existing == null) {
            safeRelease(enhancer)
          } else {
            releaseSessionLocked(sessionId)
          }
          false
        }
      }
    }

    Function("release") { sessionId: Int ->
      if (sessionId <= 0) {
        return@Function
      }
      synchronized(lock) {
        releaseSessionLocked(sessionId)
      }
    }

    OnDestroy {
      synchronized(lock) {
        val values = enhancers.values.toList()
        enhancers.clear()
        for (enhancer in values) {
          safeRelease(enhancer)
        }
      }
    }
  }

  private fun releaseSessionLocked(sessionId: Int) {
    val existing = enhancers.remove(sessionId) ?: return
    safeRelease(existing)
  }

  private fun safeRelease(enhancer: LoudnessEnhancer) {
    try {
      enhancer.enabled = false
    } catch (_: RuntimeException) {
      // Ignore audio effect state errors during teardown.
    }
    try {
      enhancer.release()
    } catch (_: RuntimeException) {
      // Ignore audio effect release errors during teardown.
    }
  }

  companion object {
    private const val MAX_GAIN_MB = 1500
  }
}
