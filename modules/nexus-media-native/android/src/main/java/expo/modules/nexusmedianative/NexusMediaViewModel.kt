package expo.modules.nexusmedianative

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import expo.modules.nexusmedianative.data.JellyfinConfig
import expo.modules.nexusmedianative.data.JellyfinMediaItem
import expo.modules.nexusmedianative.data.JellyfinMediaType
import expo.modules.nexusmedianative.data.JellyfinCatalogKind
import expo.modules.nexusmedianative.data.JellyfinMediaClassifier
import expo.modules.nexusmedianative.data.JellyfinRepository
import expo.modules.nexusmedianative.data.M3uChannel
import expo.modules.nexusmedianative.data.M3uParser
import expo.modules.nexusmedianative.data.XmlTvParser
import expo.modules.nexusmedianative.data.EpgProgram
import expo.modules.nexusmedianative.data.M3uPlaylistSource
import expo.modules.nexusmedianative.data.MainDestination
import expo.modules.nexusmedianative.data.MediaHubSection
import expo.modules.nexusmedianative.data.MediaStorage
import expo.modules.nexusmedianative.data.catalogKind
import expo.modules.nexusmedianative.data.PlaybackTarget
import expo.modules.nexusmedianative.data.QuickConnectUiState
import expo.modules.nexusmedianative.data.YouTubeChannel
import expo.modules.nexusmedianative.data.YouTubePocketGroup
import expo.modules.nexusmedianative.data.YouTubePocketRepository
import expo.modules.nexusmedianative.data.YouTubeVideo
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private const val CATALOG_PAGE_SIZE = 40
private const val YOUTUBE_CHANNEL_BATCH_SIZE = 8

data class NexusMediaUiState(
  val destination: MainDestination = MainDestination.HOME,
  val mediaSection: MediaHubSection = MediaHubSection.HOME,
  val jellyfinConfig: JellyfinConfig = JellyfinConfig(),
  val jellyfinLoading: Boolean = false,
  val jellyfinError: String? = null,
  val continueWatching: List<JellyfinMediaItem> = emptyList(),
  val latestJellyfin: List<JellyfinMediaItem> = emptyList(),
  val jellyfinCatalogItems: List<JellyfinMediaItem> = emptyList(),
  val jellyfinCatalogRawItems: List<JellyfinMediaItem> = emptyList(),
  val jellyfinCatalogLoading: Boolean = false,
  val catalogNextStartIndex: Int = 0,
  val catalogHasMore: Boolean = false,
  val jellyfinCatalogError: String? = null,
  val catalogSearchQuery: String = "",
  val catalogGenreFilter: String? = null,
  val catalogAvailableGenres: List<String> = emptyList(),
  val selectedJellyfinItem: JellyfinMediaItem? = null,
  val jellyfinSeasons: List<JellyfinMediaItem> = emptyList(),
  val selectedSeasonId: String? = null,
  val jellyfinEpisodes: List<JellyfinMediaItem> = emptyList(),
  val jellyfinDetailsLoading: Boolean = false,
  val jellyfinDetailsError: String? = null,
  val favoriteUpdating: Boolean = false,
  val quickConnect: QuickConnectUiState = QuickConnectUiState(),
  val m3uUrl: String = "",
  val m3uLoading: Boolean = false,
  val m3uError: String? = null,
  val m3uChannels: List<M3uChannel> = emptyList(),
  val m3uSources: List<M3uPlaylistSource> = emptyList(),
  val activeM3uSourceId: String = "",
  val epgUrl: String = "",
  val epgPrograms: List<EpgProgram> = emptyList(),
  val epgLoading: Boolean = false,
  val epgError: String? = null,
  val youtubeChannels: List<YouTubeChannel> = emptyList(),
  val youtubeVideos: List<YouTubeVideo> = emptyList(),
  val youtubeGroups: List<YouTubePocketGroup> = emptyList(),
  val youtubeChannelVideos: Map<String, List<YouTubeVideo>> = emptyMap(),
  val youtubeChannelErrors: Map<String, String> = emptyMap(),
  val youtubeChannelUpdatedAt: Map<String, Long> = emptyMap(),
  val youtubeSelectedChannelId: String? = null,
  val youtubeChannelLoadingId: String? = null,
  val youtubeChannelsRefreshing: Boolean = false,
  val youtubeGroupRefreshingIds: Set<String> = emptySet(),
  val youtubeGroupErrors: Map<String, String> = emptyMap(),
  val youtubeLoading: Boolean = false,
  val youtubeLoadingMore: Boolean = false,
  val youtubeHasMore: Boolean = false,
  val youtubeNextChannelIndex: Int = 0,
  val youtubeError: String? = null,
  val activePlayback: PlaybackTarget? = null,
  val activeYouTubeVideo: YouTubeVideo? = null,
  val statusBanner: String? = null,
)

/**
 * Coordinates media repositories, local persistence, Quick Connect polling, and playback state.
 */
class NexusMediaViewModel(application: Application) : AndroidViewModel(application) {
  private val storage = MediaStorage(application)
  private val jellyfinRepo = JellyfinRepository(application)
  private val m3uParser = M3uParser()
  private val xmlTvParser = XmlTvParser()
  private val youtubeRepo = YouTubePocketRepository()
  private val jellyfinCatalogCache = mutableMapOf<JellyfinCatalogKind, List<JellyfinMediaItem>>()

  private val _uiState = MutableStateFlow(NexusMediaUiState())
  val uiState: StateFlow<NexusMediaUiState> = _uiState.asStateFlow()

  private var quickConnectJob: Job? = null
  private var jellyfinHomeJob: Job? = null
  private var jellyfinCatalogJob: Job? = null
  private var m3uJob: Job? = null
  private var youtubeJob: Job? = null
  private var youtubeFeedJob: Job? = null
  private var youtubeChannelJob: Job? = null
  private var jellyfinCatalogRequestId = 0L
  private var catalogSearchJob: Job? = null
  private var playbackProgressJob: Job? = null
  private val completedPlaybackItemIds = mutableSetOf<String>()

  init {
    loadInitialState()
  }

