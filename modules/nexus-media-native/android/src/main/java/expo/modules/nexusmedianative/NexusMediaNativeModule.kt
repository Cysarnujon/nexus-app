package expo.modules.nexusmedianative

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.nexusmedianative.data.MediaStorage
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.security.KeyStore
import java.security.SecureRandom
import java.util.zip.Deflater
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream
import java.util.UUID
import javax.crypto.Cipher
import javax.crypto.CipherInputStream
import javax.crypto.CipherOutputStream
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

private const val BACKUP_KEY_ALIAS = "nexus_backup_device_key_v1"
private val BACKUP_MAGIC = "NEXUSBK1".toByteArray(Charsets.US_ASCII)
private const val BACKUP_ITERATIONS = 310_000
private const val MAX_BACKUP_ENTRIES = 20_000
private const val MAX_BACKUP_BYTES = 8L * 1024L * 1024L * 1024L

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

    AsyncFunction("exportMediaPreferences") {
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("Contexto Android indisponível.")
      MediaStorage(context).exportAllPreferences()
    }

    AsyncFunction("importMediaPreferences") { rawJson: String ->
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("Contexto Android indisponível.")
      MediaStorage(context).importAllPreferences(rawJson)
      true
    }

    AsyncFunction("createEncryptedBackup") { payloadJson: String, password: String ->
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("Contexto Android indisponível.")
      createBackupArchive(context, payloadJson, password, deviceProtected = false)
    }

    AsyncFunction("createAutomaticBackup") { payloadJson: String ->
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("Contexto Android indisponível.")
      createBackupArchive(context, payloadJson, password = null, deviceProtected = true)
    }

    AsyncFunction("restoreEncryptedBackup") { backupUri: String, password: String ->
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("Contexto Android indisponível.")
      restoreBackupArchive(context, backupUri, password, allowDeviceKey = false)
    }

    AsyncFunction("restoreAutomaticBackup") { backupUri: String ->
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("Contexto Android indisponível.")
      restoreBackupArchive(context, backupUri, password = null, allowDeviceKey = true)
    }

    AsyncFunction("applyRestoredBackup") { extractedPath: String ->
      val context = appContext.reactContext?.applicationContext
        ?: throw IllegalStateException("Contexto Android indisponível.")
      applyRestoredFiles(context, extractedPath)
      true
    }
  }
}

private fun createBackupArchive(
  context: Context,
  payloadJson: String,
  password: String?,
  deviceProtected: Boolean,
): String {
  if (!deviceProtected && (password == null || password.length < 8)) {
    throw IllegalArgumentException("A senha do backup deve ter pelo menos 8 caracteres.")
  }
  val payload = org.json.JSONObject(payloadJson)
  if (payload.optString("format") != "nexus-backup") {
    throw IllegalArgumentException("Manifesto do backup inválido.")
  }

  val backupDirectory = File(context.filesDir, "NexusBackups")
  if (!backupDirectory.exists() && !backupDirectory.mkdirs()) {
    throw IllegalStateException("Não foi possível criar a pasta de backups.")
  }
  val stamp = System.currentTimeMillis()
  val zipFile = File(context.cacheDir, "nexus-backup-" + stamp + ".zip")
  val prefix = if (deviceProtected) "auto-" else "backup-"
  val encryptedFile = File(backupDirectory, prefix + stamp + ".nxb")

  try {
    ZipOutputStream(BufferedOutputStream(FileOutputStream(zipFile))).use { zip ->
      zip.setLevel(Deflater.BEST_SPEED)
      zip.putNextEntry(ZipEntry("nexus_payload.json"))
      zip.write(payloadJson.toByteArray(Charsets.UTF_8))
      zip.closeEntry()
      val root = context.filesDir.canonicalFile
      root.listFiles()?.forEach { child ->
        if (child.name != "NexusBackups") addFileOrDirectory(zip, root, child)
      }
    }

    val salt = ByteArray(16)
    val random = SecureRandom()
    if (!deviceProtected) random.nextBytes(salt)
    val key = if (deviceProtected) getDeviceBackupKey() else derivePasswordKey(password!!, salt)
    val cipher = Cipher.getInstance("AES/GCM/NoPadding")
    if (deviceProtected) {
      cipher.init(Cipher.ENCRYPT_MODE, key)
    } else {
      val iv = ByteArray(12)
      random.nextBytes(iv)
      cipher.init(Cipher.ENCRYPT_MODE, key, GCMParameterSpec(128, iv))
    }
    val iv = cipher.iv

    FileOutputStream(encryptedFile).use { output ->
      output.write(BACKUP_MAGIC)
      output.write(if (deviceProtected) 1 else 0)
      output.write(salt)
      output.write(iv)
      CipherOutputStream(BufferedOutputStream(output), cipher).use { encrypted ->
        FileInputStream(zipFile).use { input -> input.copyTo(encrypted) }
      }
    }
    trimBackupFiles(backupDirectory, prefix, keep = 5)
    return Uri.fromFile(encryptedFile).toString()
  } catch (error: Exception) {
    encryptedFile.delete()
    throw error
  } finally {
    zipFile.delete()
  }
}

