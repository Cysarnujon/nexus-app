package expo.modules.nexusmedianative.data

import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.net.HttpURLConnection
import java.net.URL

/**
 * Fetches and parses M3U / M3U8 playlists into structured Live TV channels.
 */
class M3uParser {
  private val logoRegex = Regex("""tvg-logo="([^"]*)"""", RegexOption.IGNORE_CASE)
  private val tvgIdRegex = Regex("""tvg-id="([^"]*)"""", RegexOption.IGNORE_CASE)
  private val groupRegex = Regex("""group-title="([^"]*)"""", RegexOption.IGNORE_CASE)

  suspend fun fetchFromUrl(playlistUrl: String): Result<String> = withContext(Dispatchers.IO) {
    runCatching {
      val cleanUrl = playlistUrl.trim()
      require(cleanUrl.startsWith("http://", ignoreCase = true) || cleanUrl.startsWith("https://", ignoreCase = true)) {
        "Informe uma URL http:// ou https:// válida."
      }
      val connection = (URL(cleanUrl).openConnection() as HttpURLConnection).apply {
        requestMethod = "GET"
        connectTimeout = 12_000
        readTimeout = 15_000
        setRequestProperty("User-Agent", "NexusMedia/1.0")
      }
      try {
        val status = connection.responseCode
        if (status !in 200..299) {
          error("Servidor M3U retornou HTTP $status")
        }
        connection.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
      } finally {
        connection.disconnect()
      }
    }
  }

  fun parse(rawContent: String, favorites: Set<String>): List<M3uChannel> {
    if (rawContent.isBlank()) return emptyList()

    val lines = rawContent.lineSequence().map { it.trim() }.toList()
    val channels = ArrayList<M3uChannel>()
    val seenUrls = HashSet<String>()

    var pendingName = ""
    var pendingLogo: String? = null
    var pendingTvgId: String? = null
    var pendingGroup = "Geral"

    for (line in lines) {
      if (line.isEmpty() || line.startsWith("#EXTM3U", ignoreCase = true)) continue

      if (line.startsWith("#EXTINF", ignoreCase = true)) {
        pendingLogo = logoRegex.find(line)?.groupValues?.getOrNull(1)?.takeIf { it.isNotBlank() }
        pendingTvgId = tvgIdRegex.find(line)?.groupValues?.getOrNull(1)?.trim()?.takeIf { it.isNotBlank() }
        pendingGroup = groupRegex.find(line)?.groupValues?.getOrNull(1)?.takeIf { it.isNotBlank() } ?: "Geral"
        val commaIndex = line.lastIndexOf(',')
        pendingName = if (commaIndex >= 0 && commaIndex + 1 < line.length) {
          line.substring(commaIndex + 1).trim()
        } else {
          ""
        }
        continue
      }

      if (line.startsWith("#")) continue

      if (seenUrls.add(line)) {
        val id = line
        val fallbackName = "Canal ${channels.size + 1}"
        channels.add(
          M3uChannel(
            id = id,
            name = pendingName.ifBlank { fallbackName },
            group = pendingGroup,
            logoUrl = pendingLogo,
            streamUrl = line,
            isFavorite = favorites.contains(id),
            tvgId = pendingTvgId,
          )
        )
      }

      pendingName = ""
      pendingLogo = null
      pendingTvgId = null
      pendingGroup = "Geral"
    }

    return channels
  }
}
