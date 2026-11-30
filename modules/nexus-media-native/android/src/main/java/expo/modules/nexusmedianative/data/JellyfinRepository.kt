package expo.modules.nexusmedianative.data

import android.content.Context
import android.provider.Settings
import java.io.IOException
import java.net.ConnectException
import java.net.HttpURLConnection
import java.net.SocketTimeoutException
import java.net.URI
import java.net.UnknownHostException
import java.net.URL
import javax.net.ssl.SSLException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import org.jellyfin.sdk.api.client.ApiClient
import org.jellyfin.sdk.api.client.extensions.imageApi
import org.jellyfin.sdk.api.client.extensions.itemsApi
import org.jellyfin.sdk.api.client.extensions.playStateApi
import org.jellyfin.sdk.api.client.extensions.quickConnectApi
import org.jellyfin.sdk.api.client.extensions.userApi
import org.jellyfin.sdk.api.client.extensions.userLibraryApi
import org.jellyfin.sdk.api.client.extensions.videosApi
import org.jellyfin.sdk.createJellyfin
import org.jellyfin.sdk.model.ClientInfo
import org.jellyfin.sdk.model.DeviceInfo
import org.jellyfin.sdk.model.api.BaseItemDto
import org.jellyfin.sdk.model.api.BaseItemKind
import org.jellyfin.sdk.model.api.ImageType
import org.jellyfin.sdk.model.api.ItemFields
import org.jellyfin.sdk.model.api.ItemSortBy
import org.jellyfin.sdk.model.api.QuickConnectDto
import org.jellyfin.sdk.model.api.QuickConnectResult
import org.jellyfin.sdk.model.api.SortOrder
import org.jellyfin.sdk.model.api.UpdateUserItemDataDto
import org.json.JSONObject
import java.util.UUID

/**
 * Handles Jellyfin authentication (password and Quick Connect) and library queries via the official SDK.
 */
class JellyfinRepository(context: Context) {
  private val applicationContext = context.applicationContext
  private val deviceInfo = DeviceInfo(
    id = Settings.Secure.getString(applicationContext.contentResolver, Settings.Secure.ANDROID_ID)
      ?.takeIf(String::isNotBlank)
      ?.let { "$it-nexus-media" }
      ?: "nexus-media-${UUID.randomUUID()}",
    name = "Android",
  )

  private val jellyfin = createJellyfin {
    this.context = applicationContext
    clientInfo = ClientInfo(name = "Nexus Media", version = "1.0.0")
    this.deviceInfo = this@JellyfinRepository.deviceInfo
  }

