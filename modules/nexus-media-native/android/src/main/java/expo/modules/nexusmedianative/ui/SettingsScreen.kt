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
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.FileOpen
import androidx.compose.material.icons.filled.LiveTv
import androidx.compose.material.icons.filled.QrCode2
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.VideoLibrary
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import expo.modules.nexusmedianative.NexusMediaUiState

/**
 * Settings screen to configure Jellyfin (credentials or Quick Connect), M3U Live TV, and YouTube CSV.
 */
@Composable
fun SettingsScreen(
  state: NexusMediaUiState,
  onLoginJellyfin: (serverUrl: String, username: String, password: String) -> Unit,
  onStartQuickConnect: (serverUrl: String) -> Unit,
  onCancelQuickConnect: () -> Unit,
  onDisconnectJellyfin: () -> Unit,
  onRefreshJellyfin: () -> Unit,
  onLoadM3uUrl: (String, String) -> Unit,
  onActivateM3uSource: (String) -> Unit,
  onRemoveM3uSource: (String) -> Unit,
  onSaveEpgUrl: (String) -> Unit,
  onRefreshEpg: () -> Unit,
  onPickM3uFile: () -> Unit,
  onPickYouTubeCsv: () -> Unit,
  onRefreshYouTube: () -> Unit,
  focusYouTubeSettings: Boolean,
  onYouTubeSettingsFocusConsumed: () -> Unit,
) {
  var serverUrl by remember(state.jellyfinConfig.serverUrl) {
    mutableStateOf(state.jellyfinConfig.serverUrl)
  }
  var username by remember(state.jellyfinConfig.username) {
    mutableStateOf(state.jellyfinConfig.username)
  }
  var password by remember { mutableStateOf("") }
  var m3uUrlInput by remember(state.m3uUrl) { mutableStateOf(state.m3uUrl) }
  var m3uNameInput by remember { mutableStateOf("Minha lista") }
  var epgUrlInput by remember(state.epgUrl) { mutableStateOf(state.epgUrl) }
  val listState = rememberLazyListState()

  LaunchedEffect(focusYouTubeSettings) {
    if (focusYouTubeSettings) {
      listState.animateScrollToItem(index = 4)
      onYouTubeSettingsFocusConsumed()
    }
  }

  LazyColumn(
    state = listState,
    modifier = Modifier.fillMaxSize(),
    contentPadding = PaddingValues(16.dp),
    verticalArrangement = Arrangement.spacedBy(16.dp),
  ) {
    item {
      Text(
        text = "Fontes de Mídia",
        style = MaterialTheme.typography.headlineSmall,
        fontWeight = FontWeight.Bold,
      )
      Text(
        text = "Gerencie suas conexões do Jellyfin, TV ao Vivo (M3U) e YouTube Pocket.",
        style = MaterialTheme.typography.bodySmall,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
      )
    }

    item {
      SettingsSectionCard(
        title = "Servidor Jellyfin",
        subtitle = "Filmes, Séries, Animes e Continuar Assistindo",
        icon = Icons.Default.CloudDone,
      ) {
        if (state.jellyfinConfig.isConnected) {
          Surface(
            color = MaterialTheme.colorScheme.primaryContainer,
            shape = RoundedCornerShape(10.dp),
            modifier = Modifier.fillMaxWidth(),
          ) {
            Column(modifier = Modifier.padding(12.dp)) {
              Text(
                text = "Conectado como ${state.jellyfinConfig.username}",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold,
                color = MaterialTheme.colorScheme.onPrimaryContainer,
              )
              Text(
                text = state.jellyfinConfig.serverUrl,
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onPrimaryContainer,
              )
            }
          }
          Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
          ) {
            OutlinedButton(
              onClick = onRefreshJellyfin,
              modifier = Modifier.weight(1f),
            ) {
              Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
              Spacer(Modifier.width(6.dp))
              Text("Sincronizar")
            }
            TextButton(onClick = onDisconnectJellyfin) {
              Text("Desconectar")
            }
          }
        }

        OutlinedTextField(
          value = serverUrl,
          onValueChange = { serverUrl = it },
          label = { Text("URL do servidor Jellyfin") },
          placeholder = { Text("http://192.168.0.10:8096") },
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
          value = username,
          onValueChange = { username = it },
          label = { Text("Usuário") },
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
          value = password,
          onValueChange = { password = it },
          label = { Text("Senha") },
          singleLine = true,
          visualTransformation = PasswordVisualTransformation(),
          modifier = Modifier.fillMaxWidth(),
        )

        if (state.jellyfinError != null) {
          Text(
            text = state.jellyfinError,
            color = MaterialTheme.colorScheme.error,
            style = MaterialTheme.typography.bodySmall,
          )
        }

        if (state.quickConnect.isActive) {
          Surface(
            color = MaterialTheme.colorScheme.secondaryContainer,
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth(),
          ) {
            Column(
              modifier = Modifier.padding(12.dp),
              verticalArrangement = Arrangement.spacedBy(6.dp),
            ) {
              state.quickConnect.code?.let { code ->
                Text(
                  text = "Código Quick Connect: $code",
                  style = MaterialTheme.typography.titleMedium,
                  fontWeight = FontWeight.ExtraBold,
                )
              }
              Text(
                text = state.quickConnect.statusMessage.orEmpty(),
                style = MaterialTheme.typography.bodySmall,
              )
              TextButton(onClick = onCancelQuickConnect) {
                Text("Cancelar Quick Connect")
              }
            }
          }
        }

        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          Button(
            onClick = { onLoginJellyfin(serverUrl, username, password) },
            enabled = !state.jellyfinLoading,
            modifier = Modifier.weight(1f),
          ) {
            if (state.jellyfinLoading) {
              CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            } else {
              Text("Entrar")
            }
          }
          OutlinedButton(
            onClick = { onStartQuickConnect(serverUrl) },
            enabled = !state.quickConnect.isActive,
            modifier = Modifier.weight(1f),
          ) {
            Icon(Icons.Default.QrCode2, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text("Quick Connect")
          }
        }
      }
    }

    item {
      SettingsSectionCard(
        title = "TV ao Vivo (M3U)",
        subtitle = "${state.m3uChannels.size} canais • ${state.m3uChannels.count { it.isFavorite }} favoritos",
        icon = Icons.Default.LiveTv,
      ) {
        OutlinedTextField(
          value = m3uNameInput,
          onValueChange = { m3uNameInput = it },
          label = { Text("Nome da lista") },
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )
        OutlinedTextField(
          value = m3uUrlInput,
          onValueChange = { m3uUrlInput = it },
          label = { Text("URL da lista M3U / M3U8") },
          placeholder = { Text("https://exemplo.com/lista.m3u") },
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )
        if (state.m3uError != null) {
          Text(
            text = state.m3uError,
            color = MaterialTheme.colorScheme.error,
            style = MaterialTheme.typography.bodySmall,
          )
        }
        if (state.m3uSources.isNotEmpty()) {
          Text("Listas salvas", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.SemiBold)
          state.m3uSources.forEach { source ->
            Row(
              modifier = Modifier.fillMaxWidth(),
              verticalAlignment = Alignment.CenterVertically,
              horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
              Column(modifier = Modifier.weight(1f)) {
                Text(source.name, style = MaterialTheme.typography.bodyMedium, fontWeight = if (source.id == state.activeM3uSourceId) FontWeight.Bold else FontWeight.Normal)
                Text(source.url, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant, maxLines = 1)
                if (source.id == state.activeM3uSourceId) Text("Lista ativa", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
              }
              TextButton(onClick = { onActivateM3uSource(source.id) }, enabled = !state.m3uLoading && source.id != state.activeM3uSourceId) { Text("Ativar") }
              TextButton(onClick = { onRemoveM3uSource(source.id) }, enabled = !state.m3uLoading) { Text("Remover", color = MaterialTheme.colorScheme.error) }
            }
          }
        }
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          Button(
            onClick = { onLoadM3uUrl(m3uUrlInput, m3uNameInput) },
            enabled = !state.m3uLoading,
            modifier = Modifier.weight(1f),
          ) {
            if (state.m3uLoading) {
              CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            } else {
              Text("Carregar URL")
            }
          }
          OutlinedButton(
            onClick = onPickM3uFile,
            enabled = !state.m3uLoading,
            modifier = Modifier.weight(1f),
          ) {
            Icon(Icons.Default.FileOpen, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text("Arquivo M3U")
          }
        }
      }
    }

    item {
      SettingsSectionCard(
        title = "Programação EPG (XMLTV)",
        subtitle = "Programação atual e próxima na TV ao Vivo",
        icon = Icons.Default.LiveTv,
      ) {
        OutlinedTextField(
          value = epgUrlInput,
          onValueChange = { epgUrlInput = it },
          label = { Text("URL do arquivo XMLTV") },
          placeholder = { Text("https://exemplo.com/epg.xml") },
          singleLine = true,
          modifier = Modifier.fillMaxWidth(),
        )
        Text(
          "A lista M3U precisa ter tvg-id em cada canal para associar a programação.",
          style = MaterialTheme.typography.bodySmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (state.epgError != null) {
          Text(state.epgError, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        }
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          Button(onClick = { onSaveEpgUrl(epgUrlInput) }, modifier = Modifier.weight(1f)) {
            Text("Salvar EPG")
          }
          OutlinedButton(onClick = onRefreshEpg, enabled = !state.epgLoading && state.epgUrl.isNotBlank()) {
            if (state.epgLoading) CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            else Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text("Atualizar")
          }
        }
        if (state.epgPrograms.isNotEmpty()) {
          Text("${state.epgPrograms.size} programas carregados", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
        }
      }
    }

    item {
      SettingsSectionCard(
        title = "Configurar YouTube PocketTube",
        subtitle = "${state.youtubeChannels.size} canais • ${state.youtubeVideos.size} vídeos recentes",
        icon = Icons.Default.VideoLibrary,
      ) {
        Text(
          "Importe suas inscrições ou atualize os feeds. Para assistir, abra Menu > YouTube PocketTube > Assistir.",
          style = MaterialTheme.typography.bodySmall,
          color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        if (state.youtubeError != null) {
          Text(
            text = state.youtubeError,
            color = MaterialTheme.colorScheme.error,
            style = MaterialTheme.typography.bodySmall,
          )
        }
        Row(
          modifier = Modifier.fillMaxWidth(),
          horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          Button(
            onClick = onPickYouTubeCsv,
            enabled = !state.youtubeLoading,
            modifier = Modifier.weight(1f),
          ) {
            Icon(Icons.Default.FileOpen, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(6.dp))
            Text("Importar CSV")
          }
          OutlinedButton(
            onClick = onRefreshYouTube,
            enabled = !state.youtubeLoading && state.youtubeChannels.isNotEmpty(),
            modifier = Modifier.weight(1f),
          ) {
            if (state.youtubeLoading) {
              CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
            } else {
              Icon(Icons.Default.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
              Spacer(Modifier.width(6.dp))
              Text("Atualizar RSS")
            }
          }
        }
      }
    }
  }
}

@Composable
private fun SettingsSectionCard(
  title: String,
  subtitle: String,
  icon: androidx.compose.ui.graphics.vector.ImageVector,
  content: @Composable () -> Unit,
) {
  Card(
    shape = RoundedCornerShape(16.dp),
    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f)),
    modifier = Modifier.fillMaxWidth(),
  ) {
    Column(
      modifier = Modifier.padding(16.dp),
      verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
      Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
      ) {
        Icon(
          imageVector = icon,
          contentDescription = null,
          tint = MaterialTheme.colorScheme.primary,
        )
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
      }
      content()
    }
  }
}
