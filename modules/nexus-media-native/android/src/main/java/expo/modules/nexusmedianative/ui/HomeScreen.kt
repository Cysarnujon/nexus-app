package expo.modules.nexusmedianative.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.LiveTv
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.StarBorder
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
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
import expo.modules.nexusmedianative.data.M3uChannel
import expo.modules.nexusmedianative.data.MediaHubSection
import expo.modules.nexusmedianative.data.YouTubeVideo

/**
 * Unified Home screen displaying horizontal media carousels for Jellyfin, Live TV, and YouTube.
 */
@Composable
fun HomeScreen(
  state: NexusMediaUiState,
  onPlayJellyfinItem: (JellyfinMediaItem) -> Unit,
  onOpenJellyfinDetails: (JellyfinMediaItem) -> Unit,
  onPlayChannel: (M3uChannel) -> Unit,
  onToggleChannelFavorite: (M3uChannel) -> Unit,
  onOpenYouTubeVideo: (YouTubeVideo) -> Unit,
  onRefreshAll: () -> Unit,
  onOpenSettings: () -> Unit,
  onOpenYouTubeSettings: () -> Unit,
  onSelectMediaSection: (MediaHubSection) -> Unit,
  onSearchMedia: (String) -> Unit,
) {
  var searchInput by rememberSaveable { mutableStateOf("") }
  val favoriteChannels = state.m3uChannels.filter { it.isFavorite }
  val liveTvDisplay = if (favoriteChannels.isNotEmpty()) favoriteChannels else state.m3uChannels.take(25)
  val isRefreshingSources = state.jellyfinLoading || state.jellyfinCatalogLoading || state.m3uLoading || state.youtubeLoading

  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(vertical = 16.dp),
    verticalArrangement = Arrangement.spacedBy(22.dp),
  ) {
    state.latestJellyfin.firstOrNull()?.let { featured ->
      item {
        Card(
          modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp).clickable { onOpenJellyfinDetails(featured) },
          shape = RoundedCornerShape(18.dp),
        ) {
          Box(modifier = Modifier.fillMaxWidth().height(210.dp)) {
            AsyncImage(
              model = featured.backdropImageUrl ?: featured.imageUrl,
              contentDescription = featured.title,
              contentScale = ContentScale.Crop,
              modifier = Modifier.fillMaxSize(),
            )
            Box(
              modifier = Modifier.fillMaxSize().background(
                Brush.verticalGradient(listOf(Color.Transparent, Color.Black.copy(alpha = 0.84f)))
              ),
            )
            Column(
              modifier = Modifier.align(Alignment.BottomStart).padding(18.dp),
              verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
              Text("ADICIONADO RECENTEMENTE", style = MaterialTheme.typography.labelSmall, color = Color.White)
              Text(featured.title, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold, color = Color.White, maxLines = 2, overflow = TextOverflow.Ellipsis)
              Text("Ver detalhes", style = MaterialTheme.typography.labelLarge, color = Color.White)
            }
          }
        }
      }
    }

    item {
      Card(
        modifier = Modifier
          .fillMaxWidth()
          .padding(horizontal = 16.dp),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer),
      ) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
          Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Column(modifier = Modifier.weight(1f)) {
              Text("O que você quer assistir?", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
              Text(
                "Jellyfin, TV ao Vivo e YouTube em um só lugar",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
              )
            }
            OutlinedButton(onClick = onRefreshAll) {
              if (isRefreshingSources) {
                CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
              } else {
                Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
              }
              Spacer(Modifier.width(6.dp))
              Text("Atualizar")
            }
          }
          Text(
            "Escolha uma categoria ou continue de onde parou.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
          Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(
              value = searchInput,
              onValueChange = { searchInput = it },
              modifier = Modifier.weight(1f),
              singleLine = true,
              label = { Text("Pesquisar filmes e séries") },
            )
            IconButton(onClick = { onSearchMedia(searchInput) }, enabled = searchInput.isNotBlank()) {
              Icon(Icons.Default.Search, contentDescription = "Pesquisar na biblioteca Jellyfin")
            }
          }
        }
      }
    }

    item {
      LazyRow(
        contentPadding = PaddingValues(horizontal = 16.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
      ) {
        items(listOf(
          MediaHubSection.MOVIES,
          MediaHubSection.SERIES,
          MediaHubSection.ANIME,
          MediaHubSection.TELENOVELAS,
        )) { section ->
          OutlinedButton(onClick = { onSelectMediaSection(section) }) {
            Text(section.label)
          }
        }
      }
    }

    item {
      SectionHeader(
        title = "Continuar Assistindo",
        subtitle = "Jellyfin",
        isLoading = state.jellyfinLoading,
      )
      when {
        !state.jellyfinConfig.isConnected -> EmptySourceCard(
          message = "Conecte seu servidor Jellyfin para exibir itens em andamento e lançamentos.",
          actionLabel = "Configurar Jellyfin",
          onAction = onOpenSettings,
        )
        state.jellyfinError != null && state.continueWatching.isEmpty() ->
          ErrorBannerCard(state.jellyfinError, onRetry = onRefreshAll)
        state.continueWatching.isEmpty() -> EmptySourceCard(
          message = "Nenhum item em andamento no momento.",
          actionLabel = "Atualizar",
          onAction = onRefreshAll,
        )
        else -> {
          if (state.jellyfinError != null) ErrorBannerCard(state.jellyfinError, onRetry = onRefreshAll)
          JellyfinCarousel(state.continueWatching, onPlayJellyfinItem)
        }
      }
    }

    if (state.jellyfinConfig.isConnected && state.latestJellyfin.isNotEmpty()) {
      item {
        SectionHeader(
          title = "Adicionados Recentemente",
          subtitle = "Catálogo Jellyfin",
          isLoading = false,
        )
        JellyfinCarousel(state.latestJellyfin, onOpenJellyfinDetails)
      }
    }

    item {
      val liveSubtitle = if (favoriteChannels.isNotEmpty()) {
        "${favoriteChannels.size} favoritos"
      } else if (state.m3uChannels.isNotEmpty()) {
        "${state.m3uChannels.size} canais"
      } else {
        "M3U / IPTV"
      }
      SectionHeader(
        title = "TV ao Vivo",
        subtitle = liveSubtitle,
        isLoading = state.m3uLoading,
      )
      when {
        state.m3uError != null -> ErrorBannerCard(state.m3uError, onRetry = onRefreshAll)
        liveTvDisplay.isEmpty() -> EmptySourceCard(
          message = "Importe uma lista M3U por URL ou arquivo local para assistir canais ao vivo.",
          actionLabel = "Configurar TV ao Vivo",
          onAction = onOpenSettings,
        )
        else -> LazyRow(
          contentPadding = PaddingValues(horizontal = 16.dp),
          horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
          items(liveTvDisplay, key = { it.id }) { channel ->
            LiveChannelCard(
              channel = channel,
              onClick = { onPlayChannel(channel) },
              onToggleFavorite = { onToggleChannelFavorite(channel) },
            )
          }
        }
      }
    }

    item {
      SectionHeader(
        title = "Novos Vídeos",
        subtitle = if (state.youtubeChannels.isNotEmpty()) {
          "${state.youtubeChannels.size} canais via RSS"
        } else {
          "YouTube Pocket"
        },
        isLoading = state.youtubeLoading,
      )
      when {
        state.youtubeChannels.isEmpty() -> EmptySourceCard(
          message = "Importe o CSV de inscrições do YouTube para buscar os vídeos recentes via RSS.",
          actionLabel = "Importar CSV",
          onAction = onOpenYouTubeSettings,
        )
        state.youtubeError != null -> ErrorBannerCard(state.youtubeError, onRetry = onRefreshAll)
        state.youtubeVideos.isEmpty() -> EmptySourceCard(
          message = "Nenhum vídeo encontrado nos feeds RSS no momento.",
          actionLabel = "Atualizar RSS",
          onAction = onRefreshAll,
        )
        else -> LazyRow(
          contentPadding = PaddingValues(horizontal = 16.dp),
          horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
          items(state.youtubeVideos, key = { it.videoId }) { video ->
            YouTubeVideoCard(
              video = video,
              onClick = { onOpenYouTubeVideo(video) },
            )
          }
        }
      }
    }
  }
}

