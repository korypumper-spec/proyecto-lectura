package com.unrespirolector.reader.reader.engine

enum class SupportedBookFormat {
    EPUB,
    PDF,
    TXT,
    HTML,
    FB2
}

data class FormatInspection(
    val format: SupportedBookFormat?,
    val extension: String,
    val isKnownProprietary: Boolean = false,
    val unsupportedReason: String? = null
)

interface FormatEngineAdapter {
    val supportedExtension: String
    fun canRender(): Boolean
}

object BookFormatRegistry {
    private val futureAdapters = mutableMapOf<String, FormatEngineAdapter>()

    fun registerFutureAdapter(adapter: FormatEngineAdapter) {
        futureAdapters[adapter.supportedExtension.lowercase()] = adapter
    }

    fun inspectFileName(fileName: String): FormatInspection {
        val ext = fileName.substringAfterLast('.', "").lowercase()
        return when (ext) {
            "epub" -> FormatInspection(SupportedBookFormat.EPUB, ext)
            "pdf" -> FormatInspection(SupportedBookFormat.PDF, ext)
            "txt" -> FormatInspection(SupportedBookFormat.TXT, ext)
            "html", "htm" -> FormatInspection(SupportedBookFormat.HTML, ext)
            "fb2" -> FormatInspection(SupportedBookFormat.FB2, ext)
            "mobi", "azw", "azw3", "kfx" -> FormatInspection(
                format = null,
                extension = ext,
                isKnownProprietary = true,
                unsupportedReason = "Formato propietario .${ext.uppercase()}: aún no tiene motor integrado o puede contener DRM. Convierte a EPUB o PDF sin DRM."
            )
            else -> FormatInspection(
                format = null,
                extension = ext,
                isKnownProprietary = false,
                unsupportedReason = "Formato no compatible (.${ext}). Admitidos: EPUB, PDF, TXT, HTML y FB2."
            )
        }
    }
}

data class BookChapter(
    val id: String,
    val title: String,
    val paragraphs: List<String>,
    val startOffset: Int,
    val endOffset: Int
)

data class ParsedBookDocument(
    val title: String,
    val author: String,
    val format: SupportedBookFormat,
    val isFixedLayout: Boolean,
    val chapters: List<BookChapter>,
    val fullTextLength: Int,
    val pdfPageCount: Int = 0,
    val coverBytes: ByteArray? = null
)
