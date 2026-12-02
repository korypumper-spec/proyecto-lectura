package com.unrespirolector.reader.reader.engine

import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint

data class ReflowPage(
    val pageNumber: Int,
    val chapterTitle: String,
    val text: String,
    val startOffset: Int,
    val endOffset: Int
)

object ReflowPaginator {

    /**
     * Pagina el texto usando StaticLayout real según ancho, alto, tamaño de fuente e interlineado,
     * preservando los offsets exactos para mantener la posición relativa si cambia la configuración.
     */
    fun paginate(
        document: ParsedBookDocument,
        availableWidthPx: Int,
        availableHeightPx: Int,
        textSizePx: Float,
        lineSpacingMultiplier: Float
    ): List<ReflowPage> {
        if (document.isFixedLayout || availableWidthPx <= 0 || availableHeightPx <= 0) {
            return emptyList()
        }

        val paint = TextPaint().apply {
            textSize = textSizePx
            isAntiAlias = true
        }

        val pages = mutableListOf<ReflowPage>()
        var runningOffset = 0

        for (chapter in document.chapters) {
            val chapterText = chapter.paragraphs.joinToString("\n\n")
            if (chapterText.isBlank()) continue

            val layout = StaticLayout.Builder
                .obtain(chapterText, 0, chapterText.length, paint, availableWidthPx)
                .setAlignment(Layout.Alignment.ALIGN_NORMAL)
                .setLineSpacing(0f, lineSpacingMultiplier)
                .setIncludePad(false)
                .build()

            var startLine = 0
            while (startLine < layout.lineCount) {
                val pageTop = layout.getLineTop(startLine)
                var endLine = startLine
                while (endLine < layout.lineCount &&
                    layout.getLineBottom(endLine) - pageTop <= availableHeightPx
                ) {
                    endLine += 1
                }
                if (endLine == startLine) endLine = startLine + 1

                val charStart = layout.getLineStart(startLine)
                val charEnd = layout.getLineEnd(endLine - 1)
                val pageSlice = chapterText.substring(charStart, charEnd).trim()

                if (pageSlice.isNotEmpty()) {
                    pages.add(
                        ReflowPage(
                            pageNumber = pages.size + 1,
                            chapterTitle = chapter.title,
                            text = pageSlice,
                            startOffset = runningOffset + charStart,
                            endOffset = runningOffset + charEnd
                        )
                    )
                }
                startLine = endLine
            }
            runningOffset += chapterText.length + 1
        }

        return pages
    }

    fun findPageForOffset(pages: List<ReflowPage>, offset: Int): Int {
        if (pages.isEmpty() || offset <= 0) return 1
        return pages.firstOrNull { offset in it.startOffset..it.endOffset }?.pageNumber
            ?: pages.last().pageNumber
    }
}
