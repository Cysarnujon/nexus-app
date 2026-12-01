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
import androidx.compose.material.icons.filled.Menu
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.VideoLibrary
import androidx.compose.material.icons.filled.LiveTv
import androidx.compose.material3.DrawerValue
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalDrawerSheet
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.rememberDrawerState
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import expo.modules.nexusmedianative.data.MainDestination
import expo.modules.nexusmedianative.data.MediaHubSection
import expo.modules.nexusmedianative.data.catalogKind
import expo.modules.nexusmedianative.ui.HomeScreen
import expo.modules.nexusmedianative.ui.JellyfinCatalogScreen
import expo.modules.nexusmedianative.ui.JellyfinDetailsScreen
import expo.modules.nexusmedianative.ui.LiveTvScreen
import expo.modules.nexusmedianative.ui.MediaNavigationDrawerContent
import expo.modules.nexusmedianative.ui.MediaPlayerScreen
import expo.modules.nexusmedianative.ui.SettingsScreen
import expo.modules.nexusmedianative.ui.YouTubePocketScreen
import expo.modules.nexusmedianative.ui.YouTubeVideoPlayerScreen
import kotlinx.coroutines.launch

/** Single-Activity Jetpack Compose host for the Nexus Media aggregator. */
class NexusMediaActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContent {
      MaterialTheme(
        colorScheme = lightColorScheme(
          primary = Color(0xFF171717),
          onPrimary = Color.White,
          primaryContainer = Color(0xFFF1F1F1),
          onPrimaryContainer = Color(0xFF171717),
          secondary = Color(0xFF454545),
          background = Color.White,
          surface = Color.White,
          onSurface = Color(0xFF171717),
          surfaceVariant = Color(0xFFF4F4F4),
          onSurfaceVariant = Color(0xFF555555),
        ),
      ) {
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
  val drawerState = rememberDrawerState(initialValue = DrawerValue.Closed)
  val coroutineScope = rememberCoroutineScope()
  var focusYouTubeSettings by rememberSaveable { mutableStateOf(false) }

  val openYouTubeSettings = {
    focusYouTubeSettings = true
    viewModel.selectDestination(MainDestination.SETTINGS)
  }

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

  ModalNavigationDrawer(
    drawerState = drawerState,
    gesturesEnabled = state.activePlayback == null,
    drawerContent = {
      ModalDrawerSheet {
        MediaNavigationDrawerContent(
          section = state.mediaSection,
          destination = state.destination,
          onSelectSection = { section ->
            viewModel.selectMediaSection(section)
            coroutineScope.launch { drawerState.close() }
          },
          onOpenSettings = {
            viewModel.selectDestination(MainDestination.SETTINGS)
            coroutineScope.launch { drawerState.close() }
          },
          onOpenYouTubeSettings = {
            openYouTubeSettings()
            coroutineScope.launch { drawerState.close() }
          },
        )
      }
    },
  ) {
    val activePlayback = state.activePlayback
    if (activePlayback != null) {
      BackHandler { viewModel.closePlayer() }
      MediaPlayerScreen(
        target = activePlayback,
        onClose = viewModel::closePlayer,
        onProgress = viewModel::reportPlaybackProgress,
        onCompleted = { viewModel.handleJellyfinPlaybackCompleted(activePlayback.jellyfinItemId) },
        showNextEpisode = viewModel.hasNextJellyfinEpisode(),
        onNextEpisode = viewModel::playNextJellyfinEpisode,
        liveChannels = if (activePlayback.isLive) state.m3uChannels else emptyList(),
        epgPrograms = if (activePlayback.isLive) state.epgPrograms else emptyList(),
      )
      return@ModalNavigationDrawer
    }

    val activeYouTubeVideo = state.activeYouTubeVideo
    if (activeYouTubeVideo != null) {
      BackHandler { viewModel.closeYouTubeVideo() }
      YouTubeVideoPlayerScreen(video = activeYouTubeVideo, onClose = viewModel::closeYouTubeVideo)
      return@ModalNavigationDrawer
    }

    val selectedJellyfinItem = state.selectedJellyfinItem
    if (selectedJellyfinItem != null) {
      BackHandler { viewModel.closeJellyfinDetails() }
      JellyfinDetailsScreen(
        state = state,
        onBack = viewModel::closeJellyfinDetails,
        onPlay = viewModel::playJellyfinItem,
        onToggleFavorite = viewModel::toggleJellyfinFavorite,
        onSelectSeason = viewModel::selectJellyfinSeason,
      )
      return@ModalNavigationDrawer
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
          actions = {
            IconButton(onClick = { viewModel.selectDestination(MainDestination.SETTINGS) }) {
              Icon(Icons.Default.Settings, contentDescription = "Configurações")
            }
            IconButton(onClick = { coroutineScope.launch { drawerState.open() } }) {
              Icon(Icons.Default.Menu, contentDescription = "Abrir menu de mídia")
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
            selected = state.destination == MainDestination.YOUTUBE,
            onClick = { viewModel.selectDestination(MainDestination.YOUTUBE) },
            icon = { Icon(Icons.Default.VideoLibrary, contentDescription = null) },
            label = { Text(MainDestination.YOUTUBE.label) },
          )
          NavigationBarItem(
            selected = state.destination == MainDestination.JELLYFIN,
            onClick = { viewModel.selectDestination(MainDestination.JELLYFIN) },
            icon = { Icon(Icons.Default.Movie, contentDescription = null) },
            label = { Text(MainDestination.JELLYFIN.label) },
          )
          NavigationBarItem(
            selected = state.destination == MainDestination.LIVE_TV,
            onClick = { viewModel.selectDestination(MainDestination.LIVE_TV) },
            icon = { Icon(Icons.Default.LiveTv, contentDescription = null) },
            label = { Text(MainDestination.LIVE_TV.label) },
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
            onOpenJellyfinDetails = viewModel::openJellyfinDetails,
            onPlayChannel = viewModel::playM3uChannel,
            onToggleChannelFavorite = viewModel::toggleChannelFavorite,
            onOpenYouTubeVideo = viewModel::openYouTubeVideo,
            onRefreshAll = viewModel::refreshAllSources,
            onOpenSettings = { viewModel.selectDestination(MainDestination.SETTINGS) },
            onOpenYouTubeSettings = openYouTubeSettings,
            onSelectMediaSection = viewModel::selectMediaSection,
            onSearchMedia = viewModel::searchMedia,
          )

          MainDestination.YOUTUBE -> YouTubePocketScreen(
            state = state,
            onOpenVideo = viewModel::openYouTubeVideo,
            onRefresh = viewModel::refreshYouTubeFeed,
            onLoadMore = viewModel::loadMoreYouTubeVideos,
            onOpenChannel = viewModel::openYouTubeChannel,
            onRefreshChannel = viewModel::refreshYouTubeChannel,
            onRefreshAllChannels = viewModel::refreshAllYouTubeChannels,
            onCloseChannel = viewModel::closeYouTubeChannel,
            onConfigure = openYouTubeSettings,
            onCreateGroup = viewModel::createYouTubeGroup,
            onRenameGroup = viewModel::renameYouTubeGroup,
            onDeleteGroup = viewModel::deleteYouTubeGroup,
            onAddVideoToGroup = viewModel::addYouTubeVideoToGroup,
            onAddChannelToGroup = viewModel::addYouTubeChannelToGroup,
            onRemoveVideoFromGroup = viewModel::removeYouTubeVideoFromGroup,
            onRemoveChannelFromGroup = viewModel::removeYouTubeChannelFromGroup,
            onRefreshGroup = viewModel::refreshYouTubeGroup,
          )

          MainDestination.JELLYFIN -> JellyfinCatalogScreen(
            section = state.mediaSection.takeIf { it.catalogKind != null } ?: MediaHubSection.MOVIES,
            state = state,
            onRefresh = { viewModel.refreshJellyfinCatalog() },
            onSelectItem = viewModel::openJellyfinDetails,
            onOpenSettings = { viewModel.selectDestination(MainDestination.SETTINGS) },
            onSearchQueryChange = viewModel::updateCatalogSearch,
            onGenreSelect = viewModel::selectCatalogGenre,
            onLoadMore = viewModel::loadMoreJellyfinCatalog,
          )

          MainDestination.LIVE_TV -> LiveTvScreen(
            state = state,
            onPlayChannel = viewModel::playM3uChannel,
            onToggleFavorite = viewModel::toggleChannelFavorite,
            onRefresh = viewModel::refreshAllSources,
            onOpenSettings = { viewModel.selectDestination(MainDestination.SETTINGS) },
          )

          MainDestination.SETTINGS -> SettingsScreen(
            state = state,
            onLoginJellyfin = viewModel::loginJellyfin,
            onStartQuickConnect = viewModel::startQuickConnect,
            onCancelQuickConnect = viewModel::cancelQuickConnect,
            onDisconnectJellyfin = viewModel::disconnectJellyfin,
            onRefreshJellyfin = viewModel::refreshJellyfinHome,
            onLoadM3uUrl = { url, name -> viewModel.loadM3uFromUrl(url, name) },
            onActivateM3uSource = viewModel::activateM3uSource,
            onRemoveM3uSource = viewModel::removeM3uSource,
            onSaveEpgUrl = viewModel::saveEpgUrl,
            onRefreshEpg = viewModel::refreshEpg,
            onPickM3uFile = { m3uPicker.launch(arrayOf("*/*")) },
            onPickYouTubeCsv = { csvPicker.launch(arrayOf("text/*", "*/*")) },
            onRefreshYouTube = viewModel::refreshYouTubeFeed,
            focusYouTubeSettings = focusYouTubeSettings,
            onYouTubeSettingsFocusConsumed = { focusYouTubeSettings = false },
          )
        }
      }
    }
  }
}
