# Dipanggil lewat refleksi oleh KslMediaModule.fileProviderUri → jangan diganti nama / dibuang R8.
-keep class androidx.core.content.FileProvider {
    public static android.net.Uri getUriForFile(android.content.Context, java.lang.String, java.io.File);
}
