package expo.modules.nexusmedianative.data

import android.util.Xml
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import org.xmlpull.v1.XmlPullParser
import java.io.StringReader
import java.net.HttpURLConnection
import java.net.URL

/**
 * Parses YouTube subscription CSV files and fetches recent channel videos via Atom RSS feeds.
 */
class YouTubePocketRepository {
  private val channelUrlRegex = Regex("""youtube\.com/channel/(UC[a-zA-Z0-9_-]+)""", RegexOption.IGNORE_CASE)
  private val rawChannelIdRegex = Regex("""^(UC[a-zA-Z0-9_-]{10,})$""")

  fun parseSubscriptionsCsv(csvContent: String): List<YouTubeChannel> {
    if (csvContent.isBlank()) return emptyList()

    val lines = csvContent.lineSequence()
      .map { it.trim() }
      .filter { it.isNotEmpty() }
      .toList()
    if (lines.isEmpty()) return emptyList()

    val headerCols = splitCsvLine(lines.first()).map { it.lowercase() }
    val hasHeader = headerCols.any {
      it.contains("channel") || it.contains("canal") || it.contains("title") || it.contains("url")
    }

    val idCol = headerCols.indexOfFirst { it.contains("id") && !it.contains("video") }
    val urlCol = headerCols.indexOfFirst { it.contains("url") || it.contains("link") }
    val nameCol = headerCols.indexOfFirst { it.contains("title") || it.contains("name") || it.contains("nome") }

    val dataLines = if (hasHeader) lines.drop(1) else lines
    val seenIds = HashSet<String>()
    val result = ArrayList<YouTubeChannel>()

    for (line in dataLines) {
      val cols = splitCsvLine(line)
      if (cols.isEmpty()) continue

      val extractedId = extractChannelId(cols, idCol, urlCol) ?: continue
      if (!seenIds.add(extractedId)) continue

      val channelName = when {
        nameCol in cols.indices && cols[nameCol].isNotBlank() -> cols[nameCol]
        cols.size >= 3 && cols[2].isNotBlank() -> cols[2]
        cols.size >= 2 && !cols[1].contains("youtube.com", ignoreCase = true) -> cols[1]
        else -> extractedId
      }

      result.add(YouTubeChannel(channelId = extractedId, name = channelName))
    }

    return result
  }

  /**
   * Fetches one bounded batch of subscribed channels. The caller advances the channel
   * cursor as the user scrolls, so large subscription lists are processed progressively.
   */
  suspend fun fetchVideoBatch(
    channels: List<YouTubeChannel>,
    startIndex: Int,
    batchSize: Int = 8,
  ): List<YouTubeVideo> = withContext(Dispatchers.IO) {
    if (channels.isEmpty() || startIndex >= channels.size) return@withContext emptyList()
    val batch = channels.drop(startIndex.coerceAtLeast(0)).take(batchSize.coerceAtLeast(1))
    coroutineScope {
      batch.map { channel ->
        async {
          runCatching { fetchChannelRss(channel) }.getOrDefault(emptyList())
        }
      }
        .awaitAll()
        .flatten()
        .distinctBy { it.videoId }
        .sortedByDescending { it.publishedAt }
    }
  }

  /** Fetches the currently available RSS entries for one channel. */
  suspend fun fetchChannelVideos(channel: YouTubeChannel): List<YouTubeVideo> = withContext(Dispatchers.IO) {
    fetchChannelRss(channel)
  }

  private fun fetchChannelRss(channel: YouTubeChannel): List<YouTubeVideo> {
    val connection = (URL(channel.rssUrl).openConnection() as HttpURLConnection).apply {
      requestMethod = "GET"
      connectTimeout = 8_000
      readTimeout = 10_000
      setRequestProperty("User-Agent", "NexusMedia/1.0")
    }
    val xml = try {
      check(connection.responseCode in 200..299) { "HTTP ${connection.responseCode}" }
      connection.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
    } finally {
      connection.disconnect()
    }
    return parseAtomFeed(xml, channel.name)
  }

  private fun parseAtomFeed(xml: String, fallbackChannelName: String): List<YouTubeVideo> {
    val parser = Xml.newPullParser().apply {
      setFeature(XmlPullParser.FEATURE_PROCESS_NAMESPACES, false)
      setInput(StringReader(xml))
    }

    val videos = ArrayList<YouTubeVideo>()
    var inEntry = false
    var currentTag = ""
    var videoId = ""
    var title = ""
    var author = fallbackChannelName
    var published = ""
    var thumb: String? = null
    var link = ""

    var event = parser.eventType
    while (event != XmlPullParser.END_DOCUMENT) {
      when (event) {
        XmlPullParser.START_TAG -> {
          currentTag = parser.name.orEmpty()
          if (currentTag == "entry") {
            inEntry = true
            videoId = ""
            title = ""
            author = fallbackChannelName
            published = ""
            thumb = null
            link = ""
          } else if (inEntry) {
            when (currentTag) {
              "link" -> {
                val rel = parser.getAttributeValue(null, "rel")
                if (rel == null || rel == "alternate") {
                  link = parser.getAttributeValue(null, "href").orEmpty()
                }
              }
              "media:thumbnail" -> {
                thumb = parser.getAttributeValue(null, "url")
              }
            }
          }
        }

        XmlPullParser.TEXT -> {
          if (inEntry) {
            val text = parser.text.orEmpty().trim()
            if (text.isNotEmpty()) {
              when (currentTag) {
                "yt:videoId" -> videoId = text
                "title" -> title = text
                "published" -> published = text
                "name" -> author = text
              }
            }
          }
        }

        XmlPullParser.END_TAG -> {
          if (parser.name == "entry" && inEntry) {
            inEntry = false
            if (videoId.isNotBlank() && title.isNotBlank()) {
              videos.add(
                YouTubeVideo(
                  videoId = videoId,
                  title = title,
                  channelName = author.ifBlank { fallbackChannelName },
                  publishedAt = published,
                  thumbnailUrl = thumb ?: "https://i.ytimg.com/vi/$videoId/hqdefault.jpg",
                  watchUrl = link.ifBlank { "https://www.youtube.com/watch?v=$videoId" },
                )
              )
            }
          }
          currentTag = ""
        }
      }
      event = parser.next()
    }
    return videos
  }

  private fun extractChannelId(cols: List<String>, idCol: Int, urlCol: Int): String? {
    if (idCol in cols.indices) {
      rawChannelIdRegex.find(cols[idCol])?.let { return it.groupValues[1] }
    }
    if (urlCol in cols.indices) {
      channelUrlRegex.find(cols[urlCol])?.let { return it.groupValues[1] }
    }
    for (col in cols) {
      rawChannelIdRegex.find(col)?.let { return it.groupValues[1] }
      channelUrlRegex.find(col)?.let { return it.groupValues[1] }
    }
    return null
  }

  private fun splitCsvLine(line: String): List<String> {
    val fields = ArrayList<String>()
    val current = StringBuilder()
    var inQuotes = false
    var i = 0
    while (i < line.length) {
      val ch = line[i]
      when {
        ch == '"' -> {
          if (inQuotes && i + 1 < line.length && line[i + 1] == '"') {
            current.append('"')
            i++
          } else {
            inQuotes = !inQuotes
          }
        }
        ch == ',' && !inQuotes -> {
          fields.add(current.toString().trim())
          current.clear()
        }
        else -> current.append(ch)
      }
      i++
    }
    fields.add(current.toString().trim())
    return fields
  }
}
