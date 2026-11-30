package expo.modules.nexusmedianative.ui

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
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Movie
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import coil3.compose.AsyncImage
import kotlinx.coroutines.flow.collectLatest
import expo.modules.nexusmedianative.NexusMediaUiState
import expo.modules.nexusmedianative.data.JellyfinMediaItem
import expo.modules.nexusmedianative.data.MediaHubSection

@Composable
fun JellyfinCatalogScreen(
  section: MediaHubSection,
  state: NexusMediaUiState,
  onRefresh: () -> Unit,
  onSelectItem: (JellyfinMediaItem) -> Unit,
  onOpenSettings: () -> Unit,
  onSearchQueryChange: (String) -> Unit,
  onGenreSelect: (String?) -> Unit,
  onLoadMore: () -> Unit,
) {
  val listState = rememberLazyListState()
  LaunchedEffect(listState, state.jellyfinCatalogItems.size, state.catalogHasMore, state.jellyfinCatalogLoading) {
    if (state.jellyfinCatalogItems.isNotEmpty()) {
      snapshotFlow {
        val layout = listState.layoutInfo
        layout.visibleItemsInfo.lastOrNull()?.index to layout.totalItemsCount
      }.collectLatest { (lastVisible, total) ->
        if (lastVisible != null && lastVisible >= total - 4 && state.catalogHasMore && !state.jellyfinCatalogLoading) {
          onLoadMore()
        }
      }
    }
  }
  LazyColumn(
    state = listState,
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(12.dp),
  ) {
    item {
      OutlinedTextField(
        value = state.catalogSearchQuery,
        onValueChange = onSearchQueryChange,
        modifier = Modifier.fillMaxWidth(),
        singleLine = true,
        label = { Text("Pesquisar no Jellyfin") },
      )
    }

    if (state.catalogAvailableGenres.isNotEmpty()) {
      item {
        androidx.compose.foundation.lazy.LazyRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
          item {
            FilterChip(
              selected = state.catalogGenreFilter == null,
              onClick = { onGenreSelect(null) },
              label = { Text("Todos os gêneros") },
            )
          }
          items(state.catalogAvailableGenres) { genre ->
            FilterChip(
              selected = state.catalogGenreFilter == genre,
              onClick = { onGenreSelect(genre) },
              label = { Text(genre) },
            )
          }
        }
      }
    }

    item {
      Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Column(modifier = Modifier.weight(1f)) {
          Text(section.label, style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
          Text(
            "Catálogo da sua biblioteca Jellyfin",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
        OutlinedButton(onClick = onRefresh, enabled = !state.jellyfinCatalogLoading) {
          if (state.jellyfinCatalogLoading) {
            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
          } else {
            Icon(Icons.Default.Refresh, contentDescription = "Atualizar categoria", modifier = Modifier.size(18.dp))
          }
        }
      }
    }

    if (!state.jellyfinConfig.isConnected) {
      item {
        EmptySourceCard(
          message = "Conecte seu servidor Jellyfin para navegar por ${section.label.lowercase()}.",
          actionLabel = "Configurar Jellyfin",
          onAction = onOpenSettings,
        )
      }
    } else {
      if (state.jellyfinCatalogLoading && state.jellyfinCatalogItems.isEmpty()) {
        item {
          Box(Modifier.fillMaxWidth().padding(vertical = 24.dp), contentAlignment = Alignment.Center) {
            CircularProgressIndicator()
          }
        }
      }
      state.jellyfinCatalogError?.let { message ->
        item { ErrorBannerCard(message, onRetry = onRefresh) }
      }
      if (!state.jellyfinCatalogLoading && state.jellyfinCatalogItems.isEmpty() && state.jellyfinCatalogError == null) {
        item {
          EmptySourceCard(
            message = if (state.catalogHasMore) "Ainda procurando itens nesta categoria." else "Nenhum item encontrado em ${section.label.lowercase()}.",
            actionLabel = if (state.catalogHasMore) "Buscar mais" else "Atualizar",
            onAction = if (state.catalogHasMore) onLoadMore else onRefresh,
          )
        }
      }
      items(state.jellyfinCatalogItems, key = { it.id }) { item ->
        CatalogItemCard(item = item, onClick = { onSelectItem(item) })
      }
      if (state.jellyfinCatalogLoading && state.jellyfinCatalogItems.isNotEmpty()) {
        item { Box(Modifier.fillMaxWidth().padding(20.dp), contentAlignment = Alignment.Center) { CircularProgressIndicator() } }
      }
    }
  }
}

@Composable
private fun CatalogItemCard(item: JellyfinMediaItem, onClick: () -> Unit) {
  Card(
    onClick = onClick,
    shape = RoundedCornerShape(14.dp),
    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f)),
  ) {
    Row(
      modifier = Modifier.fillMaxWidth().padding(10.dp),
      horizontalArrangement = Arrangement.spacedBy(12.dp),
      verticalAlignment = Alignment.CenterVertically,
    ) {
      Box(
        modifier = Modifier
          .width(82.dp)
          .height(116.dp)
          .clip(RoundedCornerShape(10.dp)),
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
          Icon(Icons.Default.Movie, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant)
        }
      }
      Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(item.title, style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold, maxLines = 2, overflow = TextOverflow.Ellipsis)
        Text(item.subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        if (item.genres.isNotEmpty()) {
          Text(item.genres.take(3).joinToString(" • "), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Row(verticalAlignment = Alignment.CenterVertically) {
          Icon(Icons.Default.Movie, contentDescription = null, modifier = Modifier.size(16.dp), tint = MaterialTheme.colorScheme.primary)
          Spacer(Modifier.width(4.dp))
          Text("Abrir", style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.primary)
        }
      }
    }
  }
}
