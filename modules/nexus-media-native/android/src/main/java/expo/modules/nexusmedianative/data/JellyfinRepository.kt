package expo.modules.nexusmedianative.data

import android.content.Context
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import org.jellyfin.sdk.api.client.ApiClient
import org.jellyfin.sdk.api.client.exception.InvalidStatusException
import org.jellyfin.sdk.api.client.extensions.imageApi
import org.jellyfin.sdk.api.client.extensions.itemsApi
import org.jellyfin.sdk.api.client.extensions.playStateApi
import org.jellyfin.sdk.api.client.extensions.quickConnectApi
import org.jellyfin.sdk.api.client.extensions.userApi
import org.jellyfin.sdk.api.client.extensions.userLibraryApi
import org.jellyfin.sdk.api.client.extensions.videosApi
import org.jellyfin.sdk.createJellyfin
import org.jellyfin.sdk.model.ClientInfo
import org.jellyfin.sdk.model.api.AuthenticateUserByName
import org.jellyfin.sdk.model.api.BaseItemDto
import org.jellyfin.sdk.model.api.BaseItemKind
import org.jellyfin.sdk.model.api.ImageType
import org.jellyfin.sdk.model.api.ItemFields
import org.jellyfin.sdk.model.api.ItemSortBy
import org.jellyfin.sdk.model.api.QuickConnectDto
import org.jellyfin.sdk.model.api.QuickConnectResult
import org.jellyfin.sdk.model.api.SortOrder
import org.jellyfin.sdk.model.api.UpdateUserItemDataDto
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
          secret = secret,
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
      resultOf {
        if (!config.isConnected) return@resultOf emptyList<JellyfinMediaItem>() to emptyList()
        val api = buildApi(config.serverUrl, config.accessToken)
        val userUuid = UUID.fromString(config.userId)

        coroutineScope {
          val resumeItems = async {
            api.itemsApi.getResumeItems(userId = userUuid, limit = 15)
              .content.items.orEmpty().map { it.toMediaItem(api) }
          }
          val latestItems = async {
            api.itemsApi.getItems(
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
            ).content.items.orEmpty().map { it.toMediaItem(api) }
          }
          resumeItems.await() to latestItems.await()
        }
      }
    }

  suspend fun fetchCatalogPage(
    config: JellyfinConfig,
    kind: JellyfinCatalogKind,
    section: MediaHubSection,
    startIndex: Int,
    searchTerm: String? = null,
    genre: String? = null,
  ): Result<JellyfinCatalogPage> = withContext(Dispatchers.IO) {
    resultOf {
      if (!config.isConnected) return@resultOf JellyfinCatalogPage(emptyList(), startIndex, false)
      val api = buildApi(config.serverUrl, config.accessToken)
      val itemTypes = when (kind) {
        JellyfinCatalogKind.MOVIES -> listOf(BaseItemKind.MOVIE)
        JellyfinCatalogKind.SERIES -> listOf(BaseItemKind.SERIES)
        JellyfinCatalogKind.ALL -> if (section == MediaHubSection.HISTORY || section == MediaHubSection.MY_LIST) {
          listOf(BaseItemKind.MOVIE, BaseItemKind.SERIES, BaseItemKind.EPISODE)
        } else {
          listOf(BaseItemKind.MOVIE, BaseItemKind.SERIES)
        }
      }
      val pageSize = 40
      val response = api.itemsApi.getItems(
          userId = UUID.fromString(config.userId),
          recursive = true,
          includeItemTypes = itemTypes,
          sortBy = listOf(if (section == MediaHubSection.HISTORY) ItemSortBy.DATE_PLAYED else ItemSortBy.DATE_CREATED),
          sortOrder = listOf(SortOrder.DESCENDING),
          fields = listOf(ItemFields.GENRES, ItemFields.TAGS),
          enableUserData = true,
          isFavorite = if (section == MediaHubSection.MY_LIST) true else null,
          isPlayed = if (section == MediaHubSection.HISTORY) true else null,
          searchTerm = searchTerm?.takeIf(String::isNotBlank),
          genres = genre?.let(::listOf) ?: emptyList(),
          enableTotalRecordCount = false,
          startIndex = startIndex,
          limit = pageSize,
        ).content
      val page = response.items.orEmpty().map { it.toMediaItem(api) }
      JellyfinCatalogPage(
        items = page,
        nextStartIndex = startIndex + page.size,
        hasMore = page.size == pageSize,
      )
    }
  }

  suspend fun fetchItemDetails(config: JellyfinConfig, itemId: String): Result<JellyfinMediaItem> =
    withContext(Dispatchers.IO) {
      resultOf {
        val api = buildApi(config.serverUrl, config.accessToken)
        api.userLibraryApi.getItem(UUID.fromString(itemId), UUID.fromString(config.userId)).content.toMediaItem(api)
      }
    }

  suspend fun fetchSeasons(config: JellyfinConfig, seriesId: String): Result<List<JellyfinMediaItem>> =
    withContext(Dispatchers.IO) {
      resultOf {
        val api = buildApi(config.serverUrl, config.accessToken)
        api.itemsApi.getItems(
          userId = UUID.fromString(config.userId),
          parentId = UUID.fromString(seriesId),
          recursive = true,
          includeItemTypes = listOf(BaseItemKind.SEASON),
          sortBy = listOf(ItemSortBy.INDEX_NUMBER),
          sortOrder = listOf(SortOrder.ASCENDING),
          enableUserData = true,
          limit = 100,
        ).content.items.orEmpty().map { it.toMediaItem(api) }
      }
    }

  suspend fun fetchEpisodes(config: JellyfinConfig, seriesId: String, seasonId: String): Result<List<JellyfinMediaItem>> =
    withContext(Dispatchers.IO) {
      resultOf {
        val api = buildApi(config.serverUrl, config.accessToken)
        api.itemsApi.getItems(
          userId = UUID.fromString(config.userId),
          parentId = UUID.fromString(seasonId),
          recursive = true,
          includeItemTypes = listOf(BaseItemKind.EPISODE),
          sortBy = listOf(ItemSortBy.INDEX_NUMBER),
          sortOrder = listOf(SortOrder.ASCENDING),
          fields = listOf(ItemFields.GENRES, ItemFields.TAGS),
          enableUserData = true,
          limit = 200,
        ).content.items.orEmpty().map { it.toMediaItem(api) }
      }
    }

  suspend fun setFavorite(config: JellyfinConfig, itemId: String, favorite: Boolean): Result<Boolean> =
    withContext(Dispatchers.IO) {
      resultOf {
        val api = buildApi(config.serverUrl, config.accessToken)
        val id = UUID.fromString(itemId)
        val userId = UUID.fromString(config.userId)
        val response = if (favorite) api.userLibraryApi.markFavoriteItem(id, userId)
        else api.userLibraryApi.unmarkFavoriteItem(id, userId)
        response.content.isFavorite
      }
    }

  suspend fun updatePlaybackProgress(
    config: JellyfinConfig,
    itemId: String,
    positionTicks: Long,
    durationTicks: Long?,
    completed: Boolean,
  ): Result<Unit> = withContext(Dispatchers.IO) {
    resultOf {
      val api = buildApi(config.serverUrl, config.accessToken)
      val id = UUID.fromString(itemId)
      val userId = UUID.fromString(config.userId)
      if (completed) {
        api.playStateApi.markPlayedItem(id, userId)
      } else {
        val percentage = durationTicks?.takeIf { it > 0 }
          ?.let { (positionTicks.toDouble() / it * 100).coerceIn(0.0, 100.0) }
        api.itemsApi.updateItemUserData(
          itemId = id,
          userId = userId,
          data = UpdateUserItemDataDto(
            playbackPositionTicks = positionTicks,
            playedPercentage = percentage,
            played = false,
          ),
        )
      }
      Unit
    }
  }

  suspend fun resolvePlayableStreamUrl(config: JellyfinConfig, item: JellyfinMediaItem): Result<String> =
    withContext(Dispatchers.IO) {
      resultOf {
        if (!item.streamUrl.isNullOrBlank()) return@resultOf item.streamUrl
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
    val backdropImageUrl = if (!backdropImageTags.isNullOrEmpty() || !parentBackdropImageTags.isNullOrEmpty()) {
      runCatching {
        api.imageApi.getItemImageUrl(
          itemId = id,
          imageType = ImageType.BACKDROP,
          maxWidth = 1400,
        )
      }.getOrNull()
    } else null

    val streamUrl = if (type == BaseItemKind.MOVIE || type == BaseItemKind.EPISODE) {
      runCatching {
        api.videosApi.getVideoStreamUrl(
          itemId = id,
          static = true,
        )
      }.getOrNull()
    } else {
      null
    }

    val kindLabel = when (type) {
      BaseItemKind.MOVIE -> "Filme"
      BaseItemKind.SERIES -> "Série"
      BaseItemKind.SEASON -> "Temporada"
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
      mediaType = when (type) {
        BaseItemKind.MOVIE -> JellyfinMediaType.MOVIE
        BaseItemKind.SERIES -> JellyfinMediaType.SERIES
        BaseItemKind.EPISODE -> JellyfinMediaType.EPISODE
        else -> JellyfinMediaType.OTHER
      },
      genres = genres.orEmpty(),
      tags = tags.orEmpty(),
      overview = overview,
      productionYear = productionYear,
      runtimeTicks = runTimeTicks,
      officialRating = officialRating,
      communityRating = communityRating,
      isFavorite = userData?.isFavorite == true,
      playbackPositionTicks = userData?.playbackPositionTicks ?: 0,
      played = userData?.played == true,
      indexNumber = indexNumber,
      parentIndexNumber = parentIndexNumber,
      seasonId = seasonId?.toString(),
      backdropImageUrl = backdropImageUrl,
    )
  }

  private suspend fun <T> resultOf(block: suspend () -> T): Result<T> = try {
    Result.success(block())
  } catch (cancelled: CancellationException) {
    throw cancelled
  } catch (error: Throwable) {
    Result.failure(error)
  }
}
