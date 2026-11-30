package expo.modules.nexusmedianative.ui

import android.annotation.SuppressLint
import android.view.MotionEvent
import android.view.ViewGroup
import android.webkit.WebChromeClient
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import androidx.compose.ui.viewinterop.AndroidView
import expo.modules.nexusmedianative.data.YouTubeVideo

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun YouTubeVideoPlayerScreen(video: YouTubeVideo, onClose: () -> Unit) {
  BackHandler(onBack = onClose)
  val context = LocalContext.current
  var gestureFeedback by remember(video.videoId) { mutableStateOf<String?>(null) }
  val gestureController = remember(context, video.videoId) {
    PlayerGestureController(context, context.findPlayerActivity()?.window) { gestureFeedback = it }
  }
  DisposableEffect(gestureController) {
    onDispose { gestureController.dispose() }
  }
  LaunchedEffect(gestureFeedback) {
    if (gestureFeedback != null) {
      delay(850)
      gestureFeedback = null
    }
  }
  var controlsVisible by remember(video.videoId) { mutableStateOf(true) }
  var controlsLocked by remember(video.videoId) { mutableStateOf(false) }
  var interactionTick by remember(video.videoId) { mutableIntStateOf(0) }

  LaunchedEffect(controlsVisible, controlsLocked, interactionTick) {
    if (controlsVisible && !controlsLocked) {
      delay(5_000)
      controlsVisible = false
    }
  }

  Box(Modifier.fillMaxSize().background(Color.Black)) {
    AndroidView(
      modifier = Modifier.fillMaxSize(),
      factory = { ctx ->
        WebView(ctx).apply {
          layoutParams = ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
          settings.javaScriptEnabled = true
          settings.domStorageEnabled = true
          settings.mediaPlaybackRequiresUserGesture = false
          webChromeClient = WebChromeClient()
          webViewClient = WebViewClient()
          val safeId = video.videoId.filter { it.isLetterOrDigit() || it == '-' || it == '_' }
          val html = """
            <!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1"></head>
            <body style="margin:0;background:#000"><iframe width="100%" height="100%" style="position:absolute;inset:0;border:0"
            src="https://www.youtube-nocookie.com/embed/$safeId?autoplay=1&playsinline=1" title="YouTube video player"
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></body></html>
          """.trimIndent()
          loadDataWithBaseURL("https://www.youtube-nocookie.com", html, "text/html", "UTF-8", null)
        }
      },
      update = { webView ->
        webView.setOnTouchListener { touchedView, event ->
          if (controlsLocked) {
            true
          } else {
            if (event.action == MotionEvent.ACTION_DOWN) {
              controlsVisible = true
              interactionTick++
            }
            gestureController.onTouch(touchedView, event)
          }
        }
      },
      onRelease = { webView ->
        webView.setOnTouchListener(null)
        webView.stopLoading()
        webView.destroy()
      },
    )
    if (controlsVisible) {
      androidx.compose.foundation.layout.Row(
        modifier = Modifier.fillMaxWidth().align(Alignment.TopCenter).background(Color.Black.copy(alpha = 0.58f)).padding(8.dp),
        verticalAlignment = Alignment.CenterVertically,
      ) {
        IconButton(onClick = onClose) {
          Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Fechar vídeo", tint = Color.White)
        }
        Text(video.title, modifier = Modifier.weight(1f), color = Color.White, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
        PlayerLockButton(locked = controlsLocked) {
          controlsLocked = !controlsLocked
          controlsVisible = !controlsLocked
          interactionTick++
        }
      }
    } else if (controlsLocked) {
      Surface(
        modifier = Modifier.align(Alignment.TopEnd).padding(8.dp),
        color = Color.Black.copy(alpha = 0.58f),
        shape = MaterialTheme.shapes.small,
      ) {
        PlayerLockButton(locked = true) {
          controlsLocked = false
          controlsVisible = true
          interactionTick++
        }
      }
    }
    gestureFeedback?.let { feedback ->
      Surface(
        modifier = Modifier.align(Alignment.Center),
        color = Color.Black.copy(alpha = 0.72f),
        shape = MaterialTheme.shapes.medium,
      ) {
        Text(
          text = feedback,
          color = Color.White,
          style = MaterialTheme.typography.titleMedium,
          modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp),
        )
      }
    }
  }
}