private fun addFileOrDirectory(zip: ZipOutputStream, root: File, file: File) {
  // Ignore abandoned transaction folders from an interrupted restore.
  if (file.name.startsWith(".nexus-restore-stage-") ||
    file.name.startsWith(".nexus-restore-rollback-")) return
  val canonicalRoot = root.canonicalPath + File.separator
  val canonicalFile = file.canonicalFile
  if (!canonicalFile.path.startsWith(canonicalRoot)) return
  if (canonicalFile.isDirectory) {
    canonicalFile.listFiles()?.forEach { child ->
      if (child.name != "NexusBackups") addFileOrDirectory(zip, root, child)
    }
    return
  }
  if (!canonicalFile.isFile) return
  val relative = canonicalFile.relativeTo(root).invariantSeparatorsPath
  if (relative.isBlank() || relative.split('/').any { it == ".." }) return
  zip.putNextEntry(ZipEntry("files/" + relative))
  FileInputStream(canonicalFile).use { input -> input.copyTo(zip) }
  zip.closeEntry()
}

private fun trimBackupFiles(directory: File, prefix: String, keep: Int) {
  directory.listFiles()
    ?.filter { it.isFile && it.name.startsWith(prefix) && it.name.endsWith(".nxb") }
    ?.sortedByDescending { it.lastModified() }
    ?.drop(keep)
    ?.forEach { it.delete() }
}

private fun derivePasswordKey(password: String, salt: ByteArray): SecretKey {
  val spec = PBEKeySpec(password.toCharArray(), salt, BACKUP_ITERATIONS, 256)
  return try {
    val bytes = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
      .generateSecret(spec).encoded
    SecretKeySpec(bytes, "AES")
  } finally {
    spec.clearPassword()
  }
}

private fun getDeviceBackupKey(): SecretKey {
  val keyStore = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
  (keyStore.getKey(BACKUP_KEY_ALIAS, null) as? SecretKey)?.let { return it }
  val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
  val spec = KeyGenParameterSpec.Builder(
    BACKUP_KEY_ALIAS,
    KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
  )
    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
    .setRandomizedEncryptionRequired(true)
    .build()
  generator.init(spec)
  return generator.generateKey()
}

