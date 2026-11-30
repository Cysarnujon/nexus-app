package expo.modules.nexusmedianative.data

/**
 * Top-level bottom navigation destinations inside the native Nexus Media Activity.
 */
enum class MainDestination(val label: String) {
  HOME("Início"),
  SETTINGS("Configurações"),
}

/**
 * Persisted credentials and server endpoint for the Jellyfin client.
 */
data class JellyfinConfig(
  val serverUrl: String = "",
  val username: String = "",
  val userId: String = "",
  val accessToken: String = "",
) {
  val isConnected: Boolean
    get() = serverUrl.isNotBlank() && userId.isNotBlank() && accessToken.isNotBlank()
}

/**
 * Display model for Jellyfin items shown in Home carousels.
 */
data class JellyfinMediaItem(
  val id: String,
  val title: String,
  val subtitle: String,
  val imageUrl: String?,
  val streamUrl: String?,
  val kindLabel: String,
)

/**
 * Parsed channel entry from an M3U/M3U8 playlist.
 */
data class M3uChannel(
  val id: String,
  val name: String,
  val group: String,
  val logoUrl: String?,
  val streamUrl: String,
  val isFavorite: Boolean = false,
)

/**
 * Subscribed YouTube channel extracted from an imported CSV file.
 */
data class YouTubeChannel(
  val channelId: String,
  val name: String,
) {
  val rssUrl: String
    get() = "https://www.youtube.com/feeds/videos.xml?channel_id=$channelId"
}

/**
 * Recent YouTube video parsed from a channel's Atom RSS feed.
 */
data class YouTubeVideo(
  val videoId: String,
  val title: String,
  val channelName: String,
  val publishedAt: String,
  val thumbnailUrl: String?,
  val watchUrl: String,
)

/**
 * Active playback target passed to the full-screen Media3 player overlay.
 */
data class PlaybackTarget(
  val title: String,
  val subtitle: String,
  val streamUrl: String,
  val isLive: Boolean = false,
  val headers: Map<String, String> = emptyMap(),
)

/**
 * Live state for Jellyfin Quick Connect polling.
 */
data class QuickConnectUiState(
  val isActive: Boolean = false,
  val code: String? = null,
  val statusMessage: String? = null,
)
