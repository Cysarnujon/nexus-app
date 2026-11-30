package expo.modules.nexusmedianative.data

import org.junit.Assert.assertEquals
import org.junit.Test

class JellyfinMediaClassifierTest {
  @Test
  fun categoriesUseMediaTypeAndMetadata() {
    val movie = item("Interestelar", JellyfinMediaType.MOVIE)
    val series = item("The Bear", JellyfinMediaType.SERIES, genres = listOf("Drama"))
    val anime = item("Violet Evergarden", JellyfinMediaType.SERIES, genres = listOf("Animação japonesa"))
    val telenovela = item("Avenida Brasil", JellyfinMediaType.SERIES, tags = listOf("Telenovela"))
    val episode = item("Naruto 01", JellyfinMediaType.EPISODE, genres = listOf("Anime"))
    val library = listOf(movie, series, anime, telenovela, episode)

    assertEquals(listOf(movie), JellyfinMediaClassifier.filter(library, MediaHubSection.MOVIES))
    assertEquals(listOf(series), JellyfinMediaClassifier.filter(library, MediaHubSection.SERIES))
    assertEquals(listOf(anime), JellyfinMediaClassifier.filter(library, MediaHubSection.ANIME))
    assertEquals(listOf(telenovela), JellyfinMediaClassifier.filter(library, MediaHubSection.TELENOVELAS))
  }

  @Test
  fun titleFallbackIgnoresCaseAndDiacritics() {
    val anime = item("Demon Slayer", JellyfinMediaType.SERIES)
    val novela = item("Novela: Capítulo Final", JellyfinMediaType.SERIES)
    val unrelatedAnimation = item("Animação Infantil", JellyfinMediaType.SERIES, genres = listOf("Animação"))
    val unrelatedChapter = item("Capítulo Final", JellyfinMediaType.SERIES)
    val unrelatedAnimeMention = item("The Anime Club", JellyfinMediaType.SERIES, tags = listOf("Not Anime"))

    assertEquals(true, JellyfinMediaClassifier.isAnime(anime))
    assertEquals(true, JellyfinMediaClassifier.isTelenovela(novela))
    assertEquals(false, JellyfinMediaClassifier.isAnime(unrelatedAnimation))
    assertEquals(false, JellyfinMediaClassifier.isTelenovela(unrelatedChapter))
    assertEquals(false, JellyfinMediaClassifier.isAnime(unrelatedAnimeMention))
  }

  private fun item(
    title: String,
    mediaType: JellyfinMediaType,
    genres: List<String> = emptyList(),
    tags: List<String> = emptyList(),
  ) = JellyfinMediaItem(
    id = title,
    title = title,
    subtitle = "",
    imageUrl = null,
    streamUrl = null,
    kindLabel = mediaType.name,
    mediaType = mediaType,
    genres = genres,
    tags = tags,
  )
}
