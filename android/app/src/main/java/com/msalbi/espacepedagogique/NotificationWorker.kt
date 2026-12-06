package com.msalbi.espacepedagogique

import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

class NotificationWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : Worker(appContext, workerParams) {

    override fun doWork(): Result {
        val prefs = applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val token = prefs.getString(KEY_TOKEN, null)
        if (token.isNullOrBlank()) {
            return Result.success()
        }

        val rawBase = applicationContext.getString(R.string.default_url).trimEnd('/')
        val baseUrl = rawBase.replace("://www.coursjloula.tn", "://coursjloula.tn")
        val endpoint = "$baseUrl/api/notifications/check"

        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 15000
                readTimeout = 15000
                setRequestProperty("Authorization", "Bearer $token")
                setRequestProperty("Accept", "application/json")
            }

            if (conn.responseCode == HttpURLConnection.HTTP_OK) {
                val body = BufferedReader(InputStreamReader(conn.inputStream)).use { it.readText() }
                val json = JSONObject(body)
                val userClasse = json.optString("user_classe", "")

                // 1. Vérification nouveau message (direct ou diffusion de classe)
                val latestMsg = json.optJSONObject("latest_message")
                if (latestMsg != null) {
                    val msgId = latestMsg.optInt("id", 0)
                    val lastNotifiedMsgId = prefs.getInt(KEY_LAST_MSG_ID, 0)
                    if (msgId > lastNotifiedMsgId) {
                        prefs.edit().putInt(KEY_LAST_MSG_ID, msgId).apply()
                        val msgType = latestMsg.optString("message_type", "direct")
                        val senderName = latestMsg.optString("sender_name", "Enseignant")
                        val targetClass = latestMsg.optString("target_class", "")
                        val preview = latestMsg.optString("preview", "Vous avez reçu un nouveau message.")

                        val title = if (msgType == "class_broadcast") {
                            if (targetClass.isNotBlank()) "📢 Message ($targetClass)" else "📢 Annonce de classe"
                        } else {
                            "💬 Message de $senderName"
                        }

                        NotificationHelper.showNotification(
                            context = applicationContext,
                            title = title,
                            message = preview,
                            notificationId = 2001,
                            extraAction = "OPEN_MESSAGES"
                        )
                    }
                }

                // 2. Vérification nouveau cours pour la classe spécifique de l'élève (ou Toutes les classes)
                val latestCourse = json.optJSONObject("latest_course")
                if (latestCourse != null) {
                    val courseId = latestCourse.optInt("id", 0)
                    val hasStoredCourse = prefs.contains(KEY_LAST_COURSE_ID)
                    val lastNotifiedCourseId = prefs.getInt(KEY_LAST_COURSE_ID, 0)

                    if (!hasStoredCourse) {
                        // Initialisation silencieuse au premier passage pour ne pas notifier les anciens cours
                        prefs.edit().putInt(KEY_LAST_COURSE_ID, courseId).apply()
                    } else if (courseId > lastNotifiedCourseId) {
                        prefs.edit().putInt(KEY_LAST_COURSE_ID, courseId).apply()
                        val courseTitle = latestCourse.optString("title", "Nouveau cours")
                        val subject = latestCourse.optString("subject", "Cours")
                        val courseClasse = latestCourse.optString("classe", userClasse)

                        val title = if (courseClasse.isNotBlank()) {
                            "📚 Nouveau cours ($courseClasse)"
                        } else {
                            "📚 Nouveau cours publié"
                        }

                        NotificationHelper.showNotification(
                            context = applicationContext,
                            title = title,
                            message = "$subject : $courseTitle",
                            notificationId = 2002,
                            extraAction = "OPEN_COURSES"
                        )
                    }
                }
            }
            Result.success()
        } catch (e: Exception) {
            e.printStackTrace()
            Result.retry()
        } finally {
            conn?.disconnect()
        }
    }

    companion object {
        private const val PREFS_NAME = "msalbi_notif_prefs"
        private const val KEY_TOKEN = "session_token"
        private const val KEY_LAST_MSG_ID = "last_notified_msg_id"
        private const val KEY_LAST_COURSE_ID = "last_notified_course_id"
        private const val WORK_NAME = "msalbi_background_notifications"

        fun saveSessionToken(context: Context, token: String) {
            if (token.isBlank()) return
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val prevToken = prefs.getString(KEY_TOKEN, null)
            val editor = prefs.edit().putString(KEY_TOKEN, token)
            // Si changement de compte, réinitialiser le suivi des IDs
            if (prevToken != null && prevToken != token) {
                editor.remove(KEY_LAST_MSG_ID).remove(KEY_LAST_COURSE_ID)
            }
            editor.apply()
            schedulePeriodicCheck(context)
        }

        fun clearSessionToken(context: Context) {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            prefs.edit()
                .remove(KEY_TOKEN)
                .remove(KEY_LAST_MSG_ID)
                .remove(KEY_LAST_COURSE_ID)
                .apply()
            cancelPeriodicCheck(context)
        }

        fun schedulePeriodicCheck(context: Context) {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            if (prefs.getString(KEY_TOKEN, null).isNullOrBlank()) return

            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()

            val request = PeriodicWorkRequestBuilder<NotificationWorker>(15, TimeUnit.MINUTES)
                .setConstraints(constraints)
                .build()

            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                request
            )
        }

        fun cancelPeriodicCheck(context: Context) {
            WorkManager.getInstance(context).cancelUniqueWork(WORK_NAME)
        }
    }
}
