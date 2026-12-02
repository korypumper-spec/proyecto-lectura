package com.unrespirolector.reader.data.files

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.documentfile.provider.DocumentFile
import com.unrespirolector.reader.reader.engine.BookFormatRegistry
import com.unrespirolector.reader.reader.engine.SupportedBookFormat
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext

data class DiscoveredDocument(
    val uri: Uri,
    val fileName: String,
    val extension: String,
    val format: SupportedBookFormat?,
    val sizeBytes: Long,
    val relativePath: String,
    val fingerprint: String,
    val isDuplicate: Boolean,
    val unsupportedReason: String? = null
)

class BookImportManager(private val context: Context) {

    fun takePersistableReadPermission(uri: Uri) {
        try {
            context.contentResolver.takePersistableUriPermission(
                uri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION
            )
        } catch (_: SecurityException) {
            // Algunos proveedores temporales no admiten persistencia; se maneja sin fallo crítico
        }
    }

    fun isUriReadable(uriString: String): Boolean {
        return try {
            val uri = Uri.parse(uriString)
            val doc = DocumentFile.fromSingleUri(context, uri)
            doc != null && doc.exists() && doc.canRead()
        } catch (_: Exception) {
            false
        }
    }

    suspend fun scanFolderTree(
        treeUri: Uri,
        existingFingerprints: Set<String>,
        onProgress: (scannedCount: Int, foundCount: Int, folderName: String) -> Unit
    ): List<DiscoveredDocument> = withContext(Dispatchers.IO) {
        takePersistableReadPermission(treeUri)
        val root = DocumentFile.fromTreeUri(context, treeUri) ?: return@withContext emptyList()
        val found = mutableListOf<DiscoveredDocument>()
        var scanned = 0

        suspend fun walk(dir: DocumentFile, prefix: String) {
            currentCoroutineContext().ensureActive()
            onProgress(scanned, found.size, prefix.ifEmpty { dir.name ?: "Carpeta" })
            for (child in dir.listFiles()) {
                currentCoroutineContext().ensureActive()
                val childName = child.name ?: continue
                val childPath = if (prefix.isEmpty()) childName else "$prefix/$childName"
                if (child.isDirectory) {
                    walk(child, childPath)
                } else if (child.isFile) {
                    scanned += 1
                    val inspection = BookFormatRegistry.inspectFileName(childName)
                    if (inspection.format != null || inspection.isKnownProprietary) {
                        val size = child.length()
                        val fp = "${childName.lowercase()}::$size"
                        found.add(
                            DiscoveredDocument(
                                uri = child.uri,
                                fileName = childName,
                                extension = inspection.extension.uppercase(),
                                format = inspection.format,
                                sizeBytes = size,
                                relativePath = childPath,
                                fingerprint = fp,
                                isDuplicate = existingFingerprints.contains(fp),
                                unsupportedReason = inspection.unsupportedReason
                            )
                        )
                    }
                    onProgress(scanned, found.size, prefix.ifEmpty { dir.name ?: "Carpeta" })
                }
            }
        }

        try {
            walk(root, root.name ?: "")
        } catch (ce: CancellationException) {
            throw ce
        }
        found
    }
}
