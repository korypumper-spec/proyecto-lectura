package com.unrespirolector.reader.reader.engine

import android.content.Context
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.text.Html
import android.util.Base64
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.xmlpull.v1.XmlPullParser
import org.xmlpull.v1.XmlPullParserFactory
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.InputStreamReader
import java.nio.charset.StandardCharsets
import java.util.zip.ZipInputStream

class BookParseException(message: String) : Exception(message)

class BookParsers(private val context: Context) {

    suspend fun parseUri(
        uri: Uri,
        fileName: String,
        format: SupportedBookFormat
    ): ParsedBookDocument = withContext(Dispatchers.IO) {
        when (format) {
            SupportedBookFormat.PDF -> parsePdf(uri, fileName)
            SupportedBookFormat.EPUB -> parseEpub(uri, fileName)
            SupportedBookFormat.TXT -> parseTxt(uri, fileName)
            SupportedBookFormat.HTML -> parseHtml(uri, fileName)
            SupportedBookFormat.FB2 -> parseFb2(uri, fileName)
        }
    }

    private fun parsePdf(uri: Uri, fileName: String): ParsedBookDocument {
        val pfd = context.contentResolver.openFileDescriptor(uri, "r")
            ?: throw BookParseException("No se pudo abrir el archivo PDF.")
        pfd.use { descriptor ->
            try {
                val renderer = PdfRenderer(descriptor)
                renderer.use { pdf ->
                    if (pdf.pageCount <= 0) {
                        throw BookParseException("El PDF está vacío.")
                    }
                    val title = fileName.substringBeforeLast('.')
                    return ParsedBookDocument(
                        title = title,
                        author = "Documento PDF",
                        format = SupportedBookFormat.PDF,
                        isFixedLayout = true,
                        chapters = listOf(BookChapter("pdf-1", title, emptyList(), 0, pdf.pageCount)),
                        fullTextLength = pdf.pageCount,
                        pdfPageCount = pdf.pageCount
                    )
                }
            } catch (sec: SecurityException) {
                throw BookParseException("PDF protegido con contraseña o cifrado DRM.")
            } catch (e: BookParseException) {
                throw e
            } catch (_: Exception) {
                throw BookParseException("El archivo PDF está dañado o no es válido.")
            }
        }
    }

    private fun parseEpub(uri: Uri, fileName: String): ParsedBookDocument {
        val entries = mutableMapOf<String, ByteArray>()
        context.contentResolver.openInputStream(uri)?.use { stream ->
            ZipInputStream(stream).use { zis ->
                var entry = zis.nextEntry
                while (entry != null) {
                    if (!entry.isDirectory) {
                        val bos = ByteArrayOutputStream()
                        val buffer = ByteArray(8192)
                        var len: Int
                        while (zis.read(buffer).also { len = it } > 0) {
                            bos.write(buffer, 0, len)
                        }
                        entries[entry.name] = bos.toByteArray()
                    }
                    zis.closeEntry()
                    entry = zis.nextEntry
                }
            }
        } ?: throw BookParseException("No se pudo leer el archivo EPUB.")

        if (entries.isEmpty()) {
            throw BookParseException("El archivo EPUB está vacío o dañado.")
        }

        val encBytes = entries["META-INF/encryption.xml"] ?: entries["META-INF/rights.xml"]
        if (encBytes != null) {
            val encStr = String(encBytes, StandardCharsets.UTF_8)
            if (encStr.contains("EncryptedKey") || encStr.contains("adept")) {
                throw BookParseException("EPUB protegido con DRM. No se admite eludir cifrados.")
            }
        }

        val containerXml = entries["META-INF/container.xml"]
            ?: throw BookParseException("Falta META-INF/container.xml en el EPUB.")

        val opfPath = extractOpfPath(containerXml)
            ?: throw BookParseException("No se localizó el manifiesto OPF.")
        val opfBytes = entries[opfPath]
            ?: throw BookParseException("Manifiesto OPF inaccesible.")

        val opfDir = if (opfPath.contains("/")) opfPath.substringBeforeLast("/") else ""
        val opfMeta = parseOpf(opfBytes)

        val chapters = mutableListOf<BookChapter>()
        var offset = 0
        opfMeta.spineHrefs.forEachIndexed { idx, href ->
            val fullPath = if (opfDir.isEmpty()) href else "$opfDir/$href"
            val htmlBytes = entries[fullPath] ?: return@forEachIndexed
            val sanitized = stripExecutableHtml(String(htmlBytes, StandardCharsets.UTF_8))
            val plain = Html.fromHtml(sanitized, Html.FROM_HTML_MODE_LEGACY).toString()
            val paras = plain.split(Regex("\\n{2,}")).map { it.trim() }.filter { it.isNotEmpty() }
            if (paras.isNotEmpty()) {
                val len = paras.sumOf { it.length + 1 }
                chapters.add(
                    BookChapter(
                        id = "ch-${idx + 1}",
                        title = paras.firstOrNull()?.take(70) ?: "Sección ${chapters.size + 1}",
                        paragraphs = paras,
                        startOffset = offset,
                        endOffset = offset + len
                    )
                )
                offset += len
            }
        }

        if (chapters.isEmpty()) {
            throw BookParseException("El EPUB no contiene capítulos legibles.")
        }

        val coverBytes = opfMeta.coverHref?.let { href ->
            val fullPath = if (opfDir.isEmpty()) href else "$opfDir/$href"
            entries[fullPath]
        }

        return ParsedBookDocument(
            title = opfMeta.title.ifBlank { fileName.substringBeforeLast('.') },
            author = opfMeta.author.ifBlank { "Autor desconocido" },
            format = SupportedBookFormat.EPUB,
            isFixedLayout = false,
            chapters = chapters,
            fullTextLength = offset,
            coverBytes = coverBytes
        )
    }

