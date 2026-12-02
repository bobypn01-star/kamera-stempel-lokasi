package expo.modules.kslmedia

import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val TERMUX_PACKAGE = "com.termux"
private const val TERMUX_BIN = "/data/data/com.termux/files/usr/bin"
private const val TERMUX_HOME = "/data/data/com.termux/files/home"

class KslMediaModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw CodedException("ERR_NO_CONTEXT", "Konteks aplikasi tidak tersedia", null)

  override fun definition() = ModuleDefinition {
    Name("KslMedia")

    /**
     * Menghapus foto galeri yang DIBUAT OLEH APLIKASI INI tanpa dialog konfirmasi.
     * Sejak Android 10 aplikasi boleh menghapus media miliknya sendiri lewat ContentResolver.
     * Foto milik aplikasi lain (atau dari instalasi sebelumnya) ditolak sistem → dilaporkan "failed".
     */
    AsyncFunction("deleteOwned") { uris: List<String> ->
      val resolver = context.contentResolver
      val done = mutableListOf<String>()
      val failed = mutableListOf<String>()
      for (u in uris) {
        try {
          resolver.delete(Uri.parse(u), null, null)
          done.add(u)
        } catch (e: Exception) {
          failed.add(u)
        }
      }
      mapOf("deleted" to done, "failed" to failed)
    }

    /** Apakah aplikasi Termux terpasang. */
    Function("isTermuxInstalled") {
      try {
        context.packageManager.getPackageInfo(TERMUX_PACKAGE, 0)
        true
      } catch (e: PackageManager.NameNotFoundException) {
        false
      }
    }

    /**
     * Menjalankan `ksl <args>` di latar belakang Termux lewat RUN_COMMAND.
     * Syarat: izin com.termux.permission.RUN_COMMAND diberikan, dan
     * `allow-external-apps = true` di ~/.termux/termux.properties (diatur oleh `ksl start`).
     */
    AsyncFunction("termuxRun") { args: List<String> ->
      val intent = Intent().apply {
        setClassName(TERMUX_PACKAGE, "com.termux.app.RunCommandService")
        action = "com.termux.RUN_COMMAND"
        putExtra("com.termux.RUN_COMMAND_PATH", "$TERMUX_BIN/ksl")
        putExtra("com.termux.RUN_COMMAND_ARGUMENTS", args.toTypedArray())
        putExtra("com.termux.RUN_COMMAND_WORKDIR", TERMUX_HOME)
        putExtra("com.termux.RUN_COMMAND_BACKGROUND", true)
      }
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
          context.startForegroundService(intent)
        } else {
          context.startService(intent)
        }
        mapOf("ok" to true, "error" to null)
      } catch (e: SecurityException) {
        mapOf("ok" to false, "error" to "permission")
      } catch (e: Exception) {
        mapOf("ok" to false, "error" to (e.message ?: e.javaClass.simpleName))
      }
    }
  }
}
