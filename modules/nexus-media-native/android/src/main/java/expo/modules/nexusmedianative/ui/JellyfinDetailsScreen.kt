package expo.modules.nexusmedianative.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.weight
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import expo.modules.nexusmedianative.NexusMediaUiState
import expo.modules.nexusmedianative.data.JellyfinMediaItem
import java.util.Locale

@Composable
fun JellyfinDetailsScreen(
  state: NexusMediaUiState,
  onBack: () -> Unit,
  onPlay: (JellyfinMediaItem) -> Unit,
  onToggleFavorite: (JellyfinMediaItem) -> Unit,
  onSelectSeason: (JellyfinMediaItem) -> Unit,
) {
  val media = state.selectedJellyfinItem ?: return
  val isSeries = media.mediaType.name == "SERIES"
  val resumeAvailable = media.playbackPositionTicks > 0

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(bottom = 28.dp),
    verticalArrangement = Arrangement.spacedBy(14.dp),
  ) {
    item {
      Box {
        AsyncImage(
          model = media.backdropImageUrl ?: media.imageUrl,
          contentDescription = null,
          contentScale = ContentScale.Crop,
          modifier = Modifier.fillMaxWidth().height(230.dp),
        )
        IconButton(onClick = onBack, modifier = Modifier.align(Alignment.TopStart).padding(8.dp)) {
          Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Voltar", tint = MaterialTheme.colorScheme.onSurface)
        }
      }
    }
    item {
      Column(
        modifier = Modifier.padding(horizontal = 18.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        Text(media.title, style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold)
        Text(
          listOfNotNull(
            media.productionYear?.toString(),
            media.officialRating,
            media.runtimeTicks?.let(::formatRuntime),
            media.communityRating?.let { "★ \${String.format(Locale.getDefault(), "%.1f", it)}" },
          ).joinToString(" • ").ifBlank { media.kindLabel },
          style = MaterialTheme.typography.bodyMedium,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (media.genres.isNotEmpty()) {
          Text(media.genres.joinToString(" • "), style = MaterialTheme.typography.labelMedium)
        }
        media.overview?.takeIf(String::isNotBlank)?.let {
          Text(it, style = MaterialTheme.typography.bodyMedium, maxLines = 8, overflow = TextOverflow.Ellipsis)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
          Button(
            onClick = {
              val firstEpisode = state.jellyfinEpisodes.firstOrNull()
              onPlay(firstEpisode ?: media)
            },
            enabled = !state.jellyfinDetailsLoading && (!isSeries || state.jellyfinEpisodes.isNotEmpty()),
          ) {
            Icon(Icons.Default.PlayArrow, contentDescription = null)
            Text(if (isSeries) "Assistir episódio" else if (resumeAvailable) "Continuar" else "Assistir")
          }
          OutlinedButton(onClick = { onToggleFavorite(media) }, enabled = !state.favoriteUpdating) {
            if (state.favoriteUpdating) CircularProgressIndicator(modifier = Modifier.padding(end = 8.dp), strokeWidth = 2.dp)
            Icon(
              if (media.isFavorite) Icons.Default.Favorite else Icons.Default.FavoriteBorder,
              contentDescription = if (media.isFavorite) "Remover da Minha lista" else "Adicionar à Minha lista",
            )
            Text("Minha lista")
          }
        }
        if (state.jellyfinDetailsError != null) ErrorBannerCard(state.jellyfinDetailsError)
      }
    }

    if (isSeries) {
      item {
        Text("Temporadas", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 18.dp))
      }
      if (state.jellyfinSeasons.isEmpty() && state.jellyfinDetailsLoading) {
        item {
          Box(Modifier.fillMaxWidth().padding(20.dp), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
          }
        }
      }
      if (state.jellyfinSeasons.isNotEmpty()) {
        item {
          LazyRow(
            contentPadding = PaddingValues(horizontal = 18.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
          ) {
            items(state.jellyfinSeasons, key = { it.id }) { season ->
              FilterChip(
                selected = season.id == state.selectedSeasonId,
                onClick = { onSelectSeason(season) },
                label = { Text(season.title) },
              )
            }
          }
        }
      }
      item {
        Text("Episódios", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 18.dp))
      }
      if (state.jellyfinEpisodes.isEmpty() && !state.jellyfinDetailsLoading) {
        item {
          Text(
            "Nenhum episódio encontrado nesta temporada.",
            modifier = Modifier.padding(horizontal = 18.dp),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
      }
      items(state.jellyfinEpisodes, key = { it.id }) { episode ->
        Card(
          onClick = { onPlay(episode) },
          modifier = Modifier.fillMaxWidth().padding(horizontal = 18.dp),
          shape = RoundedCornerShape(12.dp),
          colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f)),
        ) {
          Row(
            modifier = Modifier.padding(10.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            AsyncImage(
              model = episode.imageUrl,
              contentDescription = episode.title,
              contentScale = ContentScale.Crop,
              modifier = Modifier.width(112.dp).height(70.dp).clip(RoundedCornerShape(8.dp)),
            )
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
              Text(
                "\${episode.indexNumber ?: "•"}. \${episode.title}",
                fontWeight = FontWeight.SemiBold,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis,
              )
              Text(
                episode.overview.orEmpty().ifBlank { episode.subtitle },
                style = MaterialTheme.typography.bodySmall,
                maxLines = 3,
                overflow = TextOverflow.Ellipsis,
              )
            }
            Icon(Icons.Default.PlayArrow, contentDescription = "Reproduzir episódio")
          }
        }
      }
    }
  }
}

private fun formatRuntime(ticks: Long): String {
  val totalMinutes = ticks / 10_000_000 / 60
  val hours = totalMinutes / 60
  val minutes = totalMinutes % 60
  return if (hours > 0) "\${hours}h \${minutes}min" else "\${minutes}min"
}