    private fun parseTxt(uri: Uri, fileName: String): ParsedBookDocument {
        val raw = context.contentResolver.openInputStream(uri)?.use { stream ->
            InputStreamReader(stream, StandardCharsets.UTF_8).readText()
        }?.trim() ?: throw BookParseException("No se pudo leer el archivo TXT.")

        if (raw.isEmpty()) throw BookParseException("El archivo TXT está vacío.")

        val paras = raw.replace("\r\n", "\n")
            .split(Regex("\\n{2,}"))
            .map { it.replace("\n", " ").trim() }
            .filter { it.isNotEmpty() }
        val totalLen = paras.sumOf { it.length + 1 }
        val title = fileName.substringBeforeLast('.')

        return ParsedBookDocument(
            title = title,
            author = "Texto plano",
            format = SupportedBookFormat.TXT,
            isFixedLayout = false,
            chapters = listOf(BookChapter("txt-1", title, paras, 0, totalLen)),
            fullTextLength = totalLen
        )
    }

    private fun parseHtml(uri: Uri, fileName: String): ParsedBookDocument {
        val raw = context.contentResolver.openInputStream(uri)?.use { stream ->
            InputStreamReader(stream, StandardCharsets.UTF_8).readText()
        }?.trim() ?: throw BookParseException("No se pudo leer el archivo HTML.")

        if (raw.isEmpty()) throw BookParseException("El archivo HTML está vacío.")

        val sanitized = stripExecutableHtml(raw)
        val plain = Html.fromHtml(sanitized, Html.FROM_HTML_MODE_LEGACY).toString()
        val paras = plain.split(Regex("\\n{2,}")).map { it.trim() }.filter { it.isNotEmpty() }
        if (paras.isEmpty()) throw BookParseException("El HTML no contiene texto legible.")

        val totalLen = paras.sumOf { it.length + 1 }
        val title = fileName.substringBeforeLast('.')
        return ParsedBookDocument(
            title = title,
            author = "Documento HTML",
            format = SupportedBookFormat.HTML,
            isFixedLayout = false,
            chapters = listOf(BookChapter("html-1", title, paras, 0, totalLen)),
            fullTextLength = totalLen
        )
    }

