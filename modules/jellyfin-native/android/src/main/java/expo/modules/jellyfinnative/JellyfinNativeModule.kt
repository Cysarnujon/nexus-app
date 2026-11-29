package expo.modules.jellyfinnative

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

class JellyfinNativeModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("JellyfinNative")

    AsyncFunction("authenticate") { serverUrl: String, username: String, password: String, deviceId: String ->
      val endpoint = serverUrl.trimEnd('/') + "/Users/AuthenticateByName"
      val connection = (URL(endpoint).openConnection() as HttpURLConnection).apply {
        requestMethod = "POST"
        connectTimeout = 8000
        readTimeout = 8000
        doOutput = true
        setRequestProperty("Content-Type", "application/json")
        setRequestProperty(
          "Authorization",
          """MediaBrowser Client="TvCanaisApp", Device="Android", DeviceId="$deviceId", Version="1.0""""
        )
      }

      try {
        val body = JSONObject()
          .put("Username", username.trim())
          .put("Pw", password)
          .toString()

        connection.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
        val status = connection.responseCode
        val stream = if (status in 200..299) connection.inputStream else connection.errorStream
        val responseBody = stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() } ?: ""

        mapOf("status" to status, "body" to responseBody)
      } finally {
        connection.disconnect()
      }
    }
  }
}
