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
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import expo.modules.nexusmedianative.NexusMediaUiState
import expo.modules.nexusmedianative.data.YouTubeVideo

@Composable
fun YouTubePocketScreen(
  state: NexusMediaUiState,
  onOpenVideo: (YouTubeVideo) -> Unit,
  onRefresh: () -> Unit,
  onConfigure: () -> Unit,
) {
  LazyColumn(
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    item {
      Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Column(modifier = Modifier.weight(1f)) {
          Text("Assistir", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
          Text(
            "Vídeos recentes de ${state.youtubeChannels.size} canais inscritos",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
        OutlinedButton(
          onClick = onRefresh,
          enabled = !state.youtubeLoading && state.youtubeChannels.isNotEmpty(),
        ) {
          if (state.youtubeLoading) {
            CircularProgressIndicator(modifier = Modifier.padding(end = 8.dp).size(18.dp), strokeWidth = 2.dp)
          } else {
            Icon(Icons.Default.Refresh, contentDescription = "Atualizar vídeos")
          }
          Text("Atualizar")
        }
      }
    }

    if (state.youtubeChannels.isEmpty()) {
      item {
        EmptySourceCard(
          message = "Importe o CSV de inscrições para carregar os vídeos dos seus canais.",
          actionLabel = "Configurar YouTube PocketTube",
          onAction = onConfigure,
        )
      }
    } else {
      state.youtubeError?.let { message -> item { ErrorBannerCard(message, onRetry = onRefresh) } }
      if (state.youtubeLoading && state.youtubeVideos.isEmpty()) {
        item {
          Row(
            modifier = Modifier.fillMaxWidth().padding(vertical = 24.dp),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically,
          ) {
            CircularProgressIndicator()
          }
        }
      }
      if (!state.youtubeLoading && state.youtubeVideos.isEmpty() && state.youtubeError == null) {
        item {
          EmptySourceCard(
            message = "Nenhum vídeo recente foi encontrado nos feeds RSS.",
            actionLabel = "Atualizar RSS",
            onAction = onRefresh,
          )
        }
      }
      items(state.youtubeVideos, key = { it.videoId }) { video ->
        YouTubeVideoCard(video = video, onClick = { onOpenVideo(video) })
      }
    }
  }
}