    private fun parseFb2(uri: Uri, fileName: String): ParsedBookDocument {
        val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
            ?: throw BookParseException("No se pudo leer el archivo FB2.")
        if (bytes.isEmpty()) throw BookParseException("El archivo FB2 está vacío.")

        val factory = XmlPullParserFactory.newInstance()
        val parser = factory.newPullParser()
        parser.setInput(ByteArrayInputStream(bytes), "UTF-8")

        var title = ""
        var firstName = ""
        var lastName = ""
        var coverBytes: ByteArray? = null
        val paras = mutableListOf<String>()
        var currentTag = ""

        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT) {
            when (event) {
                XmlPullParser.START_TAG -> currentTag = parser.name
                XmlPullParser.TEXT -> {
                    val txt = parser.text.trim()
                    if (txt.isNotEmpty()) {
                        when (currentTag) {
                            "book-title" -> if (title.isEmpty()) title = txt
                            "first-name" -> if (firstName.isEmpty()) firstName = txt
                            "last-name" -> if (lastName.isEmpty()) lastName = txt
                            "p", "v" -> paras.add(txt)
                            "binary" -> if (coverBytes == null) {
                                runCatching { Base64.decode(txt, Base64.DEFAULT) }
                                    .onSuccess { coverBytes = it }
                            }
                        }
                    }
                }
                XmlPullParser.END_TAG -> currentTag = ""
            }
            event = parser.next()
        }

        if (paras.isEmpty()) throw BookParseException("El archivo FB2 no contiene texto.")
        val totalLen = paras.sumOf { it.length + 1 }
        val resolvedTitle = title.ifBlank { fileName.substringBeforeLast('.') }
        val resolvedAuthor = listOf(firstName, lastName).filter { it.isNotBlank() }.joinToString(" ")
            .ifBlank { "Autor desconocido" }

        return ParsedBookDocument(
            title = resolvedTitle,
            author = resolvedAuthor,
            format = SupportedBookFormat.FB2,
            isFixedLayout = false,
            chapters = listOf(BookChapter("fb2-1", resolvedTitle, paras, 0, totalLen)),
            fullTextLength = totalLen,
            coverBytes = coverBytes
        )
    }

    private fun stripExecutableHtml(html: String): String {
        return html
            .replace(Regex("(?is)<script.*?>.*?</script>"), "")
            .replace(Regex("(?is)<style.*?>.*?</style>"), "")
            .replace(Regex("(?is)<iframe.*?>.*?</iframe>"), "")
    }

    private fun extractOpfPath(containerXml: ByteArray): String? {
        val parser = XmlPullParserFactory.newInstance().newPullParser()
        parser.setInput(ByteArrayInputStream(containerXml), "UTF-8")
        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT) {
            if (event == XmlPullParser.START_TAG && parser.name == "rootfile") {
                return parser.getAttributeValue(null, "full-path")
            }
            event = parser.next()
        }
        return null
    }

    private data class OpfMeta(
        val title: String,
        val author: String,
        val spineHrefs: List<String>,
        val coverHref: String?
    )

    private fun parseOpf(opfBytes: ByteArray): OpfMeta {
        val parser = XmlPullParserFactory.newInstance().apply { isNamespaceAware = true }.newPullParser()
        parser.setInput(ByteArrayInputStream(opfBytes), "UTF-8")

        var title = ""
        var author = ""
        var coverId: String? = null
        var coverHref: String? = null
        val manifest = mutableMapOf<String, String>()
        val spineIds = mutableListOf<String>()
        var currentTag = ""

        var event = parser.eventType
        while (event != XmlPullParser.END_DOCUMENT) {
            when (event) {
                XmlPullParser.START_TAG -> {
                    currentTag = parser.name
                    when (currentTag) {
                        "meta" -> if (parser.getAttributeValue(null, "name") == "cover") {
                            coverId = parser.getAttributeValue(null, "content")
                        }
                        "item" -> {
                            val id = parser.getAttributeValue(null, "id") ?: ""
                            val href = parser.getAttributeValue(null, "href") ?: ""
                            val props = parser.getAttributeValue(null, "properties") ?: ""
                            if (id.isNotEmpty() && href.isNotEmpty()) {
                                manifest[id] = href
                                if (props.contains("cover-image")) coverHref = href
                            }
                        }
                        "itemref" -> parser.getAttributeValue(null, "idref")?.let { spineIds.add(it) }
                    }
                }
                XmlPullParser.TEXT -> {
                    val text = parser.text.trim()
                    if (text.isNotEmpty()) {
                        if (currentTag == "title" && title.isEmpty()) title = text
                        if (currentTag == "creator" && author.isEmpty()) author = text
                    }
                }
                XmlPullParser.END_TAG -> currentTag = ""
            }
            event = parser.next()
        }

        if (coverHref == null && coverId != null) {
            coverHref = manifest[coverId]
        }

        val spineHrefs = spineIds.mapNotNull { manifest[it] }
        return OpfMeta(title, author, spineHrefs, coverHref)
    }
}
