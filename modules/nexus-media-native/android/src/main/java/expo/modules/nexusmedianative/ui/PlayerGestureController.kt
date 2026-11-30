package expo.modules.nexusmedianative.ui

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.media.AudioManager
import android.view.MotionEvent
import android.view.View
import android.view.ViewConfiguration
import android.view.Window
import android.view.WindowManager
import kotlin.math.abs
import kotlin.math.roundToInt

/**
 * Vertical swipe controls shared by the Media3 and YouTube playback surfaces.
 * The original window brightness is restored when the player is disposed.
 */
internal class PlayerGestureController(
  context: Context,
  private val window: Window?,
  private val onFeedback: (String) -> Unit,
) {
  private enum class Side { NONE, BRIGHTNESS, VOLUME }

  private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  private val touchSlop = ViewConfiguration.get(context).scaledTouchSlop
  private val originalScreenBrightness = window?.attributes?.screenBrightness
  private var side = Side.NONE
  private var startX = 0f
  private var startY = 0f
  private var startBrightness = 0.5f
  private var startVolume = 0
  private var gestureActive = false

  fun onTouch(view: View, event: MotionEvent): Boolean {
    when (event.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        startX = event.x
        startY = event.y
        side = if (event.x < view.width / 2f) Side.BRIGHTNESS else Side.VOLUME
        startBrightness = currentBrightness()
        startVolume = audioManager.getStreamVolume(AudioManager.STREAM_MUSIC)
        gestureActive = false
        return false
      }

      MotionEvent.ACTION_MOVE -> {
        val deltaX = event.x - startX
        val deltaY = event.y - startY
        if (!gestureActive) {
          if (abs(deltaY) <= touchSlop || abs(deltaY) <= abs(deltaX)) return false
          gestureActive = true
        }
        when (side) {
          Side.BRIGHTNESS -> updateBrightness(deltaY, view.height)
          Side.VOLUME -> updateVolume(deltaY, view.height)
          Side.NONE -> Unit
        }
        return true
      }

      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> {
        val consumed = gestureActive
        side = Side.NONE
        gestureActive = false
        return consumed
      }
    }
    return gestureActive
  }

  fun dispose() {
    if (window != null && originalScreenBrightness != null) {
      window.attributes = window.attributes.apply {
        screenBrightness = originalScreenBrightness
      }
    }
  }

  private fun currentBrightness(): Float {
    val configured = window?.attributes?.screenBrightness ?: WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE
    return if (configured < 0f) 0.5f else configured.coerceIn(0.02f, 1f)
  }

  private fun updateBrightness(deltaY: Float, viewHeight: Int) {
    val height = viewHeight.coerceAtLeast(1)
    val brightness = (startBrightness - deltaY / height).coerceIn(0.02f, 1f)
    window?.let { currentWindow ->
      currentWindow.attributes = currentWindow.attributes.apply {
        screenBrightness = brightness
      }
    }
    onFeedback("Brilho ${(brightness * 100).roundToInt()}%")
  }

  private fun updateVolume(deltaY: Float, viewHeight: Int) {
    val maxVolume = audioManager.getStreamMaxVolume(AudioManager.STREAM_MUSIC).coerceAtLeast(1)
    val height = viewHeight.coerceAtLeast(1)
    val volume = (startVolume - (deltaY / height * maxVolume)).roundToInt().coerceIn(0, maxVolume)
    audioManager.setStreamVolume(AudioManager.STREAM_MUSIC, volume, 0)
    onFeedback("Volume ${(volume * 100f / maxVolume).roundToInt()}%")
  }
}

internal tailrec fun Context.findPlayerActivity(): Activity? = when (this) {
  is Activity -> this
  is ContextWrapper -> baseContext.findPlayerActivity()
  else -> null
}
