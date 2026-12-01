package expo.modules.nexusmedianative.data

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Persists media source configurations and cached playlists locally via SharedPreferences.
 */
class MediaStorage(context: Context) {
  private val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

  fun loadJellyfinConfig(): JellyfinConfig = JellyfinConfig(
    serverUrl = prefs.getString(KEY_JF_URL, "").orEmpty(),
    username = prefs.getString(KEY_JF_USER, "").orEmpty(),
    userId = prefs.getString(KEY_JF_USER_ID, "").orEmpty(),
    accessToken = prefs.getString(KEY_JF_TOKEN, "").orEmpty(),
  )

  fun saveJellyfinConfig(config: JellyfinConfig) {
    prefs.edit()
      .putString(KEY_JF_URL, config.serverUrl.trim())
      .putString(KEY_JF_USER, config.username.trim())
      .putString(KEY_JF_USER_ID, config.userId.trim())
      .putString(KEY_JF_TOKEN, config.accessToken.trim())
      .apply()
  }

  fun clearJellyfinConfig() {
    prefs.edit()
      .remove(KEY_JF_USER_ID)
      .remove(KEY_JF_TOKEN)
      .apply()
  }

  fun loadEpgUrl(): String = prefs.getString(KEY_EPG_URL, "").orEmpty()

  fun saveEpgUrl(url: String) {
    prefs.edit().putString(KEY_EPG_URL, url.trim()).apply()
  }

  fun loadM3uUrl(): String = prefs.getString(KEY_M3U_URL, "").orEmpty()

  fun saveM3uUrl(url: String) {
    prefs.edit().putString(KEY_M3U_URL, url.trim()).apply()
  }

  fun loadM3uSources(): List<M3uPlaylistSource> {
    val raw = prefs.getString(KEY_M3U_SOURCES, "").orEmpty()
    if (raw.isBlank()) return emptyList()
    return runCatching {
      val array = JSONArray(raw)
      buildList {
        for (i in 0 until array.length()) {
          val item = array.optJSONObject(i) ?: continue
          val id = item.optString("id").trim()
          val name = item.optString("name").trim()
          val url = item.optString("url").trim()
          if (id.isNotBlank() && name.isNotBlank() && url.isNotBlank()) {
            add(M3uPlaylistSource(id, name, url))
          }
        }
      }
    }.getOrDefault(emptyList())
  }

  fun saveM3uSources(sources: List<M3uPlaylistSource>) {
    val array = JSONArray()
    sources.forEach { source ->
      array.put(JSONObject().put("id", source.id).put("name", source.name).put("url", source.url))
    }
    prefs.edit().putString(KEY_M3U_SOURCES, array.toString()).apply()
  }

  fun loadActiveM3uSourceId(): String = prefs.getString(KEY_M3U_ACTIVE_SOURCE, "").orEmpty()

  fun saveActiveM3uSourceId(id: String) {
    prefs.edit().putString(KEY_M3U_ACTIVE_SOURCE, id).apply()
  }

  fun loadM3uRaw(): String = prefs.getString(KEY_M3U_RAW, "").orEmpty()

  fun saveM3uRaw(rawContent: String) {
    prefs.edit().putString(KEY_M3U_RAW, rawContent).apply()
  }

  fun loadFavoriteChannels(): Set<String> =
    prefs.getStringSet(KEY_M3U_FAVORITES, emptySet())?.toSet() ?: emptySet()

  fun saveFavoriteChannels(favorites: Set<String>) {
    prefs.edit().putStringSet(KEY_M3U_FAVORITES, favorites.toSet()).apply()
  }

  fun loadYouTubeChannels(): List<YouTubeChannel> {
    val raw = prefs.getString(KEY_YT_CHANNELS, "").orEmpty()
    if (raw.isBlank()) return emptyList()
    return runCatching {
      val array = JSONArray(raw)
      buildList {
        for (i in 0 until array.length()) {
          val obj = array.optJSONObject(i) ?: continue
          val channelId = obj.optString("channelId").trim()
          val name = obj.optString("name").trim()
          if (channelId.isNotEmpty()) {
            add(YouTubeChannel(channelId = channelId, name = name.ifEmpty { channelId }))
          }
        }
      }
    }.getOrDefault(emptyList())
  }

  fun saveYouTubeChannels(channels: List<YouTubeChannel>) {
    val array = JSONArray()
    channels.forEach { channel ->
      array.put(
        JSONObject()
          .put("channelId", channel.channelId)
          .put("name", channel.name)
      )
    }
    prefs.edit().putString(KEY_YT_CHANNELS, array.toString()).apply()
  }


