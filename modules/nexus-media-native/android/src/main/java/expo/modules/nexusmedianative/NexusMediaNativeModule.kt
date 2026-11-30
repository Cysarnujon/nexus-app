package expo.modules.nexusmedianative

import android.content.Intent
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Expo module bridging the React Native Nexus Media tab to the native Jetpack Compose Activity.
 */
class NexusMediaNativeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("NexusMediaNative")

    Function("openMediaHub") {
      val currentActivity = appContext.currentActivity
      if (currentActivity != null) {
        currentActivity.startActivity(Intent(currentActivity, NexusMediaActivity::class.java))
      } else {
        val context = appContext.reactContext ?: return@Function false
        val intent = Intent(context, NexusMediaActivity::class.java).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(intent)
      }
      true
    }
  }
}