@Composable
private fun SectionHeader(
  title: String,
  subtitle: String,
  isLoading: Boolean,
) {
  Row(
    modifier = Modifier
      .fillMaxWidth()
      .padding(horizontal = 16.dp, vertical = 6.dp),
    verticalAlignment = Alignment.CenterVertically,
    horizontalArrangement = Arrangement.SpaceBetween,
  ) {
    Column {
      Text(
        text = title,
        style = MaterialTheme.typography.titleMedium,
        fontWeight = FontWeight.Bold,
      )
      Text(
        text = subtitle,
        style = MaterialTheme.typography.labelSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }
    if (isLoading) {
      CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
    }
  }
}

@Composable
private fun JellyfinCarousel(
  items: List<JellyfinMediaItem>,
  onPlay: (JellyfinMediaItem) -> Unit,
) {
  LazyRow(
    contentPadding = PaddingValues(horizontal = 16.dp),
    horizontalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    items(items, key = { it.id }) { item ->
      Card(
        modifier = Modifier
          .width(132.dp)
          .clickable { onPlay(item) },
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f)),
      ) {
        Column {
          Box(
            modifier = Modifier
              .fillMaxWidth()
              .height(186.dp)
              .background(MaterialTheme.colorScheme.surfaceVariant),
            contentAlignment = Alignment.Center,
          ) {
            if (!item.imageUrl.isNullOrBlank()) {
              AsyncImage(
                model = item.imageUrl,
                contentDescription = item.title,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize(),
              )
            } else {
              Icon(
                imageVector = Icons.Default.Movie,
                contentDescription = null,
                modifier = Modifier.size(36.dp),
                tint = MaterialTheme.colorScheme.onSurfaceVariant,
              )
            }
          }
          Column(modifier = Modifier.padding(10.dp)) {
            Text(
              text = item.title,
              style = MaterialTheme.typography.bodyMedium,
              fontWeight = FontWeight.SemiBold,
              maxLines = 2,
              overflow = TextOverflow.Ellipsis,
            )
            Spacer(Modifier.height(2.dp))
            Text(
              text = item.subtitle,
              style = MaterialTheme.typography.labelSmall,
              color = MaterialTheme.colorScheme.onSurfaceVariant,
              maxLines = 1,
              overflow = TextOverflow.Ellipsis,
            )
          }
        }
      }
    }
  }
}