  private fun normalizeBaseUrl(rawUrl: String): String {
    val input = rawUrl.trim().trimEnd('/')
    require(input.isNotBlank()) { "Informe o endereço IP ou domínio do servidor Jellyfin." }

    val candidate = if (SCHEME_PATTERN.containsMatchIn(input)) input else "http://$input"
    val parsed = try {
      URI(candidate)
    } catch (error: Exception) {
      throw IllegalArgumentException("Endereço inválido. Informe o IP e, se necessário, a porta do Jellyfin.", error)
    }

    val scheme = parsed.scheme?.lowercase()
    require(scheme == "http" || scheme == "https") {
      "Use um endereço HTTP ou HTTPS para o servidor Jellyfin."
    }
    val host = parsed.host
    require(!host.isNullOrBlank()) {
      "Endereço inválido. Informe somente o IP ou domínio, por exemplo 192.168.1.20."
    }
    require(parsed.userInfo == null && parsed.rawQuery == null && parsed.rawFragment == null) {
      "Informe apenas o endereço base do servidor, sem usuário, senha, consulta ou fragmento."
    }
    require(parsed.port == -1 || parsed.port in 1..65535) {
      "Porta inválida. Informe uma porta entre 1 e 65535."
    }

    // Jellyfin's default HTTP port is 8096. HTTPS keeps its standard 443 default.
    val port = if (parsed.port == -1 && scheme == "http") DEFAULT_HTTP_PORT else parsed.port
    val authorityHost = if (host.contains(':') && !host.startsWith('[')) "[$host]" else host
    val authority = if (port == -1) authorityHost else "$authorityHost:$port"
    val basePath = parsed.rawPath.orEmpty().trimEnd('/')
    return "$scheme://$authority$basePath"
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
      val connection = (URL("$cleanUrl/Users/AuthenticateByName").openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        connectTimeout = NETWORK_TIMEOUT_MS
        readTimeout = NETWORK_TIMEOUT_MS
        doOutput = true
        setRequestProperty("Accept", "application/json")
        setRequestProperty("Content-Type", "application/json; charset=utf-8")
        setRequestProperty("Authorization", mediaBrowserAuthorizationHeader())
      }

      val auth = try {
        val requestBody = JSONObject()
          .put("Username", username.trim())
          .put("Pw", password)
          .toString()
          .toByteArray(Charsets.UTF_8)
        connection.outputStream.use { output -> output.write(requestBody) }

        val responseCode = connection.responseCode
        if (responseCode !in 200..299) throw JellyfinHttpException(responseCode)
        connection.inputStream.bufferedReader(Charsets.UTF_8).use { input ->
          JSONObject(input.readText())
        }
      } finally {
        connection.disconnect()
      }

      val token = auth.optString("AccessToken").takeUnless { it == "null" }.orEmpty()
      val user = auth.optJSONObject("User")
      val userId = user?.optString("Id")?.takeUnless { it == "null" }.orEmpty()
      val resolvedUser = user?.optString("Name")?.takeUnless { it == "null" }
        ?.takeIf(String::isNotBlank) ?: username.trim()
      require(token.isNotBlank()) { "Servidor Jellyfin não retornou AccessToken." }
      require(userId.isNotBlank()) { "Resposta Jellyfin sem UserId válido." }
      JellyfinConfig(
        serverUrl = cleanUrl,
        username = resolvedUser,
        userId = userId,
        accessToken = token,
      )
    }.recoverCatching { throwable ->
      throw IllegalStateException(loginErrorMessage(throwable), throwable)
    }
  }

  private fun loginErrorMessage(error: Throwable): String {
    val causes = generateSequence(error) { it.cause }.toList()
    val status = causes.filterIsInstance<JellyfinHttpException>().firstOrNull()?.statusCode
    if (status == 401) return "Usuário ou senha incorretos."
    if (status == 404) return "API Jellyfin não encontrada. Confira o IP, a porta e o caminho base do servidor."
    if (status != null && status >= 500) return "O servidor Jellyfin respondeu com erro HTTP $status. Verifique o servidor."
    if (status != null) return "O servidor Jellyfin respondeu com HTTP $status. Confira o endereço e as credenciais."

    return when {
      causes.any { it is UnknownHostException } ->
        "Não foi possível localizar o servidor. Confira o IP e se o celular está na rede correta."
      causes.any { it is ConnectException } ->
        "Não foi possível abrir conexão com o servidor. Confira a porta Jellyfin (padrão HTTP: 8096), a rede Wi-Fi e o firewall."
      causes.any { it is SocketTimeoutException } ->
        "Tempo esgotado ao conectar. Confira se o celular alcança o IP do servidor e se a porta Jellyfin está aberta."
      causes.any { it is SSLException } ->
        "Falha na conexão HTTPS. Confira o certificado e o endereço HTTPS do servidor Jellyfin."
      causes.any { it is SecurityException } ->
        "O Android bloqueou o acesso à rede. Confira a permissão de internet e a política de HTTP do aplicativo."
      causes.any { it is IOException } ->
        "Falha de rede ao conectar ao Jellyfin. Confira o IP, a porta e a conexão do celular à rede local."
      else -> error.localizedMessage ?: "Falha ao autenticar no Jellyfin. Confira o endereço e tente novamente."
    }
  }

  /** Same MediaBrowser header format used for authenticated SDK calls and the TV Canais login flow. */
  private fun mediaBrowserAuthorizationHeader(): String =
    "MediaBrowser Client=\"Nexus Media\", Device=\"Android\", " +
      "DeviceId=\"${deviceInfo.id}\", Version=\"1.0.0\""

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
        val userUuid = parseJellyfinUuid(config.userId)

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
          userId = parseJellyfinUuid(config.userId),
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
        api.userLibraryApi.getItem(parseJellyfinUuid(itemId), parseJellyfinUuid(config.userId)).content.toMediaItem(api)
      }
    }

  suspend fun fetchSeasons(config: JellyfinConfig, seriesId: String): Result<List<JellyfinMediaItem>> =
    withContext(Dispatchers.IO) {
      resultOf {
        val api = buildApi(config.serverUrl, config.accessToken)
        api.itemsApi.getItems(
          userId = parseJellyfinUuid(config.userId),
          parentId = parseJellyfinUuid(seriesId),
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
          userId = parseJellyfinUuid(config.userId),
          parentId = parseJellyfinUuid(seasonId),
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
        val id = parseJellyfinUuid(itemId)
        val userId = parseJellyfinUuid(config.userId)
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
      val id = parseJellyfinUuid(itemId)
      val userId = parseJellyfinUuid(config.userId)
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
        val userUuid = parseJellyfinUuid(config.userId)
        val parentUuid = parseJellyfinUuid(item.id)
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

  /** Jellyfin usually returns UUIDs with hyphens, but some servers return the compact 32-hex form. */
  private fun parseJellyfinUuid(value: String): UUID {
    val normalized = value.trim().let { raw ->
      if (COMPACT_UUID_PATTERN.matches(raw)) {
        "${raw.substring(0, 8)}-${raw.substring(8, 12)}-${raw.substring(12, 16)}-" +
          "${raw.substring(16, 20)}-${raw.substring(20)}"
      } else {
        raw
      }
    }
    return UUID.fromString(normalized)
  }

  private companion object {
    const val DEFAULT_HTTP_PORT = 8096
    const val NETWORK_TIMEOUT_MS = 8_000
    val SCHEME_PATTERN = Regex("^[A-Za-z][A-Za-z0-9+.-]*://")
    val COMPACT_UUID_PATTERN = Regex("^[0-9a-fA-F]{32}$")
  }

  private class JellyfinHttpException(val statusCode: Int) : IOException("Jellyfin HTTP $statusCode")
}
