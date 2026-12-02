package expo.modules.kslmedia

import android.net.Uri
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Menghapus foto galeri yang DIBUAT OLEH APLIKASI INI tanpa dialog konfirmasi.
 * Sejak Android 10 aplikasi boleh menghapus media miliknya sendiri lewat ContentResolver.
 * Foto milik aplikasi lain (atau dari instalasi sebelumnya) ditolak sistem → dilaporkan "failed".
 */
class KslMediaModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("KslMedia")

    AsyncFunction("deleteOwned") { uris: List<String> ->
      val resolver = appContext.reactContext?.contentResolver
        ?: throw CodedException("ERR_NO_CONTEXT", "Konteks aplikasi tidak tersedia", null)
      val done = mutableListOf<String>()   // terhapus, atau memang sudah tidak ada
      val failed = mutableListOf<String>() // tidak diizinkan sistem
      for (u in uris) {
        try {
          resolver.delete(Uri.parse(u), null, null)
          done.add(u)
        } catch (e: SecurityException) {
          failed.add(u)
        } catch (e: Exception) {
          failed.add(u)
        }
      }
      mapOf("deleted" to done, "failed" to failed)
    }
  }
}