  private fun loadInitialState() {
    val jfConfig = storage.loadJellyfinConfig()
    val savedM3uUrl = storage.loadM3uUrl()
    val savedEpgUrl = storage.loadEpgUrl()
    val savedM3uRaw = storage.loadM3uRaw()
    val favorites = storage.loadFavoriteChannels()
    val parsedChannels = m3uParser.parse(savedM3uRaw, favorites)
    var savedM3uSources = storage.loadM3uSources()
    if (savedM3uSources.isEmpty() && savedM3uUrl.isNotBlank()) {
      val legacySource = M3uPlaylistSource(
        id = savedM3uUrl.hashCode().toString(),
        name = "Minha lista",
        url = savedM3uUrl,
      )
      savedM3uSources = listOf(legacySource)
      storage.saveM3uSources(savedM3uSources)
      storage.saveActiveM3uSourceId(legacySource.id)
    }
    val storedActiveId = storage.loadActiveM3uSourceId()
    val activeSourceId = savedM3uSources.firstOrNull { it.id == storedActiveId }?.id
      ?: savedM3uSources.firstOrNull()?.id.orEmpty()
    val ytChannels = storage.loadYouTubeChannels()
    val ytGroups = storage.loadYouTubeGroups()

    _uiState.update {
      it.copy(
        jellyfinConfig = jfConfig,
        m3uUrl = savedM3uSources.firstOrNull { it.id == activeSourceId }?.url ?: savedM3uUrl,
        m3uChannels = parsedChannels,
        m3uSources = savedM3uSources,
        activeM3uSourceId = activeSourceId,
        epgUrl = savedEpgUrl,
        youtubeChannels = ytChannels,
        youtubeGroups = ytGroups,
      )
    }

    if (jfConfig.isConnected) refreshJellyfinHome()
    if (ytChannels.isNotEmpty()) refreshYouTubeFeed()
  }

  fun selectDestination(destination: MainDestination) {
    when (destination) {
      MainDestination.HOME -> selectMediaSection(MediaHubSection.HOME)
      MainDestination.YOUTUBE -> _uiState.update {
        it.copy(destination = MainDestination.YOUTUBE, mediaSection = MediaHubSection.YOUTUBE, statusBanner = null)
      }
      MainDestination.JELLYFIN -> {
        val currentSection = _uiState.value.mediaSection
        selectMediaSection(currentSection.takeIf { it.catalogKind != null } ?: MediaHubSection.MOVIES)
      }
      MainDestination.LIVE_TV,
      MainDestination.SETTINGS -> _uiState.update { it.copy(destination = destination, statusBanner = null) }
    }
  }

  fun selectMediaSection(section: MediaHubSection) {
    jellyfinCatalogJob?.cancel()
    jellyfinCatalogJob = null
    catalogSearchJob?.cancel()
    catalogSearchJob = null
    jellyfinCatalogRequestId++
    val cachedItems = section.catalogKind?.takeIf { it != JellyfinCatalogKind.ALL }
      ?.let(jellyfinCatalogCache::get)
      ?.let { JellyfinMediaClassifier.filter(it, section) }
        .orEmpty()
    val cachedRawItems = section.catalogKind?.takeIf { it != JellyfinCatalogKind.ALL }
      ?.let(jellyfinCatalogCache::get).orEmpty()
    _uiState.update {
      it.copy(
        destination = when (section) {
          MediaHubSection.HOME -> MainDestination.HOME
          MediaHubSection.YOUTUBE -> MainDestination.YOUTUBE
          else -> MainDestination.JELLYFIN
        },
        mediaSection = section,
        jellyfinCatalogItems = cachedItems,
        jellyfinCatalogRawItems = cachedRawItems,
        jellyfinCatalogLoading = false,
        catalogNextStartIndex = cachedRawItems.size,
        catalogHasMore = cachedRawItems.size >= CATALOG_PAGE_SIZE,
        catalogAvailableGenres = cachedRawItems.flatMap { it.genres }.distinct().sorted(),
        jellyfinCatalogError = null,
        catalogSearchQuery = "",
        catalogGenreFilter = null,
        statusBanner = null,
      )
    }
    if (section.catalogKind != null && (section.catalogKind == JellyfinCatalogKind.ALL || section.catalogKind !in jellyfinCatalogCache)) {
      refreshJellyfinCatalog(section)
    }
  }

  fun searchMedia(query: String) {
    jellyfinCatalogJob?.cancel()
    jellyfinCatalogRequestId++
    catalogSearchJob?.cancel()
    _uiState.update {
      it.copy(
        destination = MainDestination.JELLYFIN,
        mediaSection = MediaHubSection.SEARCH,
        catalogSearchQuery = query,
        catalogGenreFilter = null,
        catalogAvailableGenres = emptyList(),
        jellyfinCatalogItems = emptyList(),
        jellyfinCatalogRawItems = emptyList(),
        catalogNextStartIndex = 0,
        catalogHasMore = query.isNotBlank(),
        jellyfinCatalogLoading = query.isNotBlank(),
        jellyfinCatalogError = null,
      )
    }
    if (query.isBlank()) {
      _uiState.update { it.copy(jellyfinCatalogLoading = false) }
      return
    }
    catalogSearchJob = viewModelScope.launch {
      delay(350)
      refreshJellyfinCatalog(MediaHubSection.SEARCH, query)
    }
  }

  fun updateCatalogSearch(query: String) {
    jellyfinCatalogJob?.cancel()
    jellyfinCatalogRequestId++
    _uiState.update {
      it.copy(
        catalogSearchQuery = query,
        jellyfinCatalogItems = emptyList(),
        jellyfinCatalogRawItems = emptyList(),
        catalogAvailableGenres = emptyList(),
        catalogNextStartIndex = 0,
        catalogHasMore = query.isNotBlank(),
      )
    }
    catalogSearchJob?.cancel()
    catalogSearchJob = viewModelScope.launch {
      delay(350)
      if (query.isBlank() && _uiState.value.mediaSection == MediaHubSection.SEARCH) {
        _uiState.update { it.copy(jellyfinCatalogLoading = false, catalogHasMore = false) }
        return@launch
      }
      refreshJellyfinCatalog(_uiState.value.mediaSection, query)
    }
  }

  fun selectCatalogGenre(genre: String?) {
    _uiState.update { it.copy(catalogGenreFilter = genre) }
    refreshJellyfinCatalog(_uiState.value.mediaSection, _uiState.value.catalogSearchQuery)
  }

