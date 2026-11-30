package expo.modules.nexusmedianative

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import expo.modules.nexusmedianative.data.MainDestination
import expo.modules.nexusmedianative.ui.HomeScreen
import expo.modules.nexusmedianative.ui.MediaPlayerScreen
import expo.modules.nexusmedianative.ui.SettingsScreen

/**
 * Single-Activity Jetpack Compose host for the Nexus Media aggregator.
 */
class NexusMediaActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContent {
      MaterialTheme {
        NexusMediaApp(onExitToNexus = { finish() })
      }
    }
  }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun NexusMediaApp(
  onExitToNexus: () -> Unit,
  viewModel: NexusMediaViewModel = viewModel(),
) {
  val state by viewModel.uiState.collectAsStateWithLifecycle()
  val snackbarHostState = remember { SnackbarHostState() }

  val m3uPicker = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.OpenDocument(),
  ) { uri ->
    if (uri != null) viewModel.importM3uFromUri(uri)
  }

  val csvPicker = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.OpenDocument(),
  ) { uri ->
    if (uri != null) viewModel.importYouTubeCsvFromUri(uri)
  }

  LaunchedEffect(state.statusBanner) {
    val msg = state.statusBanner
    if (!msg.isNullOrBlank()) {
      snackbarHostState.showSnackbar(msg)
      viewModel.dismissStatusBanner()
    }
  }

  val activePlayback = state.activePlayback
  if (activePlayback != null) {
    BackHandler { viewModel.closePlayer() }
    MediaPlayerScreen(
      target = activePlayback,
      onClose = viewModel::closePlayer,
    )
    return
  }

  Scaffold(
    snackbarHost = { SnackbarHost(hostState = snackbarHostState) },
    topBar = {
      TopAppBar(
        title = {
          Text(
            text = "Nexus Media",
            fontWeight = FontWeight.Bold,
          )
        },
        navigationIcon = {
          IconButton(onClick = onExitToNexus) {
            Icon(
              imageVector = Icons.AutoMirrored.Filled.ArrowBack,
              contentDescription = "Voltar para o Nexus",
            )
          }
        },
      )
    },
    bottomBar = {
      NavigationBar {
        NavigationBarItem(
          selected = state.destination == MainDestination.HOME,
          onClick = { viewModel.selectDestination(MainDestination.HOME) },
          icon = { Icon(Icons.Default.Home, contentDescription = null) },
          label = { Text(MainDestination.HOME.label) },
        )
        NavigationBarItem(
          selected = state.destination == MainDestination.SETTINGS,
          onClick = { viewModel.selectDestination(MainDestination.SETTINGS) },
          icon = { Icon(Icons.Default.Settings, contentDescription = null) },
          label = { Text(MainDestination.SETTINGS.label) },
        )
      }
    },
  ) { innerPadding ->
    Box(
      modifier = Modifier
        .fillMaxSize()
        .padding(innerPadding),
    ) {
      when (state.destination) {
        MainDestination.HOME -> HomeScreen(
          state = state,
          onPlayJellyfinItem = viewModel::playJellyfinItem,
          onPlayChannel = viewModel::playM3uChannel,
          onToggleChannelFavorite = viewModel::toggleChannelFavorite,
          onOpenYouTubeVideo = viewModel::openYouTubeVideo,
          onRefreshAll = viewModel::refreshAllSources,
          onOpenSettings = { viewModel.selectDestination(MainDestination.SETTINGS) },
        )

        MainDestination.SETTINGS -> SettingsScreen(
          state = state,
          onLoginJellyfin = viewModel::loginJellyfin,
          onStartQuickConnect = viewModel::startQuickConnect,
          onCancelQuickConnect = viewModel::cancelQuickConnect,
          onDisconnectJellyfin = viewModel::disconnectJellyfin,
          onRefreshJellyfin = viewModel::refreshJellyfinHome,
          onLoadM3uUrl = viewModel::loadM3uFromUrl,
          onPickM3uFile = { m3uPicker.launch(arrayOf("*/*")) },
          onPickYouTubeCsv = { csvPicker.launch(arrayOf("text/*", "*/*")) },
          onRefreshYouTube = viewModel::refreshYouTubeFeed,
        )
      }
    }
  }
}
