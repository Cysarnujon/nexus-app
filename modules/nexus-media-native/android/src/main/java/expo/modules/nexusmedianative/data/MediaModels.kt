package expo.modules.nexusmedianative.data

/**
 * Top-level bottom navigation destinations inside the native Nexus Media Activity.
 */
enum class MainDestination(val label: String) {
  HOME("Início"),
  YOUTUBE("YouTube Pocket"),
  JELLYFIN("Jellyfin"),
  LIVE_TV("TV ao Vivo"),
  SETTINGS("Configurações"),
}

/** Sections opened from the expandable native media menu. */
enum class MediaHubSection(val label: String) {
  HOME("Início"),
  MOVIES("Filmes"),
  SERIES("Séries"),
  ANIME("Animes"),
  TELENOVELAS("Novelas"),
  MY_LIST("Minha lista"),
  HISTORY("Histórico"),
  SEARCH("Pesquisa"),
  YOUTUBE("YouTube PocketTube"),
}

enum class JellyfinCatalogKind {
  MOVIES,
  SERIES,
  ALL,
}

val MediaHubSection.catalogKind: JellyfinCatalogKind?
  get() = when (this) {
    MediaHubSection.MOVIES -> JellyfinCatalogKind.MOVIES
    MediaHubSection.SERIES,
    MediaHubSection.ANIME,
    MediaHubSection.TELENOVELAS -> JellyfinCatalogKind.SERIES
    MediaHubSection.MY_LIST,
    MediaHubSection.HISTORY,
    MediaHubSection.SEARCH -> JellyfinCatalogKind.ALL
    else -> null
  }

enum class JellyfinMediaType {
  MOVIE,
  SERIES,
  EPISODE,
  OTHER,
}

data class JellyfinCatalogPage(
  val items: List<JellyfinMediaItem>,
  val nextStartIndex: Int,
  val hasMore: Boolean,
)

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
  val mediaType: JellyfinMediaType = JellyfinMediaType.OTHER,
  val genres: List<String> = emptyList(),
  val tags: List<String> = emptyList(),
  val overview: String? = null,
  val productionYear: Int? = null,
  val runtimeTicks: Long? = null,
  val officialRating: String? = null,
  val communityRating: Float? = null,
  val isFavorite: Boolean = false,
  val playbackPositionTicks: Long = 0,
  val played: Boolean = false,
  val indexNumber: Int? = null,
  val parentIndexNumber: Int? = null,
  val seasonId: String? = null,
  val backdropImageUrl: String? = null,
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
  val tvgId: String? = null,
)

data class EpgProgram(
  val channelId: String,
  val title: String,
  val description: String?,
  val startMillis: Long,
  val stopMillis: Long,
)

/** A saved remote M3U playlist source. */
data class M3uPlaylistSource(
  val id: String,
  val name: String,
  val url: String,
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


/** User-created YouTube Pocket groups; videos and channels can belong to multiple groups. */
data class YouTubePocketGroup(
  val id: String,
  val name: String,
  val videos: List<YouTubeVideo> = emptyList(),
  val channelIds: List<String> = emptyList(),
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
  val jellyfinItemId: String? = null,
  val resumePositionMs: Long = 0,
  val epgChannelId: String? = null,
)

/**
 * Live state for Jellyfin Quick Connect polling.
 */
data class QuickConnectUiState(
  val isActive: Boolean = false,
  val code: String? = null,
  val statusMessage: String? = null,
)
