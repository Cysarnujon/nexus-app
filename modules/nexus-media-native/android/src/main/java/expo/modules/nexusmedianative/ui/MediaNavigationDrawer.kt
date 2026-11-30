package expo.modules.nexusmedianative.ui

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationDrawerItem
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import expo.modules.nexusmedianative.data.MainDestination
import expo.modules.nexusmedianative.data.MediaHubSection

@Composable
fun MediaNavigationDrawerContent(
  section: MediaHubSection,
  destination: MainDestination,
  onSelectSection: (MediaHubSection) -> Unit,
  onOpenSettings: () -> Unit,
  onOpenYouTubeSettings: () -> Unit,
) {
  var youtubeExpanded by rememberSaveable(section) {
    mutableStateOf(section == MediaHubSection.YOUTUBE)
  }

  Column(
    modifier = Modifier
      .fillMaxHeight()
      .verticalScroll(rememberScrollState())
      .padding(vertical = 20.dp),
    verticalArrangement = Arrangement.spacedBy(4.dp),
  ) {
    Text(
      text = "NEXUS MEDIA",
      style = MaterialTheme.typography.titleSmall,
      fontWeight = FontWeight.Bold,
      color = MaterialTheme.colorScheme.primary,
      modifier = Modifier.padding(start = 28.dp, end = 20.dp, bottom = 12.dp),
    )

    listOf(
      MediaHubSection.HOME,
      MediaHubSection.MOVIES,
      MediaHubSection.SERIES,
      MediaHubSection.ANIME,
      MediaHubSection.TELENOVELAS,
      MediaHubSection.MY_LIST,
      MediaHubSection.HISTORY,
    ).forEach { item ->
      NavigationDrawerItem(
        label = { Text(item.label) },
        selected = when (item) {
          MediaHubSection.HOME -> destination == MainDestination.HOME
          else -> destination == MainDestination.JELLYFIN && section == item
        },
        onClick = { onSelectSection(item) },
        modifier = Modifier.padding(horizontal = 12.dp),
      )
    }

    NavigationDrawerItem(
      label = {
        Row(
          modifier = Modifier.fillMaxWidth(),
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Text("YouTube PocketTube", modifier = Modifier.weight(1f))
          Text(if (youtubeExpanded) "⌄" else "›", color = MaterialTheme.colorScheme.primary)
        }
      },
      selected = false,
      onClick = { youtubeExpanded = !youtubeExpanded },
      modifier = Modifier.padding(horizontal = 12.dp),
    )
    AnimatedVisibility(visible = youtubeExpanded) {
      Column {
        NavigationDrawerItem(
          label = { Text("Assistir") },
          selected = destination == MainDestination.YOUTUBE,
          onClick = { onSelectSection(MediaHubSection.YOUTUBE) },
          modifier = Modifier.padding(start = 28.dp, end = 12.dp),
        )
        NavigationDrawerItem(
          label = { Text("Configurar") },
          selected = destination == MainDestination.SETTINGS,
          onClick = onOpenYouTubeSettings,
          modifier = Modifier.padding(start = 28.dp, end = 12.dp),
        )
      }
    }

    Spacer(Modifier.height(8.dp))
    NavigationDrawerItem(
      label = { Text("Configurações") },
      selected = destination == MainDestination.SETTINGS,
      onClick = onOpenSettings,
      modifier = Modifier.padding(horizontal = 12.dp),
    )
  }
}