  fun openJellyfinDetails(item: JellyfinMediaItem) {
    val config = _uiState.value.jellyfinConfig
    _uiState.update {
      it.copy(
        selectedJellyfinItem = item,
        jellyfinSeasons = emptyList(),
        selectedSeasonId = null,
        jellyfinEpisodes = emptyList(),
        jellyfinDetailsLoading = true,
        jellyfinDetailsError = null,
      )
    }
    if (!config.isConnected) {
      _uiState.update { it.copy(jellyfinDetailsLoading = false) }
      return
    }
    viewModelScope.launch {
      jellyfinRepo.fetchItemDetails(config, item.id).fold(
        onSuccess = { details ->
          val isSeries = details.mediaType == JellyfinMediaType.SERIES
          _uiState.update { it.copy(selectedJellyfinItem = details, jellyfinDetailsLoading = isSeries) }
          if (isSeries) loadJellyfinSeasons(details, config)
        },
        onFailure = { error ->
          _uiState.update {
            it.copy(
              jellyfinDetailsLoading = false,
              jellyfinDetailsError = error.localizedMessage ?: "Não foi possível carregar os detalhes.",
            )
          }
        },
      )
    }
  }

  private fun loadJellyfinSeasons(item: JellyfinMediaItem, config: JellyfinConfig) {
    viewModelScope.launch {
      jellyfinRepo.fetchSeasons(config, item.id).fold(
        onSuccess = { seasons ->
          val firstSeason = seasons.firstOrNull()
          _uiState.update {
            it.copy(
              jellyfinSeasons = seasons,
              selectedSeasonId = firstSeason?.id,
              jellyfinDetailsLoading = firstSeason != null,
            )
          }
          if (firstSeason != null) loadJellyfinEpisodes(item.id, firstSeason.id, config)
        },
        onFailure = { error ->
          _uiState.update {
            it.copy(jellyfinDetailsError = error.localizedMessage ?: "Não foi possível carregar as temporadas.")
          }
        },
      )
    }
  }

  fun selectJellyfinSeason(season: JellyfinMediaItem) {
    val seriesId = _uiState.value.selectedJellyfinItem?.id ?: return
    val config = _uiState.value.jellyfinConfig
    _uiState.update { it.copy(selectedSeasonId = season.id, jellyfinEpisodes = emptyList(), jellyfinDetailsLoading = true) }
    loadJellyfinEpisodes(seriesId, season.id, config)
  }

  private fun loadJellyfinEpisodes(seriesId: String, seasonId: String, config: JellyfinConfig) {
    viewModelScope.launch {
      jellyfinRepo.fetchEpisodes(config, seriesId, seasonId).fold(
        onSuccess = { episodes ->
          _uiState.update { it.copy(jellyfinEpisodes = episodes, jellyfinDetailsLoading = false) }
        },
        onFailure = { error ->
          _uiState.update {
            it.copy(
              jellyfinDetailsLoading = false,
              jellyfinDetailsError = error.localizedMessage ?: "Não foi possível carregar os episódios.",
            )
          }
        },
      )
    }
  }

  fun closeJellyfinDetails() {
    _uiState.update {
      it.copy(
        selectedJellyfinItem = null,
        jellyfinSeasons = emptyList(),
        selectedSeasonId = null,
        jellyfinEpisodes = emptyList(),
        jellyfinDetailsError = null,
      )
    }
  }

  fun toggleJellyfinFavorite(item: JellyfinMediaItem) {
    val config = _uiState.value.jellyfinConfig
    viewModelScope.launch {
      _uiState.update { it.copy(favoriteUpdating = true, jellyfinDetailsError = null) }
      jellyfinRepo.setFavorite(config, item.id, !item.isFavorite).fold(
        onSuccess = { favorite ->
          updateJellyfinItem(item.id) { it.copy(isFavorite = favorite) }
          _uiState.update { it.copy(favoriteUpdating = false) }
        },
        onFailure = { error ->
          _uiState.update {
            it.copy(
              favoriteUpdating = false,
              jellyfinDetailsError = error.localizedMessage ?: "Não foi possível atualizar Minha lista.",
            )
          }
        },
      )
    }
  }

  private fun updateJellyfinItem(itemId: String, transform: (JellyfinMediaItem) -> JellyfinMediaItem) {
    jellyfinCatalogCache.keys.toList().forEach { kind ->
      jellyfinCatalogCache[kind] = jellyfinCatalogCache[kind].orEmpty().map { if (it.id == itemId) transform(it) else it }
    }
    _uiState.update { state ->
      state.copy(
        selectedJellyfinItem = state.selectedJellyfinItem?.let { if (it.id == itemId) transform(it) else it },
        jellyfinCatalogItems = state.jellyfinCatalogItems.map { if (it.id == itemId) transform(it) else it },
        continueWatching = state.continueWatching.map { if (it.id == itemId) transform(it) else it },
        latestJellyfin = state.latestJellyfin.map { if (it.id == itemId) transform(it) else it },
      )
    }
  }

  fun dismissStatusBanner() {
    _uiState.update { it.copy(statusBanner = null) }
  }

  fun loginJellyfin(serverUrl: String, username: String, password: String) {
    if (serverUrl.isBlank() || username.isBlank()) {
      _uiState.update { it.copy(jellyfinError = "Preencha a URL do servidor e o usuário.") }
      return
    }
    cancelQuickConnect()
    viewModelScope.launch {
      _uiState.update { it.copy(jellyfinLoading = true, jellyfinError = null, statusBanner = null) }
      val result = jellyfinRepo.loginWithPassword(serverUrl, username, password)
      result.fold(
        onSuccess = { config ->
          clearCatalogCacheIfAccountChanged(config)
          storage.saveJellyfinConfig(config)
          _uiState.update {
            it.copy(
              jellyfinConfig = config,
              jellyfinLoading = false,
              jellyfinError = null,
              statusBanner = "Jellyfin conectado como ${config.username}.",
            )
          }
          refreshJellyfinHome()
          refreshActiveJellyfinCatalog()
        },
        onFailure = { error ->
          _uiState.update {
            it.copy(
              jellyfinLoading = false,
              jellyfinError = error.localizedMessage ?: "Falha ao autenticar no Jellyfin.",
            )
          }
        },
      )
    }
  }

