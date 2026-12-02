package expo.modules.kslmedia

import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import java.io.File
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val TERMUX_PACKAGE = "com.termux"
private const val TERMUX_BIN = "/data/data/com.termux/files/usr/bin"
private const val TERMUX_HOME = "/data/data/com.termux/files/home"
private val WHATSAPP_PACKAGES = listOf("com.whatsapp", "com.whatsapp.w4b")

class KslMediaModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw CodedException("ERR_NO_CONTEXT", "Konteks aplikasi tidak tersedia", null)

  private fun isInstalled(pkg: String): Boolean =
    try {
      context.packageManager.getPackageInfo(pkg, 0)
      true
    } catch (e: PackageManager.NameNotFoundException) {
      false
    }

  /**
   * content:// URI lewat FileProvider milik expo-sharing (sudah ada di aplikasi).
   * Dipanggil lewat refleksi agar modul ini tidak perlu dependensi androidx tambahan.
   */
  private fun fileProviderUri(file: File): Uri {
    val cls = Class.forName("androidx.core.content.FileProvider")
    val m = cls.getMethod("getUriForFile", android.content.Context::class.java, String::class.java, File::class.java)
    return m.invoke(null, context, context.packageName + ".SharingFileProvider", file) as Uri
  }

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

    /**
     * Kirim manual: buka WhatsApp langsung di chat tujuan (extra "jid") dengan foto & caption siap kirim.
     * Bila WhatsApp dan WhatsApp Business sama-sama terpasang, Android menampilkan pilihan.
     */
    AsyncFunction("shareToWhatsApp") { fileUri: String, jid: String?, caption: String? ->
      val installed = WHATSAPP_PACKAGES.filter { isInstalled(it) }
      if (installed.isEmpty()) return@AsyncFunction mapOf("ok" to false, "error" to "not_installed")
      val path = Uri.parse(fileUri).path ?: return@AsyncFunction mapOf("ok" to false, "error" to "bad_uri")
      val contentUri = fileProviderUri(File(path))
      val send = Intent(Intent.ACTION_SEND).apply {
        type = "image/jpeg"
        putExtra(Intent.EXTRA_STREAM, contentUri)
        if (!caption.isNullOrBlank()) putExtra(Intent.EXTRA_TEXT, caption)
        if (!jid.isNullOrBlank()) putExtra("jid", jid)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        if (installed.size == 1) setPackage(installed[0])
      }
      val launch = if (installed.size == 1) send else Intent.createChooser(send, "Kirim lewat")
      launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
      try {
        (appContext.currentActivity ?: context).startActivity(launch)
        mapOf("ok" to true, "error" to null)
      } catch (e: Exception) {
        mapOf("ok" to false, "error" to (e.message ?: e.javaClass.simpleName))
      }
    }

    /** Apakah aplikasi Termux terpasang. */
    Function("isTermuxInstalled") { isInstalled(TERMUX_PACKAGE) }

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
