package expo.modules.nexusmedianative.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.ArrowBack
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import expo.modules.nexusmedianative.NexusMediaUiState
import expo.modules.nexusmedianative.data.YouTubeChannel
import expo.modules.nexusmedianative.data.YouTubePocketGroup
import expo.modules.nexusmedianative.data.YouTubeVideo

private enum class YouTubePocketTab(val label: String) {
  FEED("Feed"), GROUPS("Grupos"), CHANNELS("Canais")
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun YouTubePocketScreen(
  state: NexusMediaUiState,
  onOpenVideo: (YouTubeVideo) -> Unit,
  onRefresh: () -> Unit,
  onLoadMore: () -> Unit,
  onOpenChannel: (YouTubeChannel) -> Unit,
  onRefreshChannel: (YouTubeChannel) -> Unit,
  onRefreshAllChannels: () -> Unit,
  onCloseChannel: () -> Unit,
  onConfigure: () -> Unit,
  onCreateGroup: (String) -> Unit,
  onRenameGroup: (String, String) -> Unit,
  onDeleteGroup: (String) -> Unit,
  onAddVideoToGroup: (String, YouTubeVideo) -> Unit,
  onAddChannelToGroup: (String, YouTubeChannel) -> Unit,
  onRemoveVideoFromGroup: (String, String) -> Unit,
  onRemoveChannelFromGroup: (String, String) -> Unit,
  onRefreshGroup: (String) -> Unit,
) {
  var selectedTab by rememberSaveable { mutableStateOf(YouTubePocketTab.FEED.name) }
  var addVideo by remember { mutableStateOf<YouTubeVideo?>(null) }
  var addChannel by remember { mutableStateOf<YouTubeChannel?>(null) }
  var editingGroup by remember { mutableStateOf<YouTubePocketGroup?>(null) }
  var creatingGroup by remember { mutableStateOf(false) }
  var selectedGroupId by rememberSaveable { mutableStateOf<String?>(null) }
  var channelSearch by rememberSaveable { mutableStateOf("") }
  var sortChannelsByName by rememberSaveable { mutableStateOf(true) }
  var groupSearch by rememberSaveable { mutableStateOf("") }
  val selectedGroup = state.youtubeGroups.firstOrNull { it.id == selectedGroupId }
  val selectedChannel = state.youtubeChannels.firstOrNull { it.channelId == state.youtubeSelectedChannelId }
  LaunchedEffect(selectedGroupId, state.youtubeGroupRefreshingIds) {
    val group = selectedGroup
    if (
      group != null &&
      group.channelIds.any { it !in state.youtubeChannelVideos } &&
      group.id !in state.youtubeGroupRefreshingIds
    ) {
      onRefreshGroup(group.id)
    }
  }
  val feedListState = rememberLazyListState()
  val shouldLoadMore by remember {
    derivedStateOf {
      val layoutInfo = feedListState.layoutInfo
      val lastVisibleIndex = layoutInfo.visibleItemsInfo.lastOrNull()?.index ?: -1
      layoutInfo.totalItemsCount > 0 && lastVisibleIndex >= layoutInfo.totalItemsCount - 4
    }
  }

  LaunchedEffect(shouldLoadMore, state.youtubeHasMore, state.youtubeLoading, state.youtubeLoadingMore) {
    if (shouldLoadMore && state.youtubeHasMore && !state.youtubeLoading && !state.youtubeLoadingMore) {
      onLoadMore()
    }
  }

  Column(modifier = Modifier.fillMaxSize()) {
    TabRow(selectedTabIndex = YouTubePocketTab.values().indexOfFirst { it.name == selectedTab }.coerceAtLeast(0)) {
      YouTubePocketTab.values().forEach { tab ->
        Tab(selected = selectedTab == tab.name, onClick = { selectedTab = tab.name; selectedGroupId = null }, text = { Text(tab.label) })
      }
    }

    when (YouTubePocketTab.values().first { it.name == selectedTab }) {
      YouTubePocketTab.FEED -> LazyColumn(
        state = feedListState,
        modifier = Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
      ) {
        item {
          Row(verticalAlignment = Alignment.CenterVertically) {
            Column(modifier = Modifier.weight(1f)) {
              Text("Vídeos recentes", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
              Text("Feed dos seus " + state.youtubeChannels.size + " canais inscritos", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            OutlinedButton(onClick = onRefresh, enabled = !state.youtubeLoading && state.youtubeChannels.isNotEmpty()) {
              if (state.youtubeLoading) CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
              else Icon(Icons.Default.Refresh, contentDescription = "Atualizar")
              Spacer(Modifier.width(6.dp)); Text("Atualizar")
            }
          }
        }
        if (state.youtubeChannels.isEmpty()) {
          item { EmptySourceCard("Importe o CSV de inscrições para carregar os vídeos dos seus canais.", "Configurar YouTube Pocket", onConfigure) }
        } else {
          state.youtubeError?.let { message -> item { ErrorBannerCard(message, onRetry = onRefresh) } }
          items(state.youtubeVideos, key = { it.videoId }) { video ->
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
              YouTubeVideoCard(video = video, onClick = { onOpenVideo(video) })
              OutlinedButton(onClick = { addVideo = video }, modifier = Modifier.fillMaxWidth(), enabled = state.youtubeGroups.isNotEmpty()) {
                Icon(Icons.Default.Add, contentDescription = null); Text("Adicionar aos grupos")
              }
            }
          }
          if (state.youtubeLoading && state.youtubeVideos.isEmpty()) {
            item {
              Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                Spacer(Modifier.width(10.dp))
                Text("Carregando vídeos...")
              }
            }
          }
          if (state.youtubeLoadingMore) {
            item {
              Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) {
                CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                Spacer(Modifier.width(10.dp))
                Text("Carregando mais vídeos...")
              }
            }
          } else if (state.youtubeHasMore) {
            item {
              Text(
                "Role para carregar mais vídeos",
                modifier = Modifier.fillMaxWidth().padding(16.dp),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
              )
            }
          } else if (state.youtubeVideos.isNotEmpty()) {
            item {
              Text(
                "Não há mais canais para consultar neste momento.",
                modifier = Modifier.fillMaxWidth().padding(16.dp),
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
              )
            }
          }
        }
      }

      YouTubePocketTab.GROUPS -> LazyColumn(
        modifier = Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        item {
          Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
              Text("Meus grupos", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
              Text("Organize vídeos e canais em mais de um grupo", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            Button(onClick = { creatingGroup = true }) { Icon(Icons.Default.Add, contentDescription = null); Text("Criar") }
          }
        }
        if (selectedGroup == null) {
          item {
            OutlinedTextField(
              value = groupSearch,
              onValueChange = { groupSearch = it },
              modifier = Modifier.fillMaxWidth(),
              singleLine = true,
              label = { Text("Pesquisar grupos") },
              leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) },
            )
          }
          val visibleGroups = state.youtubeGroups.filter { it.name.contains(groupSearch, ignoreCase = true) }
          if (state.youtubeGroups.isEmpty()) item { EmptySourceCard("Você ainda não criou grupos.", "Criar primeiro grupo", { creatingGroup = true }) }
          else if (visibleGroups.isEmpty()) item { Text("Nenhum grupo encontrado.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
          items(visibleGroups, key = { it.id }) { group ->
            val channelVideos = group.channelIds.flatMap { state.youtubeChannelVideos[it].orEmpty() }
            val totalVideos = (group.videos + channelVideos).distinctBy { it.videoId }.size
            Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f))) {
              Row(Modifier.fillMaxWidth().padding(12.dp), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                  Text(group.name, fontWeight = FontWeight.SemiBold)
                  Text("$totalVideos vídeos • ${group.channelIds.size} canais", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                  TextButton(onClick = { selectedGroupId = group.id }) { Text("Abrir grupo") }
                }
                IconButton(onClick = { editingGroup = group }) { Icon(Icons.Default.Edit, contentDescription = "Renomear grupo") }
                IconButton(onClick = { onDeleteGroup(group.id) }) { Icon(Icons.Default.Delete, contentDescription = "Excluir grupo") }
              }
            }
          }
        } else {
          val groupChannels = state.youtubeChannels.filter { it.channelId in selectedGroup.channelIds }
          val channelVideos = selectedGroup.channelIds.flatMap { state.youtubeChannelVideos[it].orEmpty() }
          val groupVideos = (selectedGroup.videos + channelVideos)
            .distinctBy { it.videoId }
            .sortedByDescending { it.publishedAt }
          item {
            Row(verticalAlignment = Alignment.CenterVertically) {
              TextButton(onClick = { selectedGroupId = null }) { Text("← Todos os grupos") }
              Text(selectedGroup.name, fontWeight = FontWeight.Bold)
              Spacer(Modifier.weight(1f))
              IconButton(
                onClick = { onRefreshGroup(selectedGroup.id) },
                enabled = selectedGroup.id !in state.youtubeGroupRefreshingIds && !state.youtubeChannelsRefreshing && state.youtubeChannelLoadingId == null,
              ) {
                if (selectedGroup.id in state.youtubeGroupRefreshingIds) CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp)
                else Icon(Icons.Default.Refresh, contentDescription = "Atualizar grupo")
              }
              IconButton(onClick = { editingGroup = selectedGroup }) { Icon(Icons.Default.Edit, contentDescription = "Renomear grupo") }
              IconButton(onClick = { onDeleteGroup(selectedGroup.id); selectedGroupId = null }) { Icon(Icons.Default.Delete, contentDescription = "Excluir grupo") }
            }
          }
          state.youtubeGroupErrors[selectedGroup.id]?.let { error -> item { ErrorBannerCard(error, onRetry = { onRefreshGroup(selectedGroup.id) }) } }
          item {
            Text(
              "${groupVideos.size} vídeos • ${groupChannels.size} canais associados",
              style = MaterialTheme.typography.bodySmall,
              color = MaterialTheme.colorScheme.onSurfaceVariant,
            )
          }
          item { Text("Vídeos", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
          if (groupVideos.isEmpty()) item { Text("Nenhum vídeo neste grupo. Atualize os canais associados ou adicione vídeos manualmente.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
          items(groupVideos, key = { it.videoId }) { video ->
            Row(verticalAlignment = Alignment.CenterVertically) {
              Column(Modifier.weight(1f)) { YouTubeVideoCard(video = video, onClick = { onOpenVideo(video) }) }
              if (selectedGroup.videos.any { it.videoId == video.videoId } && channelVideos.none { it.videoId == video.videoId }) {
                IconButton(onClick = { onRemoveVideoFromGroup(selectedGroup.id, video.videoId) }) { Icon(Icons.Default.Delete, contentDescription = "Remover vídeo do grupo") }
              }
            }
          }
          item { Text("Canais", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold) }
          if (groupChannels.isEmpty()) item { Text("Nenhum canal neste grupo.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
          items(groupChannels, key = { it.channelId }) { channel ->
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
              Text(channel.name, modifier = Modifier.weight(1f), fontWeight = FontWeight.Medium)
              IconButton(onClick = { onRemoveChannelFromGroup(selectedGroup.id, channel.channelId) }) { Icon(Icons.Default.Delete, contentDescription = "Remover canal do grupo") }
            }
          }
        }
      }

      YouTubePocketTab.CHANNELS -> {
        if (selectedChannel != null) {
          val channelVideos = state.youtubeChannelVideos[selectedChannel.channelId].orEmpty()
          LazyColumn(modifier = Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            item {
              Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                  Text(selectedChannel.name, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                  Text(selectedChannel.channelId, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                IconButton(onClick = { onRefreshChannel(selectedChannel) }, enabled = state.youtubeChannelLoadingId == null && !state.youtubeChannelsRefreshing) {
                  if (state.youtubeChannelLoadingId == selectedChannel.channelId) CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp) else Icon(Icons.Default.Refresh, contentDescription = "Atualizar canal")
                }
              }
              TextButton(onClick = onCloseChannel) { Icon(Icons.Default.ArrowBack, contentDescription = null); Text("Voltar aos canais") }
              Text(channelVideos.size.toString() + " vídeos encontrados na fonte disponível", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
            state.youtubeChannelErrors[selectedChannel.channelId]?.let { error -> item { ErrorBannerCard(error, onRetry = { onRefreshChannel(selectedChannel) }) } }
            if (state.youtubeChannelLoadingId == selectedChannel.channelId && channelVideos.isEmpty()) {
              item { Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.Center, verticalAlignment = Alignment.CenterVertically) { CircularProgressIndicator(modifier = Modifier.size(20.dp)); Spacer(Modifier.width(10.dp)); Text("Carregando vídeos do canal...") } }
            }
            if (channelVideos.isEmpty() && state.youtubeChannelLoadingId != selectedChannel.channelId && state.youtubeChannelErrors[selectedChannel.channelId] == null) {
              item { Text("Nenhum vídeo retornado pelo feed RSS deste canal.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
            }
            items(channelVideos, key = { it.videoId }) { video -> YouTubeVideoCard(video = video, onClick = { onOpenVideo(video) }) }
            state.youtubeChannelUpdatedAt[selectedChannel.channelId]?.let { timestamp ->
              item { Text("Última atualização: " + java.text.SimpleDateFormat("dd/MM/yyyy HH:mm", java.util.Locale.getDefault()).format(java.util.Date(timestamp)), style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant) }
            }
          }
        } else {
          val visibleChannels = state.youtubeChannels.filter { it.name.contains(channelSearch, ignoreCase = true) || it.channelId.contains(channelSearch, ignoreCase = true) }
            .let { list -> if (sortChannelsByName) list.sortedBy { it.name.lowercase() } else list }
          LazyColumn(modifier = Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            item {
              Text("Canais inscritos", style = MaterialTheme.typography.headlineSmall, fontWeight = FontWeight.Bold)
              Text(state.youtubeChannels.size.toString() + " canais importados do YouTube", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
              OutlinedTextField(value = channelSearch, onValueChange = { channelSearch = it }, modifier = Modifier.fillMaxWidth(), singleLine = true, label = { Text("Pesquisar canais") }, leadingIcon = { Icon(Icons.Default.Search, contentDescription = null) })
              Row(verticalAlignment = Alignment.CenterVertically) {
                TextButton(onClick = { sortChannelsByName = !sortChannelsByName }) { Text(if (sortChannelsByName) "Ordem: nome A–Z" else "Ordem: importação") }
                Spacer(Modifier.weight(1f))
                OutlinedButton(onClick = onRefreshAllChannels, enabled = state.youtubeChannels.isNotEmpty() && !state.youtubeChannelsRefreshing && state.youtubeChannelLoadingId == null) {
                  if (state.youtubeChannelsRefreshing) CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp) else Icon(Icons.Default.Refresh, contentDescription = null)
                  Spacer(Modifier.width(6.dp)); Text("Atualizar todos")
                }
              }
            }
            if (state.youtubeChannels.isEmpty()) item { EmptySourceCard("Importe suas inscrições para listar os canais aqui.", "Configurar YouTube Pocket", onConfigure) }
            else if (visibleChannels.isEmpty()) item { Text("Nenhum canal encontrado.", color = MaterialTheme.colorScheme.onSurfaceVariant) }
            items(visibleChannels, key = { it.channelId }) { channel ->
              val count = state.youtubeChannelVideos[channel.channelId]?.size ?: state.youtubeVideos.count { it.channelName.equals(channel.name, ignoreCase = true) }
              Card(colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f))) {
                Column(Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                  Text(channel.name, fontWeight = FontWeight.SemiBold)
                  Text(channel.channelId, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                  Text("$count vídeos encontrados/carregados", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                  state.youtubeChannelErrors[channel.channelId]?.let { Text("Falha: $it", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.labelSmall) }
                  Row(verticalAlignment = Alignment.CenterVertically) {
                    TextButton(onClick = { onOpenChannel(channel) }) { Text("Abrir canal") }
                    IconButton(onClick = { onRefreshChannel(channel) }, enabled = state.youtubeChannelLoadingId == null && !state.youtubeChannelsRefreshing) {
                      if (state.youtubeChannelLoadingId == channel.channelId) CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp) else Icon(Icons.Default.Refresh, contentDescription = "Atualizar canal")
                    }
                    Spacer(Modifier.weight(1f))
                    OutlinedButton(onClick = { addChannel = channel }, enabled = state.youtubeGroups.isNotEmpty()) { Icon(Icons.Default.Add, contentDescription = null); Text("Grupos") }
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  if (creatingGroup) GroupNameDialog("Criar grupo", "", "Criar", onDismiss = { creatingGroup = false }) { name ->
    onCreateGroup(name); creatingGroup = false
  }
  editingGroup?.let { group ->
    GroupNameDialog("Renomear grupo", group.name, "Salvar", onDismiss = { editingGroup = null }) { name ->
      onRenameGroup(group.id, name); editingGroup = null
    }
  }
  addVideo?.let { video ->
    GroupPickerDialog("Adicionar vídeo a grupos", state.youtubeGroups,
      state.youtubeGroups.filter { group -> group.videos.any { it.videoId == video.videoId } }.map { it.id }.toSet(),
      onDismiss = { addVideo = null }, onToggle = { group, checked -> if (checked) onAddVideoToGroup(group.id, video) else onRemoveVideoFromGroup(group.id, video.videoId) })
  }
  addChannel?.let { channel ->
    GroupPickerDialog("Adicionar canal a grupos", state.youtubeGroups,
      state.youtubeGroups.filter { channel.channelId in it.channelIds }.map { it.id }.toSet(),
      onDismiss = { addChannel = null }, onToggle = { group, checked -> if (checked) onAddChannelToGroup(group.id, channel) else onRemoveChannelFromGroup(group.id, channel.channelId) })
  }
}

@Composable
private fun GroupNameDialog(title: String, initialValue: String, confirmLabel: String, onDismiss: () -> Unit, onConfirm: (String) -> Unit) {
  var name by remember(initialValue) { mutableStateOf(initialValue) }
  AlertDialog(
    onDismissRequest = onDismiss,
    title = { Text(title) },
    text = { OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("Nome do grupo") }, singleLine = true) },
    confirmButton = { TextButton(onClick = { onConfirm(name) }, enabled = name.isNotBlank()) { Text(confirmLabel) } },
    dismissButton = { TextButton(onClick = onDismiss) { Text("Cancelar") } },
  )
}

@Composable
private fun GroupPickerDialog(title: String, groups: List<YouTubePocketGroup>, selectedIds: Set<String>, onDismiss: () -> Unit, onToggle: (YouTubePocketGroup, Boolean) -> Unit) {
  AlertDialog(
    onDismissRequest = onDismiss,
    title = { Text(title) },
    text = {
      Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        groups.forEach { group ->
          Row(verticalAlignment = Alignment.CenterVertically) {
            Checkbox(checked = group.id in selectedIds, onCheckedChange = { checked -> onToggle(group, checked) })
            Text(group.name)
          }
        }
      }
    },
    confirmButton = { TextButton(onClick = onDismiss) { Text("Concluir") } },
  )
}
