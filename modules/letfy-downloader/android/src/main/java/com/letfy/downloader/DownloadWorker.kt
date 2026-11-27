package com.letfy.downloader

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.work.CoroutineWorker
import androidx.work.Data
import androidx.work.ForegroundInfo
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.yausername.youtubedl_android.YoutubeDL
import com.yausername.youtubedl_android.YoutubeDLRequest
import java.io.File
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.roundToInt
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

class DownloadWorker(
  appContext: Context,
  workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {
  private val notificationManager =
    appContext.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
  private val notificationId = id.hashCode().and(Int.MAX_VALUE)

  override suspend fun doWork(): Result = downloadMutex.withLock { performDownload() }

  private suspend fun performDownload(): Result {
    val videoId = inputData.getString(KEY_VIDEO_ID)
      ?: return Result.failure(errorData("ID de vídeo ausente."))
    val title = inputData.getString(KEY_TITLE).orEmpty().ifBlank { "Música" }
    val processId = id.toString()
    activeProcesses[processId] = true

    return try {
      createNotificationChannel()
      setForeground(createForegroundInfo(title, 0, true))
      setProgress(workDataOf(KEY_PROGRESS to 0, KEY_STARTED to true))

      val musicDirectory = File(applicationContext.filesDir, "music")
      if (!musicDirectory.exists() && !musicDirectory.mkdirs()) {
        return Result.failure(errorData("Não foi possível criar o diretório de músicas."))
      }
      deleteStaleFiles(musicDirectory, videoId)

      YoutubeDL.getInstance().init(applicationContext)
      updateYtDlpIfNeeded(force = false)

      try {
        executeDownload(buildRequest(videoId, musicDirectory, useCompatibilityClient = false), processId, title)
      } catch (error: Throwable) {
        if (isStopped || !isHttp403(error)) throw error

        Log.w(TAG, "YouTube returned HTTP 403; updating yt-dlp and retrying with compatibility client")
        deleteStaleFiles(musicDirectory, videoId)
        updateYtDlpIfNeeded(force = true)
        executeDownload(buildRequest(videoId, musicDirectory, useCompatibilityClient = true), processId, title)
      }

      if (isStopped) {
        deleteStaleFiles(musicDirectory, videoId)
        Result.failure(errorData("Download cancelado."))
      } else {
        val output = findCompletedOutput(musicDirectory, videoId)
          ?: return Result.failure(errorData("O download terminou sem gerar um arquivo de áudio."))
        completedResult(output, title)
      }
    } catch (error: Throwable) {
      val musicDirectory = File(applicationContext.filesDir, "music")
      if (isStopped) deleteStaleFiles(musicDirectory, videoId)
      Result.failure(errorData(if (isStopped) "Download cancelado." else sanitizeError(error)))
    } finally {
      activeProcesses.remove(processId)
      notificationManager.cancel(notificationId)
    }
  }

  private fun buildRequest(
    videoId: String,
    musicDirectory: File,
    useCompatibilityClient: Boolean
  ): YoutubeDLRequest = YoutubeDLRequest("https://www.youtube.com/watch?v=$videoId").apply {
    addOption("--no-playlist")
    addOption("--no-mtime")
    addOption("--newline")
    addOption("--restrict-filenames")
    addOption("--force-ipv4")
    addOption("--format", "bestaudio[ext=m4a]/bestaudio[ext=webm]/bestaudio")
    if (useCompatibilityClient) {
      addOption("--extractor-args", "youtube:player_client=default,-android_sdkless")
    }
    addOption("--output", File(musicDirectory, "$videoId.%(ext)s").absolutePath)
  }

  private fun executeDownload(request: YoutubeDLRequest, processId: String, title: String) {
    YoutubeDL.getInstance().execute(request, processId) { rawProgress, _, _ ->
      val progress = rawProgress.roundToInt().coerceIn(0, 99)
      setProgressAsync(workDataOf(KEY_PROGRESS to progress, KEY_STARTED to true))
      notificationManager.notify(notificationId, buildNotification(title, progress, false))
    }
  }

  private fun updateYtDlpIfNeeded(force: Boolean) {
    val preferences = applicationContext.getSharedPreferences(UPDATE_PREFERENCES, Context.MODE_PRIVATE)
    val now = System.currentTimeMillis()
    val lastUpdate = preferences.getLong(KEY_LAST_UPDATE, 0L)
    if (!force && now - lastUpdate < UPDATE_INTERVAL_MILLIS) return

    runCatching {
      val status = YoutubeDL.getInstance().updateYoutubeDL(
        applicationContext,
        YoutubeDL.UpdateChannel._NIGHTLY
      )
      preferences.edit().putLong(KEY_LAST_UPDATE, now).apply()
      Log.i(TAG, "yt-dlp update status=$status version=${YoutubeDL.getInstance().version(applicationContext)}")
    }.onFailure { error ->
      // A temporary GitHub/update outage must not prevent use of the bundled extractor.
      Log.w(TAG, "Could not update yt-dlp; continuing with installed version", error)
    }
  }

  private fun isHttp403(error: Throwable): Boolean {
    val details = generateSequence(error) { it.cause }
      .joinToString("\n") { throwable -> "${throwable.message.orEmpty()}\n${throwable.stackTraceToString()}" }
    return details.contains("403", ignoreCase = true) ||
      details.contains("forbidden", ignoreCase = true)
  }

  private fun createForegroundInfo(title: String, progress: Int, indeterminate: Boolean): ForegroundInfo {
    val notification = buildNotification(title, progress, indeterminate)
    return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
      ForegroundInfo(notificationId, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
    } else {
      ForegroundInfo(notificationId, notification)
    }
  }

  private fun buildNotification(title: String, progress: Int, indeterminate: Boolean) =
    NotificationCompat.Builder(applicationContext, CHANNEL_ID)
      .setSmallIcon(applicationContext.applicationInfo.icon)
      .setContentTitle("Baixando música")
      .setContentText(if (progress > 0) "$title · $progress%" else title)
      .setOnlyAlertOnce(true)
      .setOngoing(progress < 100)
      .setProgress(100, progress, indeterminate)
      .setContentIntent(openAppPendingIntent())
      .build()

  private fun openAppPendingIntent(): PendingIntent? {
    val intent = applicationContext.packageManager.getLaunchIntentForPackage(applicationContext.packageName)
      ?: return null
    intent.flags = Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) PendingIntent.FLAG_IMMUTABLE else 0
    return PendingIntent.getActivity(applicationContext, 0, intent, flags)
  }

  private fun createNotificationChannel() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    notificationManager.createNotificationChannel(
      NotificationChannel(CHANNEL_ID, "Downloads de música", NotificationManager.IMPORTANCE_LOW).apply {
        description = "Progresso dos downloads locais do Letfy"
        setSound(null, null)
      }
    )
  }

  private fun deleteStaleFiles(directory: File, videoId: String) {
    directory.listFiles()
      ?.filter { file -> file.name.startsWith("$videoId.") }
      ?.forEach { file -> runCatching { file.delete() } }
  }

  private fun findCompletedOutput(directory: File, videoId: String): File? =
    directory.listFiles()
      ?.filter { file ->
        file.isFile &&
          file.length() > 0L &&
          file.name.startsWith("$videoId.") &&
          file.extension.lowercase() in setOf("m4a", "mp4", "webm", "ogg", "opus", "mp3", "aac", "flac", "wav")
      }
      ?.maxByOrNull { file -> file.lastModified() }

  private fun completedResult(output: File, title: String): Result {
    notificationManager.notify(notificationId, buildNotification(title, 100, false))
    return Result.success(
      Data.Builder()
        .putInt(KEY_PROGRESS, 100)
        .putString(KEY_LOCAL_URI, Uri.fromFile(output).toString())
        .putString(KEY_FILE_NAME, output.name)
        .putString(KEY_MIME_TYPE, mimeTypeFor(output.extension))
        .putLong(KEY_FILE_SIZE, output.length())
        .putLong(KEY_DURATION_SECONDS, readDurationSeconds(output))
        .build()
    )
  }

  private fun readDurationSeconds(file: File): Long {
    val retriever = MediaMetadataRetriever()
    return try {
      retriever.setDataSource(file.absolutePath)
      val milliseconds = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull() ?: 0L
      milliseconds / 1000L
    } catch (_: Throwable) {
      0L
    } finally {
      runCatching { retriever.release() }
    }
  }

  private fun mimeTypeFor(extension: String) = when (extension.lowercase()) {
    "m4a", "mp4" -> "audio/mp4"
    "webm" -> "audio/webm"
    "ogg", "opus" -> "audio/ogg"
    else -> "audio/mpeg"
  }

  private fun sanitizeError(error: Throwable): String {
    if (isHttp403(error)) {
      return "O YouTube recusou o download (HTTP 403). O Letfy atualizou o yt-dlp e tentou uma rota alternativa. Tente novamente sem VPN ou usando outra rede."
    }
    val raw = error.message.orEmpty().lineSequence().lastOrNull { it.isNotBlank() }.orEmpty()
    return raw.take(500).ifBlank { "O yt-dlp não conseguiu baixar esta música." }
  }

  private fun errorData(message: String) = workDataOf(KEY_ERROR to message, KEY_PROGRESS to 0)

  companion object {
    const val TAG = "letfy-ytdlp-download"
    const val KEY_VIDEO_ID = "videoId"
    const val KEY_TITLE = "title"
    const val KEY_PROGRESS = "progress"
    const val KEY_STARTED = "started"
    const val KEY_LOCAL_URI = "localUri"
    const val KEY_FILE_NAME = "fileName"
    const val KEY_MIME_TYPE = "mimeType"
    const val KEY_FILE_SIZE = "fileSize"
    const val KEY_DURATION_SECONDS = "durationSeconds"
    const val KEY_ERROR = "error"
    private const val CHANNEL_ID = "letfy_downloads"
    private const val UPDATE_PREFERENCES = "letfy_ytdlp_update"
    private const val KEY_LAST_UPDATE = "lastSuccessfulUpdate"
    private const val UPDATE_INTERVAL_MILLIS = 24L * 60L * 60L * 1000L
    private val downloadMutex = Mutex()
    private val activeProcesses = ConcurrentHashMap<String, Boolean>()

    fun cancelProcess(processId: String) {
      if (activeProcesses.containsKey(processId)) {
        runCatching { YoutubeDL.getInstance().destroyProcessById(processId) }
      }
    }
  }
}
