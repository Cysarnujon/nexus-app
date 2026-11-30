package expo.modules.nexusmedianative.ui

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.LockOpen
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

/** Shared lock toggle used by the Nexus playback surfaces. */
@Composable
internal fun PlayerLockButton(
  locked: Boolean,
  onToggle: () -> Unit,
) {
  IconButton(onClick = onToggle) {
    Icon(
      imageVector = if (locked) Icons.Default.LockOpen else Icons.Default.Lock,
      contentDescription = if (locked) "Desbloquear controles" else "Bloquear controles",
      tint = Color.White,
    )
  }
}