  fun startQuickConnect(serverUrl: String) {
    if (serverUrl.isBlank()) {
      _uiState.update { it.copy(jellyfinError = "Informe a URL do servidor Jellyfin antes do Quick Connect.") }
      return
    }
    cancelQuickConnect()
    quickConnectJob = viewModelScope.launch {
      _uiState.update {
        it.copy(
          jellyfinError = null,
          quickConnect = QuickConnectUiState(isActive = true, statusMessage = "Solicitando código Quick Connect..."),
        )
      }
      val initResult = jellyfinRepo.initiateQuickConnect(serverUrl)
      initResult.fold(
        onSuccess = { qc ->
          val code = qc.code
          val secret = qc.secret
          if (code.isNullOrBlank() || secret.isNullOrBlank()) {
            _uiState.update {
              it.copy(
                quickConnect = QuickConnectUiState(),
                jellyfinError = "Servidor retornou código Quick Connect vazio.",
              )
            }
            return@launch
          }

          _uiState.update {
            it.copy(
              quickConnect = QuickConnectUiState(
                isActive = true,
                code = code,
                statusMessage = "Autorize o código $code no painel do seu Jellyfin...",
              )
            )
          }

          repeat(60) {
            delay(4_000)
            val poll = jellyfinRepo.checkQuickConnect(serverUrl, secret)
            val authenticatedConfig = poll.getOrNull()
            if (authenticatedConfig != null) {
              clearCatalogCacheIfAccountChanged(authenticatedConfig)
              storage.saveJellyfinConfig(authenticatedConfig)
              _uiState.update {
                it.copy(
                  jellyfinConfig = authenticatedConfig,
                  quickConnect = QuickConnectUiState(),
                  statusBanner = "Quick Connect aprovado! Conectado como ${authenticatedConfig.username}.",
                )
              }
              refreshJellyfinHome()
              refreshActiveJellyfinCatalog()
              return@launch
            }
          }

          _uiState.update {
            it.copy(
              quickConnect = QuickConnectUiState(),
              jellyfinError = "Tempo esgotado aguardando aprovação do Quick Connect.",
            )
          }
        },
        onFailure = { error ->
          _uiState.update {
            it.copy(
              quickConnect = QuickConnectUiState(),
              jellyfinError = error.localizedMessage ?: "Não foi possível iniciar o Quick Connect.",
            )
          }
        },
      )
    }
  }

  fun cancelQuickConnect() {
    quickConnectJob?.cancel()
    quickConnectJob = null
    _uiState.update { it.copy(quickConnect = QuickConnectUiState()) }
  }

  fun disconnectJellyfin() {
    cancelQuickConnect()
    jellyfinHomeJob?.cancel()
    jellyfinCatalogJob?.cancel()
    jellyfinHomeJob = null
    jellyfinCatalogJob = null
    jellyfinCatalogRequestId++
    jellyfinCatalogCache.clear()
    storage.clearJellyfinConfig()
    _uiState.update {
      it.copy(
        jellyfinConfig = JellyfinConfig(
          serverUrl = it.jellyfinConfig.serverUrl,
          username = it.jellyfinConfig.username,
        ),
        continueWatching = emptyList(),
        latestJellyfin = emptyList(),
        jellyfinLoading = false,
        jellyfinError = null,
        jellyfinCatalogItems = emptyList(),
        jellyfinCatalogRawItems = emptyList(),
        jellyfinCatalogLoading = false,
        catalogNextStartIndex = 0,
        catalogHasMore = false,
        catalogAvailableGenres = emptyList(),
        jellyfinCatalogError = null,
        statusBanner = "Jellyfin desconectado.",
      )
    }
  }

  fun refreshJellyfinHome() {
    val config = _uiState.value.jellyfinConfig
    if (!config.isConnected) return
    jellyfinHomeJob?.cancel()
    jellyfinHomeJob = viewModelScope.launch {
      _uiState.update { it.copy(jellyfinLoading = true, jellyfinError = null) }
      jellyfinRepo.fetchHomeSections(config).fold(
        onSuccess = { (resume, latest) ->
          _uiState.update {
            it.copy(
              jellyfinLoading = false,
              continueWatching = resume,
              latestJellyfin = latest,
            )
          }
        },
        onFailure = { error ->
          _uiState.update {
            it.copy(
              jellyfinLoading = false,
              jellyfinError = error.localizedMessage ?: "Erro ao atualizar catálogo Jellyfin.",
            )
          }
        },
      )
    }
  }

  fun refreshJellyfinCatalog(
    section: MediaHubSection = _uiState.value.mediaSection,
    searchQuery: String = _uiState.value.catalogSearchQuery,
  ) {
    jellyfinCatalogJob?.cancel()
    val requestId = ++jellyfinCatalogRequestId
    _uiState.update {
      if (it.mediaSection == section) {
        it.copy(
          jellyfinCatalogItems = emptyList(),
          jellyfinCatalogRawItems = emptyList(),
          jellyfinCatalogLoading = false,
          catalogNextStartIndex = 0,
          catalogHasMore = true,
          catalogAvailableGenres = emptyList(),
          jellyfinCatalogError = null,
        )
      } else it
    }
    loadJellyfinCatalogPage(section, searchQuery, 0, requestId)
  }

  fun loadMoreJellyfinCatalog() {
    val state = _uiState.value
    if (state.jellyfinCatalogLoading || !state.catalogHasMore || state.mediaSection.catalogKind == null) return
    loadJellyfinCatalogPage(
      section = state.mediaSection,
      searchQuery = state.catalogSearchQuery,
      startIndex = state.catalogNextStartIndex,
      requestId = jellyfinCatalogRequestId,
    )
  }