@Composable
private fun LiveChannelCard(
  channel: M3uChannel,
  onClick: () -> Unit,
  onToggleFavorite: () -> Unit,
) {
  Card(
    modifier = Modifier
      .width(164.dp)
      .clickable(onClick = onClick),
    shape = RoundedCornerShape(14.dp),
    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f)),
  ) {
    Column(modifier = Modifier.padding(10.dp)) {
      Box(
        modifier = Modifier
          .fillMaxWidth()
          .height(92.dp)
          .clip(RoundedCornerShape(10.dp))
          .background(MaterialTheme.colorScheme.surface),
        contentAlignment = Alignment.Center,
      ) {
        if (!channel.logoUrl.isNullOrBlank()) {
          AsyncImage(
            model = channel.logoUrl,
            contentDescription = channel.name,
            contentScale = ContentScale.Fit,
            modifier = Modifier
              .fillMaxSize()
              .padding(8.dp),
          )
        } else {
          Icon(
            imageVector = Icons.Default.LiveTv,
            contentDescription = null,
            modifier = Modifier.size(34.dp),
            tint = MaterialTheme.colorScheme.primary,
          )
        }
        IconButton(
          onClick = onToggleFavorite,
          modifier = Modifier
            .align(Alignment.TopEnd)
            .size(32.dp),
        ) {
          Icon(
            imageVector = if (channel.isFavorite) Icons.Default.Star else Icons.Default.StarBorder,
            contentDescription = "Favoritar canal",
            tint = if (channel.isFavorite) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
            modifier = Modifier.size(18.dp),
          )
        }
      }
      Spacer(Modifier.height(8.dp))
      Text(
        text = channel.name,
        style = MaterialTheme.typography.bodyMedium,
        fontWeight = FontWeight.SemiBold,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
      )
      Text(
        text = channel.group,
        style = MaterialTheme.typography.labelSmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
      )
    }
  }
}

