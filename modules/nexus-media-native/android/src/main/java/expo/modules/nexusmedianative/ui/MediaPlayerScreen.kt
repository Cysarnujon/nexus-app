package expo.modules.nexusmedianative.ui

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.ActivityInfo
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.annotation.OptIn
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Audiotrack
import androidx.compose.material.icons.filled.Subtitles
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.C
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.trackselection.DefaultTrackSelector
import androidx.media3.ui.PlayerView
import androidx.media3.ui.TrackSelectionDialogBuilder
import expo.modules.nexusmedianative.data.PlaybackTarget
import expo.modules.nexusmedianative.data.M3uChannel
import expo.modules.nexusmedianative.data.EpgProgram
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive

/**
 * Full-screen Media3 (ExoPlayer) playback view supporting Jellyfin headers and M3U live streams.
 */
@OptIn(UnstableApi::class)
@Composable
fun MediaPlayerScreen(
  target: PlaybackTarget,
  onClose: () -> Unit,
  onProgress: (String?, Long, Long, Boolean) -> Unit,
  onCompleted: () -> Unit,
  showNextEpisode: Boolean,
  onNextEpisode: () -> Unit,
  liveChannels: List<M3uChannel> = emptyList(),
  epgPrograms: List<EpgProgram> = emptyList(),
) {
  val context = LocalContext.current
  val activity = remember(context) { context.findActivity() }
  var playerError by remember(target.streamUrl) { mutableStateOf<String?>(null) }
  var completionReported by remember(target.streamUrl) { mutableStateOf(false) }
  var controlsVisible by remember(target.streamUrl) { mutableStateOf(true) }
  var controlsLocked by remember(target.streamUrl) { mutableStateOf(false) }
  var playerView by remember(target.streamUrl) { mutableStateOf<PlayerView?>(null) }
  var gestureFeedback by remember(target.streamUrl) { mutableStateOf<String?>(null) }
  var epgVisible by remember(target.streamUrl) { mutableStateOf(false) }
  val gestureController = remember(context, activity) {
    PlayerGestureController(context, activity?.window) { gestureFeedback = it }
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
  val currentOnProgress by rememberUpdatedState(onProgress)
  val currentOnCompleted by rememberUpdatedState(onCompleted)
  val trackSelector = remember(target.streamUrl) { DefaultTrackSelector(context) }

  DisposableEffect(activity) {
    val previousOrientation = activity?.requestedOrientation
    val window = activity?.window
    val insetsController = window?.let { WindowInsetsControllerCompat(it, it.decorView) }
    activity?.requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE
    insetsController?.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
    insetsController?.hide(WindowInsetsCompat.Type.systemBars())
    onDispose {
      insetsController?.show(WindowInsetsCompat.Type.systemBars())
      if (previousOrientation != null) activity?.requestedOrientation = previousOrientation
    }
  }

  val exoPlayer = remember(target.streamUrl, target.headers, trackSelector) {
    val httpFactory = DefaultHttpDataSource.Factory()
      .setAllowCrossProtocolRedirects(true)
      .setUserAgent("NexusMedia/1.0")
    if (target.headers.isNotEmpty()) {
      httpFactory.setDefaultRequestProperties(target.headers)
    }

    ExoPlayer.Builder(context)
      .setTrackSelector(trackSelector)
      .setMediaSourceFactory(DefaultMediaSourceFactory(httpFactory))
      .build()
      .apply {
        setMediaItem(MediaItem.fromUri(target.streamUrl))
        if (target.resumePositionMs > 0) seekTo(target.resumePositionMs)
        playWhenReady = true
        prepare()
      }
  }

  DisposableEffect(exoPlayer) {
    val listener = object : Player.Listener {
      override fun onPlayerError(error: PlaybackException) {
        playerError = error.localizedMessage ?: "Erro ao reproduzir mídia (${error.errorCodeName})."
      }

      override fun onPlaybackStateChanged(playbackState: Int) {
        if (playbackState == Player.STATE_ENDED && !completionReported) {
          completionReported = true
          currentOnCompleted()
        }
      }

      override fun onIsPlayingChanged(isPlaying: Boolean) {
        if (!isPlaying && exoPlayer.currentPosition > 0) {
          currentOnProgress(target.jellyfinItemId, exoPlayer.currentPosition, exoPlayer.duration, false)
        }
      }
    }
    exoPlayer.addListener(listener)
    onDispose {
      exoPlayer.removeListener(listener)
      exoPlayer.release()
    }
  }

  LaunchedEffect(exoPlayer, target.jellyfinItemId) {
    while (isActive) {
      delay(15_000)
      if (exoPlayer.isPlaying) {
        currentOnProgress(target.jellyfinItemId, exoPlayer.currentPosition, exoPlayer.duration, false)
      }
    }
  }

  DisposableEffect(exoPlayer, target.jellyfinItemId) {
    onDispose {
      if (exoPlayer.currentPosition > 0) {
        currentOnProgress(target.jellyfinItemId, exoPlayer.currentPosition, exoPlayer.duration, false)
      }
    }
  }

  Box(
    modifier = Modifier
      .fillMaxSize()
      .background(Color.Black),
  ) {
    AndroidView(
      modifier = Modifier.fillMaxSize(),
      factory = { ctx ->
        PlayerView(ctx).apply {
          layoutParams = FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT,
          )
          useController = true
          controllerShowTimeoutMs = 5_000
          setControllerVisibilityListener(
             PlayerView.ControllerVisibilityListener { visibility: Int ->
               controlsVisible = visibility == View.VISIBLE
             }
           )
          player = exoPlayer
          setOnTouchListener { touchedView, event ->
            gestureController.onTouch(touchedView, event)
          }
          keepScreenOn = true
          playerView = this
          showController()
        }
      },
      update = { view ->
        if (view.player !== exoPlayer) {
          view.player = exoPlayer
        }
        view.controllerShowTimeoutMs = 5_000
        view.setOnTouchListener { touchedView, event ->
          gestureController.onTouch(touchedView, event)
        }
      },
    )

    if (target.isLive && controlsVisible) {
      Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.TopEnd) {
        TextButton(
          onClick = { epgVisible = !epgVisible },
          modifier = Modifier.padding(top = 8.dp, end = 12.dp),
        ) {
          Text(if (epgVisible) "Fechar EPG" else "EPG", color = Color.White)
        }
      }
    }

    if (target.isLive && epgVisible && !controlsLocked) {
      Surface(
        modifier = Modifier
          .align(Alignment.CenterStart)
          .fillMaxHeight(0.82f)
          .width(310.dp)
          .padding(start = 12.dp, top = 12.dp, bottom = 12.dp),
        color = Color.Black.copy(alpha = 0.78f),
        shape = MaterialTheme.shapes.large,
      ) {
        Column(
          modifier = Modifier.fillMaxSize().padding(14.dp),
          verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          Text("Guia de programação", color = Color.White, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
          Text("Canal atual: ${target.title}", color = Color.White.copy(alpha = 0.82f), style = MaterialTheme.typography.bodySmall)
          if (epgPrograms.isEmpty()) {
            Text("Sem programação carregada. Configure a URL XMLTV nas configurações da TV ao Vivo.", color = Color.White, style = MaterialTheme.typography.bodySmall)
          } else {
            val now = System.currentTimeMillis()
            val channelOrder = liveChannels
            androidx.compose.foundation.lazy.LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
              items(channelOrder, key = { it.id }) { channel ->
                val epgId = channel.tvgId ?: channel.name
                val current = epgPrograms.firstOrNull { it.channelId.equals(epgId, ignoreCase = true) && it.startMillis <= now && it.stopMillis > now }
                val next = epgPrograms.firstOrNull { it.channelId.equals(epgId, ignoreCase = true) && it.startMillis > now }
                Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                  Text(channel.name, color = Color.White, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodyMedium)
                  Text("Agora: ${current?.title ?: "Programação indisponível"}", color = Color.White.copy(alpha = 0.9f), style = MaterialTheme.typography.bodySmall)
                  Text("A seguir: ${next?.title ?: "Não informado"}", color = Color.White.copy(alpha = 0.68f), style = MaterialTheme.typography.bodySmall)
                  if (current != null) {
                    val progress = ((now - current.startMillis).toFloat() / (current.stopMillis - current.startMillis).coerceAtLeast(1L)).coerceIn(0f, 1f)
                    androidx.compose.material3.LinearProgressIndicator(progress = { progress }, modifier = Modifier.fillMaxWidth())
                  }
                }
              }
            }
          }
        }
      }
    }

    if (controlsLocked) {
      Box(
        modifier = Modifier.fillMaxSize().clickable { },
      )
    }

    if (controlsVisible || controlsLocked) {
      Row(
        modifier = Modifier
          .fillMaxWidth()
          .statusBarsPadding()
          .background(Color.Black.copy(alpha = 0.55f))
          .padding(horizontal = 8.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
      ) {
        if (controlsVisible) {
          IconButton(onClick = onClose) {
            Icon(
              imageVector = Icons.AutoMirrored.Filled.ArrowBack,
              contentDescription = "Fechar player",
              tint = Color.White,
            )
          }
          Column(modifier = Modifier.weight(1f)) {
            Text(
              text = target.title,
              color = Color.White,
              style = MaterialTheme.typography.titleMedium,
              fontWeight = FontWeight.Bold,
              maxLines = 1,
              overflow = TextOverflow.Ellipsis,
            )
            if (target.subtitle.isNotBlank()) {
              Text(
                text = target.subtitle,
                color = Color.White.copy(alpha = 0.78f),
                style = MaterialTheme.typography.bodySmall,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
              )
            }
          }
          IconButton(onClick = {
            TrackSelectionDialogBuilder(context, "Áudio", exoPlayer, C.TRACK_TYPE_AUDIO).build().show()
          }) {
            Icon(Icons.Default.Audiotrack, contentDescription = "Selecionar áudio", tint = Color.White)
          }
          IconButton(onClick = {
            TrackSelectionDialogBuilder(context, "Legendas", exoPlayer, C.TRACK_TYPE_TEXT)
              .setShowDisableOption(true)
              .build()
              .show()
          }) {
            Icon(Icons.Default.Subtitles, contentDescription = "Selecionar legendas", tint = Color.White)
          }
          if (showNextEpisode) {
            IconButton(onClick = onNextEpisode) {
              Icon(Icons.Default.SkipNext, contentDescription = "Próximo episódio", tint = Color.White)
            }
          }
        }
        PlayerLockButton(locked = controlsLocked) {
          controlsLocked = !controlsLocked
          if (controlsLocked) {
            playerView?.hideController()
            controlsVisible = false
          } else {
            playerView?.showController()
            controlsVisible = true
          }
        }
      }
    }

    playerError?.let { msg ->
      Surface(
        modifier = Modifier
          .align(Alignment.BottomCenter)
          .padding(16.dp),
        color = MaterialTheme.colorScheme.errorContainer,
        shape = MaterialTheme.shapes.medium,
      ) {
        Text(
          text = msg,
          color = MaterialTheme.colorScheme.onErrorContainer,
          style = MaterialTheme.typography.bodyMedium,
          modifier = Modifier.padding(12.dp),
        )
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

private tailrec fun Context.findActivity(): Activity? = when (this) {
  is Activity -> this
  is ContextWrapper -> baseContext.findActivity()
  else -> null
}