private fun restoreBackupArchive(
  context: Context,
  backupUri: String,
  password: String?,
  allowDeviceKey: Boolean,
): Map<String, String> {
  if (!allowDeviceKey && (password == null || password.length < 8)) {
    throw IllegalArgumentException("Informe a senha usada para criar o backup.")
  }
  val uri = Uri.parse(backupUri)
  val source = if (uri.scheme == "file") File(uri.path ?: "") else File(backupUri)
  if (!source.isFile) throw IllegalArgumentException("Arquivo de backup não encontrado.")
  val extractionDirectory = File(context.cacheDir, "nexus-restore-" + System.currentTimeMillis())
  val extractedFiles = File(extractionDirectory, "files")
  val decryptedZip = File(extractionDirectory, "authenticated.zip")
  if (!extractedFiles.mkdirs()) throw IllegalStateException("Não foi possível preparar a restauração.")
  try {
    DataInputStream(BufferedInputStream(FileInputStream(source))).use { input ->
      val magic = ByteArray(BACKUP_MAGIC.size)
      input.readFully(magic)
      if (!magic.contentEquals(BACKUP_MAGIC)) throw IllegalArgumentException("Este não é um arquivo de backup Nexus válido.")
      val mode = input.readUnsignedByte()
      if (mode !in 0..1 || (mode == 1) != allowDeviceKey) throw IllegalArgumentException("Tipo de backup incompatível com o método de restauração.")
      val salt = ByteArray(16); val iv = ByteArray(12)
      input.readFully(salt); input.readFully(iv)
      val key = if (mode == 1) getDeviceBackupKey() else derivePasswordKey(password!!, salt)
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.DECRYPT_MODE, key, GCMParameterSpec(128, iv))
      // Consume to EOF: CipherInputStream verifies the GCM tag before ZIP parsing.
      CipherInputStream(input, cipher).use { encrypted ->
        FileOutputStream(decryptedZip).use { output ->
          val buffer = ByteArray(64 * 1024); var total = 0L
          while (true) {
            val read = encrypted.read(buffer)
            if (read < 0) break
            total += read
            if (total > MAX_BACKUP_BYTES) throw IllegalArgumentException("Backup excede o limite de tamanho.")
            output.write(buffer, 0, read)
          }
          output.fd.sync()
        }
      }
    }
    var payloadJson: String? = null; var entryCount = 0; var totalBytes = 0L
    val seenEntries = HashSet<String>()
    ZipInputStream(BufferedInputStream(FileInputStream(decryptedZip))).use { zip ->
      while (true) {
        val entry = zip.nextEntry ?: break
        entryCount++
        if (entryCount > MAX_BACKUP_ENTRIES) throw IllegalArgumentException("Backup contém arquivos demais.")
        val normalized = entry.name.replace('\\', '/')
        val segments = normalized.split('/')
        if (normalized.startsWith("/") || segments.any { it == ".." || it.isBlank() } || !seenEntries.add(normalized)) {
          throw IllegalArgumentException("Caminho inválido ou duplicado no backup.")
        }
        if (entry.isDirectory) {
          if (normalized.startsWith("files/")) {
            val dir = File(extractedFiles, normalized.removePrefix("files/")).canonicalFile
            if (!dir.path.startsWith(extractedFiles.canonicalPath + File.separator)) throw IllegalArgumentException("Caminho inválido no backup.")
            dir.mkdirs()
          }
        } else if (normalized == "nexus_payload.json") {
          if (payloadJson != null) throw IllegalArgumentException("Manifesto duplicado no backup.")
          val buffer = ByteArrayOutputStream(); val chunk = ByteArray(8192)
          while (true) {
            val read = zip.read(chunk); if (read < 0) break
            totalBytes += read
            if (totalBytes > MAX_BACKUP_BYTES) throw IllegalArgumentException("Backup excede o limite de tamanho.")
            buffer.write(chunk, 0, read)
          }
          payloadJson = buffer.toString("UTF-8")
        } else if (normalized.startsWith("files/")) {
          val relative = normalized.removePrefix("files/")
          if (relative.isBlank()) throw IllegalArgumentException("Caminho de arquivo inválido no backup.")
          val dest = File(extractedFiles, relative).canonicalFile
          if (!dest.path.startsWith(extractedFiles.canonicalPath + File.separator)) throw IllegalArgumentException("Caminho inválido no backup.")
          dest.parentFile?.mkdirs()
          FileOutputStream(dest).use { output ->
            val chunk = ByteArray(8192)
            while (true) {
              val read = zip.read(chunk); if (read < 0) break
              totalBytes += read
              if (totalBytes > MAX_BACKUP_BYTES) throw IllegalArgumentException("Backup excede o limite de tamanho.")
              output.write(chunk, 0, read)
            }
            output.fd.sync()
          }
        } else throw IllegalArgumentException("Componente desconhecido no backup.")
        zip.closeEntry()
      }
    }
    val manifest = payloadJson ?: throw IllegalArgumentException("Manifesto não encontrado no backup.")
    val parsed = org.json.JSONObject(manifest)
    if (parsed.optString("format") != "nexus-backup" || parsed.optInt("schemaVersion") != 1 || parsed.optJSONObject("modules") == null) {
      throw IllegalArgumentException("Versão ou formato de backup não suportado.")
    }
    return mapOf("payloadJson" to manifest, "extractedPath" to extractedFiles.absolutePath)
  } catch (error: Exception) {
    extractionDirectory.deleteRecursively()
    if (error is IllegalArgumentException) throw error
    throw IllegalArgumentException("Não foi possível autenticar ou abrir o backup. Verifique a senha e a integridade do arquivo.", error)
  } finally { decryptedZip.delete() }
}