@Composable
fun YouTubeVideoCard(
  video: YouTubeVideo,
  onClick: () -> Unit,
) {
  Card(
    modifier = Modifier
      .width(220.dp)
      .clickable(onClick = onClick),
    shape = RoundedCornerShape(14.dp),
    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f)),
  ) {
    Column {
      Box(
        modifier = Modifier
          .fillMaxWidth()
          .height(124.dp)
          .background(MaterialTheme.colorScheme.surfaceVariant),
        contentAlignment = Alignment.Center,
      ) {
        if (!video.thumbnailUrl.isNullOrBlank()) {
          AsyncImage(
            model = video.thumbnailUrl,
            contentDescription = video.title,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize(),
          )
        }
        Surface(
          shape = RoundedCornerShape(50),
          color = MaterialTheme.colorScheme.surface.copy(alpha = 0.82f),
        ) {
          Icon(
            imageVector = Icons.Default.PlayArrow,
            contentDescription = "Assistir vídeo",
            modifier = Modifier.padding(6.dp),
          )
        }
      }
      Column(modifier = Modifier.padding(10.dp)) {
        Text(
          text = video.title,
          style = MaterialTheme.typography.bodyMedium,
          fontWeight = FontWeight.SemiBold,
          maxLines = 2,
          overflow = TextOverflow.Ellipsis,
        )
        Spacer(Modifier.height(3.dp))
        Text(
          text = video.channelName,
          style = MaterialTheme.typography.labelSmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
          maxLines = 1,
          overflow = TextOverflow.Ellipsis,
        )
      }
    }
  }
}

@Composable
fun EmptySourceCard(
  message: String,
  actionLabel: String,
  onAction: () -> Unit,
) {
  Card(
    modifier = Modifier
      .fillMaxWidth()
      .padding(horizontal = 16.dp),
    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f)),
  ) {
    Column(
      modifier = Modifier.padding(14.dp),
      verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
      Text(
        text = message,
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
      Button(onClick = onAction) {
        Icon(Icons.Default.Settings, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(Modifier.width(6.dp))
        Text(actionLabel)
      }
    }
  }
}

@Composable
fun ErrorBannerCard(message: String, onRetry: (() -> Unit)? = null) {
  Surface(
    modifier = Modifier
      .fillMaxWidth()
      .padding(horizontal = 16.dp),
    color = MaterialTheme.colorScheme.errorContainer,
    shape = RoundedCornerShape(12.dp),
  ) {
    Row(
      modifier = Modifier.fillMaxWidth().padding(12.dp),
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.spacedBy(8.dp),
    ) {
      Text(
        text = message,
        color = MaterialTheme.colorScheme.onErrorContainer,
        style = MaterialTheme.typography.bodySmall,
        modifier = Modifier.weight(1f),
      )
      if (onRetry != null) {
        androidx.compose.material3.TextButton(onClick = onRetry) {
          Text("Tentar novamente")
        }
      }
    }
  }
}