  private fun loadJellyfinCatalogPage(
    section: MediaHubSection,
    searchQuery: String,
    startIndex: Int,
    requestId: Long,
  ) {
    val kind = section.catalogKind ?: return
    val config = _uiState.value.jellyfinConfig
    if (!config.isConnected) {
      _uiState.update { it.copy(jellyfinCatalogLoading = false, jellyfinCatalogError = "Conecte seu Jellyfin para abrir esta categoria.") }
      return
    }
    val genre = _uiState.value.catalogGenreFilter
    _uiState.update {
      if (it.mediaSection == section) it.copy(jellyfinCatalogLoading = true, jellyfinCatalogError = null)
      else it
    }
    jellyfinCatalogJob = viewModelScope.launch {
      jellyfinRepo.fetchCatalogPage(config, kind, section, startIndex, searchQuery, genre).fold(
        onSuccess = { page ->
          if (requestId != jellyfinCatalogRequestId) return@fold
          val current = _uiState.value
          val rawItems = if (startIndex == 0) page.items else current.jellyfinCatalogRawItems + page.items
          if (kind != JellyfinCatalogKind.ALL && searchQuery.isBlank() && genre == null) {
            jellyfinCatalogCache[kind] = rawItems
          }
          _uiState.update {
            if (it.mediaSection == section) {
              it.copy(
                jellyfinCatalogRawItems = rawItems,
                jellyfinCatalogItems = JellyfinMediaClassifier.filter(rawItems, section),
                jellyfinCatalogLoading = false,
                catalogNextStartIndex = page.nextStartIndex,
                catalogHasMore = page.hasMore,
                catalogAvailableGenres = rawItems.flatMap { media -> media.genres }.distinct().sorted(),
                jellyfinCatalogError = null,
              )
            } else it
          }
        },
        onFailure = { error ->
          if (requestId != jellyfinCatalogRequestId) return@fold
          _uiState.update {
            if (it.mediaSection == section) {
              it.copy(
                jellyfinCatalogLoading = false,
                jellyfinCatalogError = error.localizedMessage ?: "Erro ao carregar esta categoria Jellyfin.",
              )
            } else it
          }
        },
      )
    }
  }

  private fun refreshActiveJellyfinCatalog() {
    val section = _uiState.value.mediaSection
    if (section.catalogKind != null) refreshJellyfinCatalog(section)
  }

  private fun clearCatalogCacheIfAccountChanged(config: JellyfinConfig) {
    val current = _uiState.value.jellyfinConfig
    if (current.serverUrl != config.serverUrl || current.userId != config.userId) {
      jellyfinCatalogCache.clear()
      jellyfinCatalogJob?.cancel()
      jellyfinCatalogRequestId++
      _uiState.update {
        it.copy(
          jellyfinCatalogItems = emptyList(),
          jellyfinCatalogRawItems = emptyList(),
          jellyfinCatalogLoading = false,
          catalogNextStartIndex = 0,
          catalogHasMore = false,
          catalogAvailableGenres = emptyList(),
          jellyfinCatalogError = null,
        )
      }
    }
  }

  fun playJellyfinItem(item: JellyfinMediaItem) {
    val config = _uiState.value.jellyfinConfig
    if (!config.isConnected) return
    completedPlaybackItemIds.remove(item.id)
    viewModelScope.launch {
      jellyfinRepo.resolvePlayableStreamUrl(config, item).fold(
        onSuccess = { streamUrl ->
          _uiState.update {
            it.copy(
              activePlayback = PlaybackTarget(
                title = item.title,
                subtitle = item.subtitle,
                streamUrl = streamUrl,
                isLive = false,
                headers = mapOf("X-Emby-Token" to config.accessToken),
                jellyfinItemId = item.id,
                resumePositionMs = item.playbackPositionTicks / 10_000,
              )
            )
          }
        },
        onFailure = { error ->
          _uiState.update {
            it.copy(statusBanner = error.localizedMessage ?: "Não foi possível reproduzir este item.")
          }
        },
      )
    }
  }

  fun loadM3uFromUrl(url: String, playlistName: String = "Minha lista") {
    val cleanUrl = url.trim()
    if (cleanUrl.isBlank()) {
      _uiState.update { it.copy(m3uError = "Cole uma URL M3U válida.") }
      return
    }
    m3uJob?.cancel()
    m3uJob = viewModelScope.launch {
      _uiState.update { it.copy(m3uLoading = true, m3uError = null) }
      m3uParser.fetchFromUrl(cleanUrl).fold(
        onSuccess = { raw ->
          applyM3uRaw(raw, sourceUrl = cleanUrl, sourceName = playlistName)
        },
        onFailure = { error ->
          _uiState.update {
            it.copy(
              m3uLoading = false,
              m3uError = error.localizedMessage ?: "Falha ao baixar lista M3U.",
            )
          }
        },
      )
    }
  }

  fun activateM3uSource(sourceId: String) {
    val source = _uiState.value.m3uSources.firstOrNull { it.id == sourceId } ?: return
    loadM3uFromUrl(source.url, source.name)
  }

  fun removeM3uSource(sourceId: String) {
    val remaining = _uiState.value.m3uSources.filterNot { it.id == sourceId }
    storage.saveM3uSources(remaining)
    if (_uiState.value.activeM3uSourceId == sourceId) {
      val next = remaining.firstOrNull()
      if (next != null) {
        _uiState.update { it.copy(m3uSources = remaining, activeM3uSourceId = "") }
        activateM3uSource(next.id)
      } else {
        storage.saveActiveM3uSourceId("")
        storage.saveM3uUrl("")
        storage.saveM3uRaw("")
        _uiState.update {
          it.copy(
            m3uSources = emptyList(),
            activeM3uSourceId = "",
            m3uUrl = "",
            m3uChannels = emptyList(),
            m3uError = null,
            statusBanner = "Lista M3U removida.",
          )
        }
      }
    } else {
      _uiState.update { it.copy(m3uSources = remaining, statusBanner = "Fonte M3U removida.") }
    }
  }

  fun importM3uFromUri(uri: Uri) {
    viewModelScope.launch {
      _uiState.update { it.copy(m3uLoading = true, m3uError = null) }
      val content = readTextFromUri(uri)
      if (content.isNullOrBlank()) {
        _uiState.update {
          it.copy(m3uLoading = false, m3uError = "Arquivo M3U vazio ou ilegível.")
        }
        return@launch
      }
      applyM3uRaw(content, sourceUrl = null)
    }
  }

