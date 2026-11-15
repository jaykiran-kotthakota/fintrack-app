package expo.modules.smsinbox

import android.net.Uri
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Reads the SMS inbox (newest first) for on-device transaction detection.
// Replaces react-native-get-sms-android, whose build files no longer work with Gradle 9.
class SmsInboxModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SmsInbox")

    AsyncFunction("list") { minDate: Double, maxCount: Int ->
      val resolver = requireNotNull(appContext.reactContext).contentResolver
      val out = mutableListOf<Map<String, Any?>>()
      resolver.query(
        Uri.parse("content://sms/inbox"),
        arrayOf("address", "body", "date"),
        "date >= ?",
        arrayOf(minDate.toLong().toString()),
        "date DESC"
      )?.use { c ->
        val iAddress = c.getColumnIndexOrThrow("address")
        val iBody = c.getColumnIndexOrThrow("body")
        val iDate = c.getColumnIndexOrThrow("date")
        while (c.moveToNext() && (maxCount <= 0 || out.size < maxCount)) {
          out.add(mapOf("address" to c.getString(iAddress), "body" to c.getString(iBody), "date" to c.getLong(iDate).toDouble()))
        }
      }
      out
    }
  }
}
