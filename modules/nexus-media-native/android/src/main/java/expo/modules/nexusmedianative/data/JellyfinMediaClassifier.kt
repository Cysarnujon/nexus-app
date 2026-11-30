package expo.modules.nexusmedianative.data

import java.text.Normalizer
import java.util.Locale

/** Local category mapping for a Jellyfin library. Original item metadata is kept on each item. */
object JellyfinMediaClassifier {
  fun filter(items: List<JellyfinMediaItem>, section: MediaHubSection): List<JellyfinMediaItem> =
    when (section) {
      MediaHubSection.MOVIES -> items.filter { it.mediaType == JellyfinMediaType.MOVIE }
      MediaHubSection.ANIME -> items.filter(::isAnime)
      MediaHubSection.TELENOVELAS -> items.filter(::isTelenovela)
      MediaHubSection.SERIES -> items.filter {
        it.mediaType == JellyfinMediaType.SERIES && !isAnime(it) && !isTelenovela(it)
      }
      MediaHubSection.MY_LIST,
      MediaHubSection.HISTORY,
      MediaHubSection.SEARCH -> items
      else -> emptyList()
    }

  fun isAnime(item: JellyfinMediaItem): Boolean {
    if (item.mediaType != JellyfinMediaType.SERIES) return false
    val title = normalize(item.title)
    val metadata = item.genres + item.tags
    return metadata.any { value -> normalize(value) in animeMetadataLabels } ||
      animeTitlePatterns.any { it.containsMatchIn(title) }
  }

  fun isTelenovela(item: JellyfinMediaItem): Boolean {
    if (item.mediaType != JellyfinMediaType.SERIES) return false
    val title = normalize(item.title)
    val metadata = item.genres + item.tags
    return metadata.any { value -> normalize(value) in telenovelaMetadataLabels } ||
      explicitTelenovelaTitleRegex.containsMatchIn(title)
  }

  private fun normalize(value: String): String = Normalizer
    .normalize(value.lowercase(Locale.ROOT), Normalizer.Form.NFD)
    .replace(diacritics, "")

  private val diacritics = Regex("\\p{Mn}+")
  private val animeMetadataLabels = setOf(
    "anime",
    "japanese anime",
    "japanese animation",
    "animacao japonesa",
    "animation japonaise",
  )
  private val telenovelaMetadataLabels = setOf("telenovela", "novela", "soap opera")
  private val explicitTelenovelaTitleRegex = Regex("(?:^|[\\[({:—–-]\\s*)(?:telenovela|novela)\\b")
  private val animeTitlePatterns = listOf(
    "naruto", "one piece", "dragon ball", "jujutsu kaisen", "demon slayer",
    "attack on titan", "shingeki no kyojin", "my hero academia", "boku no hero academia",
    "death note", "fullmetal alchemist", "hunter x hunter", "bleach", "spy x family",
    "chainsaw man", "sailor moon", "pokemon", "haikyuu", "solo leveling", "frieren",
    "sword art online", "tokyo ghoul", "neon genesis evangelion", "cowboy bebop",
  ).map { title ->
    Regex("(?<![\\p{L}\\p{N}])${Regex.escape(title)}(?![\\p{L}\\p{N}])")
  }
}