private fun applyRestoredFiles(context: Context, extractedPath: String) {
  val extractedRoot = File(extractedPath).canonicalFile
  val cacheRoot = context.cacheDir.canonicalPath + File.separator
  if (!extractedRoot.path.startsWith(cacheRoot) || !extractedRoot.isDirectory) {
    throw IllegalArgumentException("Pasta temporária de restauração inválida.")
  }

  val filesRoot = context.filesDir.canonicalFile
  val incomingFiles = extractedRoot.walkTopDown().filter { it.isFile }.toList()
  var requiredBytes = 0L
  incomingFiles.forEach { source ->
    val canonical = source.canonicalFile
    if (!canonical.path.startsWith(extractedRoot.path + File.separator)) {
      throw IllegalArgumentException("Arquivo fora da pasta de restauração.")
    }
    val relative = source.relativeTo(extractedRoot).invariantSeparatorsPath
    if (relative.isBlank() || relative.split('/').any { it.isBlank() || it == "." || it == ".." }) {
      throw IllegalArgumentException("Caminho de arquivo inválido na restauração.")
    }
    requiredBytes = Math.addExact(requiredBytes, source.length())
  }
  if (context.filesDir.usableSpace < requiredBytes + 16L * 1024L * 1024L) {
    throw IllegalStateException("Espaço insuficiente para preparar a restauração dos arquivos.")
  }

  val transactionId = UUID.randomUUID().toString()
  val stagingDir = File(filesRoot, ".nexus-restore-stage-$transactionId")
  val rollbackDir = File(filesRoot, ".nexus-restore-rollback-$transactionId")
  if (!stagingDir.mkdirs() || !rollbackDir.mkdirs()) {
    stagingDir.deleteRecursively()
    rollbackDir.deleteRecursively()
    throw IllegalStateException("Não foi possível preparar a restauração segura.")
  }

  var committed = false
  var rollbackComplete = false
  val movedOld = mutableListOf<File>()
  val installedNew = mutableListOf<File>()

  try {
    // Prepare every incoming file before touching the current application files.
    incomingFiles.forEach { source ->
      val relative = source.relativeTo(extractedRoot)
      val destination = File(stagingDir, relative.path).canonicalFile
      if (!destination.path.startsWith(stagingDir.canonicalPath + File.separator)) {
        throw IllegalArgumentException("Destino temporário de restauração inválido.")
      }
      destination.parentFile?.mkdirs()
      source.copyTo(destination, overwrite = false)
      FileOutputStream(destination, true).use { it.fd.sync() }
    }

    // Move the current files aside. NexusBackups and the transaction folders are preserved.
    filesRoot.listFiles()?.forEach { existing ->
      if (existing.name == "NexusBackups" || existing == stagingDir || existing == rollbackDir) return@forEach
      val destination = File(rollbackDir, existing.name)
      if (!existing.renameTo(destination)) {
        throw IllegalStateException("Não foi possível preservar o arquivo atual: " + existing.name)
      }
      movedOld.add(destination)
    }

    // Install the prepared tree. Renames stay within filesDir, avoiding partial file copies.
    stagingDir.listFiles()?.forEach { staged ->
      val destination = File(filesRoot, staged.name)
      if (!staged.renameTo(destination)) {
        throw IllegalStateException("Não foi possível instalar o arquivo restaurado: " + staged.name)
      }
      installedNew.add(destination)
    }

    committed = true
  } catch (restoreError: Exception) {
    // Remove only newly installed entries, then put the previous tree back.
    installedNew.asReversed().forEach { it.deleteRecursively() }
    var rollbackError: Exception? = null
    movedOld.asReversed().forEach { saved ->
      val destination = File(filesRoot, saved.name)
      if (!saved.renameTo(destination)) {
        rollbackError = rollbackError ?: IllegalStateException(
          "Não foi possível recuperar o arquivo anterior: " + saved.name
        )
      }
    }
    rollbackComplete = rollbackError == null
    if (!rollbackComplete) {
      throw IllegalStateException(
        "A restauração falhou e a recuperação dos arquivos anteriores ficou incompleta. Preserve a pasta " +
          rollbackDir.absolutePath + ". Erro original: " + restoreError.message +
          " | Erro na recuperação: " + rollbackError?.message,
        restoreError
      )
    }
    throw IllegalStateException(
      "A restauração foi cancelada. Os arquivos anteriores foram recuperados: " + restoreError.message,
      restoreError
    )
  } finally {
    stagingDir.deleteRecursively()
    if (committed || rollbackComplete) rollbackDir.deleteRecursively()
  }

  if (committed) extractedRoot.parentFile?.deleteRecursively()
}
