package expo.modules.nexusmedianative.data

import android.util.Xml
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.xmlpull.v1.XmlPullParser
import java.io.StringReader
import java.net.HttpURLConnection
import java.net.URL
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

/** Downloads and parses standard XMLTV programme entries. */
class XmlTvParser {
  suspend fun fetchFromUrl(xmlUrl: String): Result<String> = withContext(Dispatchers.IO) {
    runCatching {
      val cleanUrl = xmlUrl.trim()
      require(cleanUrl.startsWith("http://", true) || cleanUrl.startsWith("https://", true)) {
        "Informe uma URL XMLTV http:// ou https:// válida."
      }
      val connection = (URL(cleanUrl).openConnection() as HttpURLConnection).apply {
        requestMethod = "GET"
        connectTimeout = 15_000
        readTimeout = 30_000
        setRequestProperty("User-Agent", "NexusMedia/1.0")
      }
      try {
        val status = connection.responseCode
        if (status !in 200..299) error("Servidor XMLTV retornou HTTP $status")
        connection.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
      } finally {
        connection.disconnect()
      }
    }
  }

  fun parse(xml: String): List<EpgProgram> = runCatching {
    if (xml.isBlank()) return@runCatching emptyList()
    val parser = Xml.newPullParser()
    parser.setInput(StringReader(xml))
    val programs = mutableListOf<EpgProgram>()
    var event = parser.eventType
    while (event != XmlPullParser.END_DOCUMENT) {
      if (event == XmlPullParser.START_TAG && parser.name == "programme") {
        val channelId = parser.getAttributeValue(null, "channel").orEmpty().trim()
        val start = parseXmlTvDate(parser.getAttributeValue(null, "start"))
        val stop = parseXmlTvDate(parser.getAttributeValue(null, "stop"))
        var title = ""
        var description: String? = null
        var inner = parser.next()
        while (!(inner == XmlPullParser.END_TAG && parser.name == "programme") && inner != XmlPullParser.END_DOCUMENT) {
          if (inner == XmlPullParser.START_TAG && (parser.name == "title" || parser.name == "desc")) {
            val tag = parser.name
            val value = parser.nextText().trim()
            if (tag == "title" && title.isBlank()) title = value
            if (tag == "desc" && description.isNullOrBlank()) description = value
          }
          inner = parser.next()
        }
        if (channelId.isNotBlank() && title.isNotBlank() && start != null && stop != null && stop > start) {
          programs += EpgProgram(channelId, title, description, start, stop)
        }
      }
      event = parser.next()
    }
    programs.sortedBy { it.startMillis }
  }.getOrDefault(emptyList())

  private fun parseXmlTvDate(value: String?): Long? {
    if (value.isNullOrBlank()) return null
    val patterns = listOf("yyyyMMddHHmmss Z", "yyyyMMddHHmmss")
    for (pattern in patterns) {
      runCatching {
        val format = SimpleDateFormat(pattern, Locale.US).apply {
          isLenient = false
          timeZone = TimeZone.getDefault()
        }
        return format.parse(value.trim())?.time
      }
    }
    return null
  }
}
