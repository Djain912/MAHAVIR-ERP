package com.mahavir.drivermahaveer

import android.content.ContentValues
import android.media.MediaScannerConnection
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream

/**
 * Saves generated PDFs directly to the public Downloads/Mahavir directory.
 * Android's scoped-storage API does not need a folder-picker prompt.
 */
class PdfDownloadModule(private val appContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(appContext) {

  override fun getName(): String = "PdfDownload"

  @ReactMethod
  fun savePdf(sourceUri: String, requestedFileName: String, promise: Promise) {
    try {
      val filename = requestedFileName.replace(Regex("[^A-Za-z0-9._-]"), "_")
      val source = Uri.parse(sourceUri)
      val input = if (source.scheme == "content") {
        appContext.contentResolver.openInputStream(source)
          ?: throw IllegalStateException("Unable to read the generated PDF")
      } else {
        FileInputStream(File(requireNotNull(source.path) { "Invalid PDF file path" }))
      }

      input.use { sourceStream ->
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
          val values = ContentValues().apply {
            put(MediaStore.Downloads.DISPLAY_NAME, filename)
            put(MediaStore.Downloads.MIME_TYPE, "application/pdf")
            put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Mahavir")
            put(MediaStore.Downloads.IS_PENDING, 1)
          }
          val destinationUri = appContext.contentResolver.insert(
            MediaStore.Downloads.EXTERNAL_CONTENT_URI,
            values
          ) ?: throw IllegalStateException("Unable to create the download")

          try {
            appContext.contentResolver.openOutputStream(destinationUri)?.use { output ->
              sourceStream.copyTo(output)
            } ?: throw IllegalStateException("Unable to write the PDF")

            values.clear()
            values.put(MediaStore.Downloads.IS_PENDING, 0)
            appContext.contentResolver.update(destinationUri, values, null, null)
            promise.resolve("Downloads/Mahavir/$filename")
          } catch (error: Exception) {
            appContext.contentResolver.delete(destinationUri, null, null)
            throw error
          }
        } else {
          @Suppress("DEPRECATION")
          val downloadDirectory = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
          val mahavirDirectory = File(downloadDirectory, "Mahavir")
          if (!mahavirDirectory.exists() && !mahavirDirectory.mkdirs()) {
            throw IllegalStateException("Unable to create the Mahavir download folder")
          }
          val outputFile = File(mahavirDirectory, filename)
          FileOutputStream(outputFile).use { output -> sourceStream.copyTo(output) }
          MediaScannerConnection.scanFile(
            appContext,
            arrayOf(outputFile.absolutePath),
            arrayOf("application/pdf"),
            null
          )
          promise.resolve(outputFile.absolutePath)
        }
      }
    } catch (error: Exception) {
      promise.reject("PDF_DOWNLOAD_FAILED", error.message, error)
    }
  }
}
