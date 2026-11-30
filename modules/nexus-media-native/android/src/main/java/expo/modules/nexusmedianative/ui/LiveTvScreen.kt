package expo.modules.nexusmedianative.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.LiveTv
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Star
import androidx.compose.material.icons.filled.StarBorder
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import androidx.compose.ui.layout.ContentScale
import expo.modules.nexusmedianative.NexusMediaUiState
import expo.modules.nexusmedianative.data.M3uChannel

@Composable
fun LiveTvScreen(
  state: NexusMediaUiState,
  onPlayChannel: (M3uChannel) -> Unit,
  onToggleFavorite: (M3uChannel) -> Unit,
  onRefresh: () -> Unit,
  onOpenSettings: () -> Unit,
) {
  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(10.dp),
  ) {
    item {
      Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Column(modifier = Modifier.weight(1f)) {
          Text("TV ao Vivo", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
          Text(
            text = "${state.m3uChannels.size} canais disponíveis",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
        OutlinedButton(onClick = onRefresh, enabled = !state.m3uLoading) {
          if (state.m3uLoading) {
            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
          } else {
            Icon(Icons.Default.Refresh, contentDescription = "Atualizar canais")
          }
          Text("Atualizar")
        }
      }
    }

    if (state.m3uError != null) {
      item { ErrorBannerCard(state.m3uError, onRetry = onRefresh) }
    }

    if (state.m3uChannels.isEmpty() && !state.m3uLoading) {
      item {
        EmptySourceCard(
          message = "Nenhum canal carregado. Importe uma lista M3U para começar a assistir.",
          actionLabel = "Configurar TV ao Vivo",
          onAction = onOpenSettings,
        )
      }
    }

    items(state.m3uChannels, key = { it.id }) { channel ->
      Card(
        onClick = { onPlayChannel(channel) },
        shape = RoundedCornerShape(14.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f)),
      ) {
        Row(
          modifier = Modifier.fillMaxWidth().padding(10.dp),
          verticalAlignment = Alignment.CenterVertically,
          horizontalArrangement = Arrangement.spacedBy(12.dp),
        ) {
          Card(
            modifier = Modifier.size(width = 104.dp, height = 68.dp),
            shape = RoundedCornerShape(10.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
          ) {
            if (!channel.logoUrl.isNullOrBlank()) {
              AsyncImage(
                model = channel.logoUrl,
                contentDescription = channel.name,
                contentScale = ContentScale.Fit,
                modifier = Modifier.fillMaxSize().padding(6.dp),
              )
            } else {
              androidx.compose.foundation.layout.Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.Center,
              ) {
                Icon(Icons.Default.LiveTv, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
              }
            }
          }
          Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(channel.name, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(channel.group.ifBlank { "Sem categoria" }, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Text("Toque para assistir", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
          }
          IconButton(onClick = { onToggleFavorite(channel) }) {
            Icon(
              imageVector = if (channel.isFavorite) Icons.Default.Star else Icons.Default.StarBorder,
              contentDescription = if (channel.isFavorite) "Remover dos favoritos" else "Adicionar aos favoritos",
              tint = if (channel.isFavorite) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurfaceVariant,
            )
          }
        }
      }
    }
  }
}
