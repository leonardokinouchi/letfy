package com.letfy.downloader

import androidx.work.Constraints
import androidx.work.Data
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkInfo
import androidx.work.WorkManager
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.UUID

class LetfyDownloaderModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("LetfyDownloader")

    AsyncFunction("startDownload") { videoId: String, title: String ->
      require(videoId.matches(Regex("^[A-Za-z0-9_-]{6,20}$"))) { "ID de vídeo inválido." }

      val queueName = "$DOWNLOAD_QUEUE_NAME-$videoId"
      val manager = WorkManager.getInstance(context)
      val existing = manager.getWorkInfosForUniqueWork(queueName).get().firstOrNull { !it.state.isFinished }
      if (existing != null) return@AsyncFunction workInfoToMap(existing.id.toString(), existing)

      val input = Data.Builder()
        .putString(DownloadWorker.KEY_VIDEO_ID, videoId)
        .putString(DownloadWorker.KEY_TITLE, title.take(200))
        .build()
      val constraints = Constraints.Builder()
        .setRequiredNetworkType(NetworkType.CONNECTED)
        .setRequiresStorageNotLow(true)
        .build()
      val request = OneTimeWorkRequestBuilder<DownloadWorker>()
        .setInputData(input)
        .setConstraints(constraints)
        .addTag(DownloadWorker.TAG)
        .build()

      manager
        .beginUniqueWork(queueName, ExistingWorkPolicy.KEEP, request)
        .enqueue()
      mapOf(
        "jobId" to request.id.toString(),
        "state" to "queued",
        "progress" to 0
      )
    }

    AsyncFunction("getDownload") { jobId: String ->
      val id = runCatching { UUID.fromString(jobId) }.getOrElse {
        throw IllegalArgumentException("Job de download inválido.")
      }
      val workInfo = WorkManager.getInstance(context).getWorkInfoById(id).get()
        ?: return@AsyncFunction mapOf(
          "jobId" to jobId,
          "state" to "unknown",
          "progress" to 0,
          "error" to "O Android não encontrou este download."
        )

      workInfoToMap(jobId, workInfo)
    }

    AsyncFunction("cancelDownload") { jobId: String ->
      val id = runCatching { UUID.fromString(jobId) }.getOrElse {
        throw IllegalArgumentException("Job de download inválido.")
      }
      DownloadWorker.cancelProcess(jobId)
      WorkManager.getInstance(context).cancelWorkById(id).result.get()
    }
  }

  private fun workInfoToMap(jobId: String, workInfo: WorkInfo): Map<String, Any?> {
    val state = when (workInfo.state) {
      WorkInfo.State.ENQUEUED, WorkInfo.State.BLOCKED -> "queued"
      WorkInfo.State.RUNNING -> if (workInfo.progress.getBoolean(DownloadWorker.KEY_STARTED, false)) "running" else "queued"
      WorkInfo.State.SUCCEEDED -> "succeeded"
      WorkInfo.State.FAILED -> "failed"
      WorkInfo.State.CANCELLED -> "cancelled"
    }
    val source = if (workInfo.state.isFinished) workInfo.outputData else workInfo.progress
    return mapOf(
      "jobId" to jobId,
      "state" to state,
      "progress" to source.getInt(DownloadWorker.KEY_PROGRESS, if (state == "succeeded") 100 else 0),
      "localUri" to source.getString(DownloadWorker.KEY_LOCAL_URI),
      "fileName" to source.getString(DownloadWorker.KEY_FILE_NAME),
      "mimeType" to source.getString(DownloadWorker.KEY_MIME_TYPE),
      "fileSize" to source.getLong(DownloadWorker.KEY_FILE_SIZE, 0L).takeIf { it > 0L },
      "durationSeconds" to source.getLong(DownloadWorker.KEY_DURATION_SECONDS, 0L).takeIf { it > 0L },
      "error" to source.getString(DownloadWorker.KEY_ERROR)
    )
  }

  companion object {
    private const val DOWNLOAD_QUEUE_NAME = "letfy-download-queue"
  }
}