  private fun applyM3uRaw(raw: String, sourceUrl: String?, sourceName: String? = null) {
    if (sourceUrl != null) {
      storage.saveM3uUrl(sourceUrl)
      val id = sourceUrl.hashCode().toString()
      val currentSources = _uiState.value.m3uSources
      val updatedSources = currentSources.filterNot { it.id == id } + M3uPlaylistSource(
        id = id,
        name = sourceName?.trim().takeUnless { it.isNullOrBlank() } ?: "Minha lista",
        url = sourceUrl,
      )
      storage.saveM3uSources(updatedSources)
      storage.saveActiveM3uSourceId(id)
    }
    storage.saveM3uRaw(raw)
    val favorites = storage.loadFavoriteChannels()
    val channels = m3uParser.parse(raw, favorites)
    _uiState.update {
      it.copy(
        m3uLoading = false,
        m3uError = if (channels.isEmpty()) "Nenhum canal encontrado no M3U." else null,
        m3uUrl = sourceUrl ?: it.m3uUrl,
        m3uChannels = channels,
        m3uSources = if (sourceUrl != null) _uiState.value.m3uSources.filterNot { it.id == sourceUrl.hashCode().toString() } + M3uPlaylistSource(
          id = sourceUrl.hashCode().toString(),
          name = sourceName?.trim().takeUnless { it.isNullOrBlank() } ?: "Minha lista",
          url = sourceUrl,
        ) else it.m3uSources,
        activeM3uSourceId = sourceUrl?.hashCode()?.toString() ?: it.activeM3uSourceId,
        statusBanner = "${channels.size} canais M3U carregados.",
      )
    }
  }

  fun toggleChannelFavorite(channel: M3uChannel) {
    val currentFavs = storage.loadFavoriteChannels().toMutableSet()
    if (currentFavs.contains(channel.id)) {
      currentFavs.remove(channel.id)
    } else {
      currentFavs.add(channel.id)
    }
    storage.saveFavoriteChannels(currentFavs)
    _uiState.update { state ->
      state.copy(
        m3uChannels = state.m3uChannels.map {
          if (it.id == channel.id) it.copy(isFavorite = currentFavs.contains(it.id)) else it
        }
      )
    }
  }

  fun saveEpgUrl(url: String) {
    val cleanUrl = url.trim()
    storage.saveEpgUrl(cleanUrl)
    _uiState.update { it.copy(epgUrl = cleanUrl, epgError = null, epgPrograms = emptyList()) }
    if (cleanUrl.isNotBlank()) refreshEpg()
  }

  fun refreshEpg() {
    val url = _uiState.value.epgUrl.trim()
    if (url.isBlank()) {
      _uiState.update { it.copy(epgError = "Configure a URL XMLTV para carregar a programação.") }
      return
    }
    viewModelScope.launch {
      _uiState.update { it.copy(epgLoading = true, epgError = null) }
      xmlTvParser.fetchFromUrl(url).fold(
        onSuccess = { raw ->
          val programs = xmlTvParser.parse(raw)
          _uiState.update {
            it.copy(
              epgLoading = false,
              epgPrograms = programs,
              epgError = if (programs.isEmpty()) "Nenhuma programação encontrada no XMLTV." else null,
              statusBanner = if (programs.isNotEmpty()) "${programs.size} programas EPG carregados." else it.statusBanner,
            )
          }
        },
        onFailure = { error ->
          _uiState.update { it.copy(epgLoading = false, epgError = error.localizedMessage ?: "Falha ao carregar XMLTV.") }
        },
      )
    }
  }

  fun playM3uChannel(channel: M3uChannel) {
    if (_uiState.value.epgUrl.isNotBlank() && _uiState.value.epgPrograms.isEmpty()) refreshEpg()
    _uiState.update {
      it.copy(
        activePlayback = PlaybackTarget(
          title = channel.name,
          subtitle = "TV ao Vivo • ${channel.group}",
          streamUrl = channel.streamUrl,
          isLive = true,
          epgChannelId = channel.tvgId ?: channel.name,
        )
      )
    }
  }

  fun importYouTubeCsvFromUri(uri: Uri) {
    youtubeJob?.cancel()
    youtubeJob = viewModelScope.launch {
      _uiState.update { it.copy(youtubeLoading = true, youtubeError = null) }
      val content = readTextFromUri(uri)
      if (content.isNullOrBlank()) {
        _uiState.update {
          it.copy(youtubeLoading = false, youtubeError = "Arquivo CSV vazio ou ilegível.")
        }
        return@launch
      }
      val channels = youtubeRepo.parseSubscriptionsCsv(content)
      if (channels.isEmpty()) {
        _uiState.update {
          it.copy(
            youtubeLoading = false,
            youtubeError = "Nenhum ID de canal (UC...) encontrado no CSV.",
          )
        }
        return@launch
      }
      storage.saveYouTubeChannels(channels)
      _uiState.update {
        it.copy(
          youtubeChannels = channels,
          statusBanner = "${channels.size} canais do YouTube importados. Buscando RSS...",
        )
      }
      refreshYouTubeFeed()
    }
  }

  fun refreshYouTubeFeed() {
    val channels = _uiState.value.youtubeChannels
    if (channels.isEmpty()) {
      youtubeFeedJob?.cancel()
      _uiState.update {
        it.copy(
          youtubeVideos = emptyList(),
          youtubeLoading = false,
          youtubeLoadingMore = false,
          youtubeHasMore = false,
          youtubeNextChannelIndex = 0,
        )
      }
      return
    }
    youtubeFeedJob?.cancel()
    youtubeFeedJob = viewModelScope.launch {
      _uiState.update {
        it.copy(
          youtubeLoading = true,
          youtubeLoadingMore = false,
          youtubeHasMore = false,
          youtubeNextChannelIndex = 0,
          youtubeError = null,
        )
      }
      val batchEnd = minOf(YOUTUBE_CHANNEL_BATCH_SIZE, channels.size)
      val videos = youtubeRepo.fetchVideoBatch(channels, 0, YOUTUBE_CHANNEL_BATCH_SIZE)
      _uiState.update {
        it.copy(
          youtubeLoading = false,
          youtubeVideos = videos,
          youtubeNextChannelIndex = batchEnd,
          youtubeHasMore = batchEnd < channels.size,
          youtubeError = if (videos.isEmpty() && batchEnd >= channels.size) {
            "Não foi possível carregar vídeos via RSS."
          } else null,
        )
      }
    }
  }

