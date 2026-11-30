package expo.modules.nexusmedianative.data

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.jellyfin.sdk.api.client.ApiClient
import org.jellyfin.sdk.api.client.exception.InvalidStatusException
import org.jellyfin.sdk.api.client.extensions.imageApi
import org.jellyfin.sdk.api.client.extensions.itemsApi
import org.jellyfin.sdk.api.client.extensions.quickConnectApi
import org.jellyfin.sdk.api.client.extensions.userApi
import org.jellyfin.sdk.api.client.extensions.videosApi
import org.jellyfin.sdk.createJellyfin
import org.jellyfin.sdk.model.ClientInfo
import org.jellyfin.sdk.model.api.AuthenticateUserByName
import org.jellyfin.sdk.model.api.BaseItemDto
import org.jellyfin.sdk.model.api.BaseItemKind
import org.jellyfin.sdk.model.api.ImageType
import org.jellyfin.sdk.model.api.ItemSortBy
import org.jellyfin.sdk.model.api.QuickConnectDto
import org.jellyfin.sdk.model.api.QuickConnectResult
import org.jellyfin.sdk.model.api.SortOrder
import java.util.UUID

/**
 * Handles Jellyfin authentication (password and Quick Connect) and library queries via the official SDK.
 */
class JellyfinRepository(context: Context) {
  private val jellyfin = createJellyfin {
    this.context = context.applicationContext
    clientInfo = ClientInfo(name = "Nexus Media", version = "1.0.0")
  }

  private fun normalizeBaseUrl(rawUrl: String): String {
    val trimmed = rawUrl.trim().trimEnd('/')
    return if (trimmed.startsWith("http://", ignoreCase = true) ||
      trimmed.startsWith("https://", ignoreCase = true)
    ) {
      trimmed
    } else {
      "http://$trimmed"
    }
  }

  private fun buildApi(serverUrl: String, accessToken: String? = null): ApiClient =
    jellyfin.createApi(baseUrl = normalizeBaseUrl(serverUrl), accessToken = accessToken)

  suspend fun loginWithPassword(
    serverUrl: String,
    username: String,
    password: String,
  ): Result<JellyfinConfig> = withContext(Dispatchers.IO) {
    runCatching {
      val cleanUrl = normalizeBaseUrl(serverUrl)
      val api = buildApi(cleanUrl)
      val authResponse = api.userApi.authenticateUserByName(
        data = AuthenticateUserByName(
          username = username.trim(),
          pw = password,
        ),
      )
      val auth = authResponse.content
      val token = auth.accessToken ?: error("Servidor não retornou token de acesso.")
      val userId = auth.user?.id?.toString() ?: error("Usuário inválido retornado pelo servidor.")
      val resolvedUser = auth.user?.name ?: username.trim()
      JellyfinConfig(
        serverUrl = cleanUrl,
        username = resolvedUser,
        userId = userId,
        accessToken = token,
      )
    }.recoverCatching { throwable ->
      if (throwable is InvalidStatusException && throwable.status == 401) {
        error("Usuário ou senha incorretos.")
      }
      throw throwable
    }
  }

  suspend fun initiateQuickConnect(serverUrl: String): Result<QuickConnectResult> =
    withContext(Dispatchers.IO) {
      runCatching {
        val cleanUrl = normalizeBaseUrl(serverUrl)
        val api = buildApi(cleanUrl)
        val enabled = api.quickConnectApi.getQuickConnectEnabled().content
        if (!enabled) {
          error("Quick Connect está desativado neste servidor Jellyfin.")
        }
        val state = api.quickConnectApi.initiateQuickConnect().content
        state
      }
    }

  suspend fun checkQuickConnect(serverUrl: String, secret: String): Result<JellyfinConfig?> =
    withContext(Dispatchers.IO) {
      runCatching {
        val cleanUrl = normalizeBaseUrl(serverUrl)
        val api = buildApi(cleanUrl)
        val stateResponse = api.quickConnectApi.getQuickConnectState(
          data = QuickConnectDto(secret = secret),
        )
        val state = stateResponse.content
        if (state.authenticated != true) {
          return@runCatching null
        }
        val authResponse = api.userApi.authenticateWithQuickConnect(
          data = QuickConnectDto(secret = secret),
        )
        val auth = authResponse.content
        val token = auth.accessToken ?: error("Token ausente após Quick Connect.")
        val userId = auth.user?.id?.toString() ?: error("Usuário ausente após Quick Connect.")
        JellyfinConfig(
          serverUrl = cleanUrl,
          username = auth.user?.name ?: "Quick Connect",
          userId = userId,
          accessToken = token,
        )
      }
    }

