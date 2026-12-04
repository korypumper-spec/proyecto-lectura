package com.unrespirolector.reader.data.files

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Environment
import androidx.documentfile.provider.DocumentFile
import com.unrespirolector.reader.reader.engine.BookFormatRegistry
import com.unrespirolector.reader.reader.engine.SupportedBookFormat
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.withContext
import java.io.File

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
        if (uri.scheme == "file") return
        try {
            context.contentResolver.takePersistableUriPermission(
                uri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION
            )
        } catch (_: SecurityException) {
            // Algunos proveedores temporales no admiten persistencia; se maneja sin fallo crítico
        }
    }

    fun resolveFileNameAndSize(uri: Uri): Pair<String, Long> {
        if (uri.scheme == "file") {
            val file = uri.path?.let(::File)
            return (file?.name ?: "libro") to (file?.length() ?: 0L)
        }
        val doc = DocumentFile.fromSingleUri(context, uri)
        val name = doc?.name ?: uri.lastPathSegment?.substringAfterLast('/') ?: "libro"
        val size = doc?.length() ?: 0L
        return name to size
    }

    fun isUriReadable(uriString: String): Boolean {
        return try {
            val uri = Uri.parse(uriString)
            if (uri.scheme == "file") {
                val path = uri.path ?: return false
                val file = File(path)
                return file.exists() && file.canRead()
            }
            val doc = DocumentFile.fromSingleUri(context, uri)
            if (doc != null && doc.exists() && doc.canRead()) {
                return true
            }
            context.contentResolver.openFileDescriptor(uri, "r")?.use { true } ?: false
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

    suspend fun scanDeviceStorage(
        existingFingerprints: Set<String>,
        onProgress: (scannedCount: Int, foundCount: Int, folderName: String) -> Unit
    ): List<DiscoveredDocument> = withContext(Dispatchers.IO) {
        val rootDir = Environment.getExternalStorageDirectory() ?: return@withContext emptyList()
        if (!rootDir.exists() || !rootDir.canRead()) return@withContext emptyList()

        val found = mutableListOf<DiscoveredDocument>()
        var scanned = 0

        suspend fun walkFileDir(dir: File, prefix: String) {
            currentCoroutineContext().ensureActive()
            val dirLabel = prefix.ifEmpty { dir.name.ifEmpty { "Almacenamiento" } }
            onProgress(scanned, found.size, dirLabel)
            val children = dir.listFiles() ?: return
            for (child in children) {
                currentCoroutineContext().ensureActive()
                val name = child.name
                if (name.startsWith(".")) continue
                val childPath = if (prefix.isEmpty()) name else "$prefix/$name"
                if (child.isDirectory) {
                    if (childPath.equals("Android/data", ignoreCase = true) ||
                        childPath.equals("Android/obb", ignoreCase = true)
                    ) {
                        continue
                    }
                    walkFileDir(child, childPath)
                } else if (child.isFile && child.canRead()) {
                    scanned += 1
                    val inspection = BookFormatRegistry.inspectFileName(name)
                    if (inspection.format != null || inspection.isKnownProprietary) {
                        val size = child.length()
                        val fp = "${name.lowercase()}::$size"
                        found.add(
                            DiscoveredDocument(
                                uri = Uri.fromFile(child),
                                fileName = name,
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
                    if (scanned % 25 == 0 || inspection.format != null) {
                        onProgress(scanned, found.size, dirLabel)
                    }
                }
            }
        }

        try {
            walkFileDir(rootDir, "")
        } catch (ce: CancellationException) {
            throw ce
        }
        found
    }
}