  fun loadMoreYouTubeVideos() {
    val state = _uiState.value
    if (state.youtubeLoading || state.youtubeLoadingMore || !state.youtubeHasMore) return
    val channels = state.youtubeChannels
    val startIndex = state.youtubeNextChannelIndex
    if (startIndex >= channels.size) {
      _uiState.update { it.copy(youtubeHasMore = false) }
      return
    }

    youtubeFeedJob?.cancel()
    youtubeFeedJob = viewModelScope.launch {
      _uiState.update { it.copy(youtubeLoadingMore = true, youtubeError = null) }
      val batchEnd = minOf(startIndex + YOUTUBE_CHANNEL_BATCH_SIZE, channels.size)
      val videos = youtubeRepo.fetchVideoBatch(channels, startIndex, YOUTUBE_CHANNEL_BATCH_SIZE)
      _uiState.update { current ->
        val mergedVideos = (current.youtubeVideos + videos)
          .distinctBy { it.videoId }
          .sortedByDescending { it.publishedAt }
        current.copy(
          youtubeLoadingMore = false,
          youtubeVideos = mergedVideos,
          youtubeNextChannelIndex = batchEnd,
          youtubeHasMore = batchEnd < channels.size,
          youtubeError = if (mergedVideos.isEmpty() && batchEnd >= channels.size) {
            "Não foi possível carregar vídeos via RSS."
          } else null,
        )
      }
    }
  }


  fun openYouTubeChannel(channel: YouTubeChannel) {
    _uiState.update { it.copy(youtubeSelectedChannelId = channel.channelId) }
    if (channel.channelId !in _uiState.value.youtubeChannelVideos) refreshYouTubeChannel(channel)
  }

  fun closeYouTubeChannel() {
    _uiState.update { it.copy(youtubeSelectedChannelId = null) }
  }

  fun refreshYouTubeChannel(channel: YouTubeChannel) {
    if (_uiState.value.youtubeChannelLoadingId != null || _uiState.value.youtubeChannelsRefreshing) return
    youtubeChannelJob?.cancel()
    youtubeChannelJob = viewModelScope.launch {
      _uiState.update { it.copy(youtubeChannelLoadingId = channel.channelId, youtubeChannelErrors = it.youtubeChannelErrors - channel.channelId) }
      val result = runCatching { youtubeRepo.fetchChannelVideos(channel) }
      val now = System.currentTimeMillis()
      _uiState.update { current ->
        result.fold(
          onSuccess = { videos -> current.copy(
            youtubeChannelVideos = current.youtubeChannelVideos + (channel.channelId to videos.distinctBy { it.videoId }.sortedByDescending { it.publishedAt }),
            youtubeChannelUpdatedAt = current.youtubeChannelUpdatedAt + (channel.channelId to now),
            youtubeChannelLoadingId = null,
            youtubeChannelErrors = current.youtubeChannelErrors - channel.channelId,
          ) },
          onFailure = { error -> current.copy(
            youtubeChannelLoadingId = null,
            youtubeChannelErrors = current.youtubeChannelErrors + (channel.channelId to (error.message ?: "Falha ao atualizar canal.")),
          ) },
        )
      }
    }
  }

  fun refreshAllYouTubeChannels() {
    val channels = _uiState.value.youtubeChannels
    if (channels.isEmpty() || _uiState.value.youtubeChannelsRefreshing || _uiState.value.youtubeChannelLoadingId != null) return
    youtubeChannelJob?.cancel()
    youtubeChannelJob = viewModelScope.launch {
      _uiState.update { it.copy(youtubeChannelsRefreshing = true, youtubeChannelErrors = emptyMap()) }
      for (channel in channels) {
        val result = runCatching { youtubeRepo.fetchChannelVideos(channel) }
        val now = System.currentTimeMillis()
        _uiState.update { current ->
          result.fold(
            onSuccess = { videos -> current.copy(
              youtubeChannelVideos = current.youtubeChannelVideos + (channel.channelId to videos.distinctBy { it.videoId }.sortedByDescending { it.publishedAt }),
              youtubeChannelUpdatedAt = current.youtubeChannelUpdatedAt + (channel.channelId to now),
              youtubeChannelErrors = current.youtubeChannelErrors - channel.channelId,
            ) },
            onFailure = { error -> current.copy(
              youtubeChannelErrors = current.youtubeChannelErrors + (channel.channelId to (error.message ?: "Falha ao atualizar canal.")),
            ) },
          )
        }
      }
      _uiState.update { it.copy(youtubeChannelsRefreshing = false) }
    }
  }

  fun refreshYouTubeGroup(groupId: String) {
    val state = _uiState.value
    val group = state.youtubeGroups.firstOrNull { it.id == groupId } ?: return
    val channels = state.youtubeChannels.filter { it.channelId in group.channelIds }
    if (channels.isEmpty()) {
      _uiState.update { it.copy(statusBanner = "Adicione canais a este grupo antes de atualizar.") }
      return
    }
    if (state.youtubeChannelsRefreshing || state.youtubeChannelLoadingId != null || groupId in state.youtubeGroupRefreshingIds) return

    youtubeChannelJob?.cancel()
    youtubeChannelJob = viewModelScope.launch {
      _uiState.update {
        it.copy(
          youtubeGroupRefreshingIds = it.youtubeGroupRefreshingIds + groupId,
          youtubeGroupErrors = it.youtubeGroupErrors - groupId,
        )
      }
      val errors = mutableListOf<String>()
      channels.forEachIndexed { index, channel ->
        val result = runCatching { youtubeRepo.fetchChannelVideos(channel) }
        val now = System.currentTimeMillis()
        _uiState.update { current ->
          result.fold(
            onSuccess = { videos ->
              current.copy(
                youtubeChannelVideos = current.youtubeChannelVideos + (
                  channel.channelId to videos.distinctBy { it.videoId }.sortedByDescending { it.publishedAt }
                ),
                youtubeChannelUpdatedAt = current.youtubeChannelUpdatedAt + (channel.channelId to now),
                youtubeChannelErrors = current.youtubeChannelErrors - channel.channelId,
              )
            },
            onFailure = { error ->
              val message = error.message ?: "Falha ao atualizar canal."
              errors.add(channel.name + ": " + message)
              current.copy(
                youtubeChannelErrors = current.youtubeChannelErrors + (channel.channelId to message),
              )
            },
          )
        }
        if (index < channels.lastIndex) delay(300)
      }
      _uiState.update { current ->
        current.copy(
          youtubeGroupRefreshingIds = current.youtubeGroupRefreshingIds - groupId,
          youtubeGroupErrors = if (errors.isEmpty()) current.youtubeGroupErrors - groupId
            else current.youtubeGroupErrors + (groupId to errors.joinToString("\n")),
          statusBanner = if (errors.isEmpty()) "Grupo atualizado."
            else "Grupo atualizado com ${errors.size} falha(s).",
        )
      }
    }
  }