  suspend fun fetchHomeSections(config: JellyfinConfig): Result<Pair<List<JellyfinMediaItem>, List<JellyfinMediaItem>>> =
    withContext(Dispatchers.IO) {
      runCatching {
        if (!config.isConnected) return@runCatching emptyList<JellyfinMediaItem>() to emptyList()
        val api = buildApi(config.serverUrl, config.accessToken)
        val userUuid = UUID.fromString(config.userId)

        val resumeResponse = api.itemsApi.getResumeItems(
          userId = userUuid,
          limit = 15,
        ).content
        val latestResponse = api.itemsApi.getItems(
          userId = userUuid,
          recursive = true,
          includeItemTypes = listOf(
            BaseItemKind.MOVIE,
            BaseItemKind.SERIES,
            BaseItemKind.EPISODE,
          ),
          sortBy = listOf(ItemSortBy.DATE_CREATED),
          sortOrder = listOf(SortOrder.DESCENDING),
          limit = 20,
        ).content

        val resumeItems = resumeResponse.items.orEmpty().map { it.toMediaItem(api) }
        val latestItems = latestResponse.items.orEmpty().map { it.toMediaItem(api) }
        resumeItems to latestItems
      }
    }

  suspend fun resolvePlayableStreamUrl(config: JellyfinConfig, item: JellyfinMediaItem): Result<String> =
    withContext(Dispatchers.IO) {
      runCatching {
        if (!item.streamUrl.isNullOrBlank()) return@runCatching item.streamUrl
        val api = buildApi(config.serverUrl, config.accessToken)
        val userUuid = UUID.fromString(config.userId)
        val parentUuid = UUID.fromString(item.id)
        val episodes = api.itemsApi.getItems(
          userId = userUuid,
          parentId = parentUuid,
          recursive = true,
          includeItemTypes = listOf(BaseItemKind.EPISODE),
          sortBy = listOf(ItemSortBy.PARENT_INDEX_NUMBER, ItemSortBy.INDEX_NUMBER),
          sortOrder = listOf(SortOrder.ASCENDING),
          limit = 1,
        ).content
        val firstEpisode = episodes.items.orEmpty().firstOrNull()
          ?: error("Nenhum episódio reproduzível encontrado para esta série.")
        api.videosApi.getVideoStreamUrl(
          itemId = firstEpisode.id,
          static = true,
        )
      }
    }

  private fun BaseItemDto.toMediaItem(api: ApiClient): JellyfinMediaItem {
    val imageUrl = runCatching {
      api.imageApi.getItemImageUrl(
        itemId = id,
        imageType = ImageType.PRIMARY,
        maxWidth = 420,
      )
    }.getOrNull()

    val isSeriesContainer = type == BaseItemKind.SERIES
    val streamUrl = if (isSeriesContainer) {
      null
    } else {
      runCatching {
        api.videosApi.getVideoStreamUrl(
          itemId = id,
          static = true,
        )
      }.getOrNull()
    }

    val kindLabel = when (type) {
      BaseItemKind.MOVIE -> "Filme"
      BaseItemKind.SERIES -> "Série"
      BaseItemKind.EPISODE -> "Episódio"
      else -> "Mídia"
    }

    val subtitle = when (type) {
      BaseItemKind.EPISODE -> listOfNotNull(
        seriesName,
        parentIndexNumber?.let { s -> indexNumber?.let { e -> "T${s} • E${e}" } },
      ).joinToString(" • ").ifBlank { kindLabel }

      else -> productionYear?.toString() ?: kindLabel
    }

    return JellyfinMediaItem(
      id = id.toString(),
      title = name ?: "Sem título",
      subtitle = subtitle,
      imageUrl = imageUrl,
      streamUrl = streamUrl,
      kindLabel = kindLabel,
    )
  }
}
