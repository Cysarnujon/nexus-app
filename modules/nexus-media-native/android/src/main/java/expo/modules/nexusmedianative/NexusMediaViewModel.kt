package expo.modules.nexusmedianative

import android.app.Application
import android.content.Intent
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import expo.modules.nexusmedianative.data.JellyfinConfig
import expo.modules.nexusmedianative.data.JellyfinMediaItem
import expo.modules.nexusmedianative.data.JellyfinRepository
import expo.modules.nexusmedianative.data.M3uChannel
import expo.modules.nexusmedianative.data.M3uParser
import expo.modules.nexusmedianative.data.MainDestination
import expo.modules.nexusmedianative.data.MediaStorage
import expo.modules.nexusmedianative.data.PlaybackTarget
import expo.modules.nexusmedianative.data.QuickConnectUiState
import expo.modules.nexusmedianative.data.YouTubeChannel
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

data class NexusMediaUiState(
  val destination: MainDestination = MainDestination.HOME,
  val jellyfinConfig: JellyfinConfig = JellyfinConfig(),
  val jellyfinLoading: Boolean = false,
  val jellyfinError: String? = null,
  val continueWatching: List<JellyfinMediaItem> = emptyList(),
  val latestJellyfin: List<JellyfinMediaItem> = emptyList(),
  val quickConnect: QuickConnectUiState = QuickConnectUiState(),
  val m3uUrl: String = "",
  val m3uLoading: Boolean = false,
  val m3uError: String? = null,
  val m3uChannels: List<M3uChannel> = emptyList(),
  val youtubeChannels: List<YouTubeChannel> = emptyList(),
  val youtubeVideos: List<YouTubeVideo> = emptyList(),
  val youtubeLoading: Boolean = false,
  val youtubeError: String? = null,
  val activePlayback: PlaybackTarget? = null,
  val statusBanner: String? = null,
)

/**
 * Coordinates media repositories, local persistence, Quick Connect polling, and playback state.
 */
class NexusMediaViewModel(application: Application) : AndroidViewModel(application) {
  private val storage = MediaStorage(application)
  private val jellyfinRepo = JellyfinRepository(application)
  private val m3uParser = M3uParser()
  private val youtubeRepo = YouTubePocketRepository()

  private val _uiState = MutableStateFlow(NexusMediaUiState())
  val uiState: StateFlow<NexusMediaUiState> = _uiState.asStateFlow()

  private var quickConnectJob: Job? = null

  init {
    loadInitialState()
  }

  private fun loadInitialState() {
    val jfConfig = storage.loadJellyfinConfig()
    val savedM3uUrl = storage.loadM3uUrl()
    val savedM3uRaw = storage.loadM3uRaw()
    val favorites = storage.loadFavoriteChannels()
    val parsedChannels = m3uParser.parse(savedM3uRaw, favorites)
    val ytChannels = storage.loadYouTubeChannels()

    _uiState.update {
      it.copy(
        jellyfinConfig = jfConfig,
        m3uUrl = savedM3uUrl,
        m3uChannels = parsedChannels,
        youtubeChannels = ytChannels,
      )
    }

    if (jfConfig.isConnected) refreshJellyfinHome()
    if (ytChannels.isNotEmpty()) refreshYouTubeFeed()
  }

  fun selectDestination(destination: MainDestination) {
    _uiState.update { it.copy(destination = destination, statusBanner = null) }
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
              storage.saveJellyfinConfig(authenticatedConfig)
              _uiState.update {
                it.copy(
                  jellyfinConfig = authenticatedConfig,
                  quickConnect = QuickConnectUiState(),
                  statusBanner = "Quick Connect aprovado! Conectado como ${authenticatedConfig.username}.",
                )
              }
              refreshJellyfinHome()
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
    storage.clearJellyfinConfig()
    _uiState.update {
      it.copy(
        jellyfinConfig = JellyfinConfig(
          serverUrl = it.jellyfinConfig.serverUrl,
          username = it.jellyfinConfig.username,
        ),
        continueWatching = emptyList(),
        latestJellyfin = emptyList(),
        statusBanner = "Jellyfin desconectado.",
      )
    }
  }

  fun refreshJellyfinHome() {
    val config = _uiState.value.jellyfinConfig
    if (!config.isConnected) return
    viewModelScope.launch {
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

  fun playJellyfinItem(item: JellyfinMediaItem) {
    val config = _uiState.value.jellyfinConfig
    if (!config.isConnected) return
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

  fun loadM3uFromUrl(url: String) {
    if (url.isBlank()) {
      _uiState.update { it.copy(m3uError = "Cole uma URL M3U válida.") }
      return
    }
    viewModelScope.launch {
      _uiState.update { it.copy(m3uLoading = true, m3uError = null, m3uUrl = url.trim()) }
      m3uParser.fetchFromUrl(url).fold(
        onSuccess = { raw ->
          applyM3uRaw(raw, sourceUrl = url.trim())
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

  private fun applyM3uRaw(raw: String, sourceUrl: String?) {
    if (sourceUrl != null) storage.saveM3uUrl(sourceUrl)
    storage.saveM3uRaw(raw)
    val favorites = storage.loadFavoriteChannels()
    val channels = m3uParser.parse(raw, favorites)
    _uiState.update {
      it.copy(
        m3uLoading = false,
        m3uError = if (channels.isEmpty()) "Nenhum canal encontrado no M3U." else null,
        m3uChannels = channels,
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

  fun playM3uChannel(channel: M3uChannel) {
    _uiState.update {
      it.copy(
        activePlayback = PlaybackTarget(
          title = channel.name,
          subtitle = "TV ao Vivo • ${channel.group}",
          streamUrl = channel.streamUrl,
          isLive = true,
        )
      )
    }
  }

  fun importYouTubeCsvFromUri(uri: Uri) {
    viewModelScope.launch {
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
    if (channels.isEmpty()) return
    viewModelScope.launch {
      _uiState.update { it.copy(youtubeLoading = true, youtubeError = null) }
      val videos = youtubeRepo.fetchLatestVideos(channels)
      _uiState.update {
        it.copy(
          youtubeLoading = false,
          youtubeVideos = videos,
          youtubeError = if (videos.isEmpty()) "Não foi possível carregar vídeos via RSS." else null,
        )
      }
    }
  }

  fun openYouTubeVideo(video: YouTubeVideo) {
    val app = getApplication<Application>()
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse(video.watchUrl)).apply {
      addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    }
    runCatching { app.startActivity(intent) }
      .onFailure {
        _uiState.update { state ->
          state.copy(statusBanner = "Não foi possível abrir ${video.watchUrl}")
        }
      }
  }

  fun closePlayer() {
    _uiState.update { it.copy(activePlayback = null) }
  }

  fun refreshAllSources() {
    refreshJellyfinHome()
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