  fun createYouTubeGroup(name: String) {
    val cleanName = name.trim()
    if (cleanName.isBlank()) return
    val groups = _uiState.value.youtubeGroups
    if (groups.any { it.name.equals(cleanName, ignoreCase = true) }) {
      _uiState.update { it.copy(statusBanner = "Já existe um grupo com esse nome.") }
      return
    }
    val updated = groups + YouTubePocketGroup(
      id = java.util.UUID.randomUUID().toString(),
      name = cleanName,
    )
    storage.saveYouTubeGroups(updated)
    _uiState.update { it.copy(youtubeGroups = updated, statusBanner = "Grupo criado.") }
  }

  fun renameYouTubeGroup(groupId: String, name: String) {
    val cleanName = name.trim()
    if (cleanName.isBlank()) return
    val groups = _uiState.value.youtubeGroups
    if (groups.any { it.id != groupId && it.name.equals(cleanName, ignoreCase = true) }) {
      _uiState.update { it.copy(statusBanner = "Já existe um grupo com esse nome.") }
      return
    }
    val updated = groups.map { if (it.id == groupId) it.copy(name = cleanName) else it }
    storage.saveYouTubeGroups(updated)
    _uiState.update { it.copy(youtubeGroups = updated, statusBanner = "Grupo renomeado.") }
  }

  fun deleteYouTubeGroup(groupId: String) {
    val updated = _uiState.value.youtubeGroups.filterNot { it.id == groupId }
    storage.saveYouTubeGroups(updated)
    _uiState.update { it.copy(youtubeGroups = updated, statusBanner = "Grupo excluído.") }
  }

  fun addYouTubeVideoToGroup(groupId: String, video: YouTubeVideo) {
    val updated = _uiState.value.youtubeGroups.map { group ->
      if (group.id == groupId && group.videos.none { it.videoId == video.videoId }) {
        group.copy(videos = group.videos + video)
      } else group
    }
    storage.saveYouTubeGroups(updated)
    _uiState.update { it.copy(youtubeGroups = updated, statusBanner = "Vídeo adicionado ao grupo.") }
  }

  fun addYouTubeChannelToGroup(groupId: String, channel: YouTubeChannel) {
    val updated = _uiState.value.youtubeGroups.map { group ->
      if (group.id == groupId && channel.channelId !in group.channelIds) {
        group.copy(channelIds = group.channelIds + channel.channelId)
      } else group
    }
    storage.saveYouTubeGroups(updated)
    _uiState.update { it.copy(youtubeGroups = updated, statusBanner = "Canal adicionado ao grupo.") }
  }

  fun removeYouTubeVideoFromGroup(groupId: String, videoId: String) {
    val updated = _uiState.value.youtubeGroups.map { group ->
      if (group.id == groupId) group.copy(videos = group.videos.filterNot { it.videoId == videoId }) else group
    }
    storage.saveYouTubeGroups(updated)
    _uiState.update { it.copy(youtubeGroups = updated) }
  }

  fun removeYouTubeChannelFromGroup(groupId: String, channelId: String) {
    val updated = _uiState.value.youtubeGroups.map { group ->
      if (group.id == groupId) group.copy(channelIds = group.channelIds - channelId) else group
    }
    storage.saveYouTubeGroups(updated)
    _uiState.update { it.copy(youtubeGroups = updated) }
  }

  fun openYouTubeVideo(video: YouTubeVideo) {
    _uiState.update { it.copy(activeYouTubeVideo = video) }
  }

  fun closeYouTubeVideo() {
    _uiState.update { it.copy(activeYouTubeVideo = null) }
  }

  fun reportPlaybackProgress(
    itemId: String?,
    positionMs: Long,
    durationMs: Long,
    completed: Boolean = false,
  ) {
    if (itemId.isNullOrBlank()) return
    if (completed && !itemId.isNullOrBlank()) completedPlaybackItemIds.add(itemId)
    if (!completed && itemId in completedPlaybackItemIds) return
    if (playbackProgressJob?.isActive == true && !completed) return
    val config = _uiState.value.jellyfinConfig
    playbackProgressJob = viewModelScope.launch {
      jellyfinRepo.updatePlaybackProgress(
        config = config,
        itemId = itemId,
        positionTicks = positionMs.coerceAtLeast(0) * 10_000,
        durationTicks = durationMs.takeIf { it > 0 }?.times(10_000),
        completed = completed,
      )
    }
  }

  fun closePlayer() {
    _uiState.update { it.copy(activePlayback = null) }
    playbackProgressJob?.invokeOnCompletion {
      if (_uiState.value.jellyfinConfig.isConnected) refreshJellyfinHome()
    }
  }

  fun hasNextJellyfinEpisode(): Boolean {
    val activeId = _uiState.value.activePlayback?.jellyfinItemId ?: return false
    val index = _uiState.value.jellyfinEpisodes.indexOfFirst { it.id == activeId }
    return index >= 0 && index < _uiState.value.jellyfinEpisodes.lastIndex
  }

  fun playNextJellyfinEpisode() {
    val state = _uiState.value
    val activeId = state.activePlayback?.jellyfinItemId ?: return
    val index = state.jellyfinEpisodes.indexOfFirst { it.id == activeId }
    state.jellyfinEpisodes.getOrNull(index + 1)?.let(::playJellyfinItem)
  }

  fun handleJellyfinPlaybackCompleted(itemId: String?) {
    reportPlaybackProgress(itemId, 0, 0, completed = true)
    playNextJellyfinEpisode()
  }

  fun refreshAllSources() {
    refreshJellyfinHome()
    refreshActiveJellyfinCatalog()
    val m3uUrl = _uiState.value.m3uUrl
    if (m3uUrl.isNotBlank()) loadM3uFromUrl(m3uUrl)
    refreshYouTubeFeed()
  }

  private suspend fun readTextFromUri(uri: Uri): String? = withContext(Dispatchers.IO) {
    runCatching {
      getApplication<Application>().contentResolver.openInputStream(uri)?.use { stream ->
        stream.bufferedReader(Charsets.UTF_8).readText()
      }
    }.getOrNull()
  }
}