  fun loadYouTubeGroups(): List<YouTubePocketGroup> {
    val raw = prefs.getString(KEY_YT_GROUPS, "").orEmpty()
    if (raw.isBlank()) return emptyList()
    return runCatching {
      val array = JSONArray(raw)
      buildList {
        for (i in 0 until array.length()) {
          val obj = array.optJSONObject(i) ?: continue
          val id = obj.optString("id").trim()
          val name = obj.optString("name").trim()
          if (id.isBlank() || name.isBlank()) continue
          val videos = obj.optJSONArray("videos")?.let { list ->
            buildList {
              for (j in 0 until list.length()) {
                val item = list.optJSONObject(j) ?: continue
                val videoId = item.optString("videoId").trim()
                if (videoId.isNotBlank()) add(
                  YouTubeVideo(
                    videoId = videoId,
                    title = item.optString("title"),
                    channelName = item.optString("channelName"),
                    publishedAt = item.optString("publishedAt"),
                    thumbnailUrl = item.optString("thumbnailUrl").takeIf { value -> value.isNotBlank() && value != "null" },
                    watchUrl = item.optString("watchUrl"),
                  )
                )
              }
            }
          }.orEmpty()
          val channels = obj.optJSONArray("channelIds")?.let { list ->
            buildList { for (j in 0 until list.length()) add(list.optString(j)) }
          }.orEmpty()
          add(YouTubePocketGroup(id, name, videos, channels))
        }
      }
    }.getOrDefault(emptyList())
  }

  fun saveYouTubeGroups(groups: List<YouTubePocketGroup>) {
    val array = JSONArray()
    groups.forEach { group ->
      array.put(
        JSONObject()
          .put("id", group.id)
          .put("name", group.name)
          .put("videos", JSONArray().apply {
            group.videos.forEach { video ->
              put(
                JSONObject()
                  .put("videoId", video.videoId)
                  .put("title", video.title)
                  .put("channelName", video.channelName)
                  .put("publishedAt", video.publishedAt)
                  .put("thumbnailUrl", video.thumbnailUrl)
                  .put("watchUrl", video.watchUrl)
              )
            }
          })
          .put("channelIds", JSONArray(group.channelIds))
      )
    }
    prefs.edit().putString(KEY_YT_GROUPS, array.toString()).apply()
  }

  /**
   * Exports every SharedPreferences key, including future keys added by this module.
   * String sets are tagged so their type survives JSON serialization.
   */
  fun exportAllPreferences(): String {
    val root = JSONObject()
    prefs.all.forEach { (key, value) ->
      when (value) {
        is Set<*> -> {
          val values = JSONArray()
          value.filterIsInstance<String>().forEach { values.put(it) }
          root.put(key, JSONObject().put("__nexusType", "stringSet").put("values", values))
        }
        null -> root.put(key, JSONObject.NULL)
        else -> root.put(key, value)
      }
    }
    return root.toString()
  }

  /** Replaces the module's preference store with a previously validated backup. */
  fun importAllPreferences(rawJson: String) {
    val root = JSONObject(rawJson)
    val editor = prefs.edit().clear()
    val keys = root.keys()
    while (keys.hasNext()) {
      val key = keys.next()
      val value = root.opt(key)
      when {
        value == null || value == JSONObject.NULL -> Unit
        value is JSONObject && value.optString("__nexusType") == "stringSet" -> {
          val values = value.optJSONArray("values") ?: JSONArray()
          val set = buildSet {
            for (index in 0 until values.length()) {
              val item = values.optString(index)
              if (item.isNotBlank()) add(item)
            }
          }
          editor.putStringSet(key, set)
        }
        value is String -> editor.putString(key, value)
        value is Boolean -> editor.putBoolean(key, value)
        value is Number -> {
          val number = value.toDouble()
          if (number == number.toLong().toDouble()) editor.putLong(key, number.toLong())
          else editor.putFloat(key, number.toFloat())
        }
        else -> editor.putString(key, value.toString())
      }
    }
    if (!editor.commit()) throw IllegalStateException("Não foi possível gravar as preferências restauradas.")
  }

  private companion object {
    const val PREFS_NAME = "nexus_media_native_prefs"
    const val KEY_JF_URL = "jellyfin_url"
    const val KEY_JF_USER = "jellyfin_user"
    const val KEY_JF_USER_ID = "jellyfin_user_id"
    const val KEY_JF_TOKEN = "jellyfin_token"
    const val KEY_M3U_URL = "m3u_url"
    const val KEY_EPG_URL = "xmltv_epg_url"
    const val KEY_M3U_RAW = "m3u_raw"
    const val KEY_M3U_SOURCES = "m3u_sources_json"
    const val KEY_M3U_ACTIVE_SOURCE = "m3u_active_source"
    const val KEY_M3U_FAVORITES = "m3u_favorites"
    const val KEY_YT_CHANNELS = "youtube_channels_json"
    const val KEY_YT_GROUPS = "youtube_groups_json"
  }
}
