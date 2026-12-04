package com.unrespirolector.reader.viewmodel

import android.app.Application
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.unrespirolector.reader.data.files.BookImportManager
import com.unrespirolector.reader.data.files.DiscoveredDocument
import com.unrespirolector.reader.data.local.AppDatabase
import com.unrespirolector.reader.data.local.dao.BookWithPosition
import com.unrespirolector.reader.data.local.entity.BookEntity
import com.unrespirolector.reader.data.local.entity.DailyStatEntity
import com.unrespirolector.reader.data.local.entity.ReadingGoalEntity
import com.unrespirolector.reader.data.local.entity.ReadingPositionEntity
import com.unrespirolector.reader.data.local.entity.ReadingSessionEntity
import com.unrespirolector.reader.data.preferences.ReaderPreferences
import com.unrespirolector.reader.data.preferences.ReaderPreferencesRepository
import com.unrespirolector.reader.domain.stats.ReadingStatsCalculator
import com.unrespirolector.reader.reader.engine.BookFormatRegistry
import com.unrespirolector.reader.reader.engine.BookParseException
import com.unrespirolector.reader.reader.engine.BookParsers
import com.unrespirolector.reader.reader.engine.ParsedBookDocument
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import java.io.File
import java.util.UUID

class ReaderViewModel(application: Application) : AndroidViewModel(application) {

    private val db = AppDatabase.getInstance(application)
    private val dao = db.readerDao()
    private val prefsRepo = ReaderPreferencesRepository(application)
    private val importManager = BookImportManager(application)
    private val parsers = BookParsers(application)

    val books: StateFlow<List<BookWithPosition>> = dao.observeAllBooksWithPosition()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val dailyStats: StateFlow<List<DailyStatEntity>> = dao.observeAllDailyStats()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), emptyList())

    val goals: StateFlow<ReadingGoalEntity?> = dao.observeGoals()
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ReadingGoalEntity())

    val preferences: StateFlow<ReaderPreferences> = prefsRepo.preferencesFlow
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), ReaderPreferences())

    private val _scanState = MutableStateFlow<ScanUiState>(ScanUiState.Idle)
    val scanState: StateFlow<ScanUiState> = _scanState.asStateFlow()

    private val _importMessage = MutableStateFlow<String?>(null)
    val importMessage: StateFlow<String?> = _importMessage.asStateFlow()

    private var scanJob: Job? = null

    sealed interface ScanUiState {
        data object Idle : ScanUiState
        data class Scanning(val scanned: Int, val found: Int, val folder: String) : ScanUiState
        data class Results(val items: List<DiscoveredDocument>) : ScanUiState
    }

    fun dismissOnboarding() {
        viewModelScope.launch {
            prefsRepo.update { it.copy(onboardingSeen = true) }
        }
    }

    fun updatePreferences(transform: (ReaderPreferences) -> ReaderPreferences) {
        viewModelScope.launch { prefsRepo.update(transform) }
    }

    fun updateGoals(nextGoals: ReadingGoalEntity) {
        viewModelScope.launch { dao.upsertGoals(nextGoals) }
    }

    fun importManualUris(uris: List<Uri>) {
        viewModelScope.launch {
            val existingFingerprints = dao.getAllFingerprints().toMutableSet()
            var imported = 0
            var duplicates = 0
            val errors = mutableListOf<String>()

            for (uri in uris) {
                importManager.takePersistableReadPermission(uri)
                val (fileName, size) = importManager.resolveFileNameAndSize(uri)
                val inspection = BookFormatRegistry.inspectFileName(fileName)

                if (inspection.format == null) {
                    errors.add("$fileName: ${inspection.unsupportedReason}")
                    continue
                }

                val fp = "${fileName.lowercase()}::$size"
                if (existingFingerprints.contains(fp)) {
                    duplicates += 1
                    continue
                }

                try {
                    val parsed = parsers.parseUri(uri, fileName, inspection.format)
                    val bookId = UUID.randomUUID().toString()
                    val coverPath = parsed.coverBytes?.let { saveCoverLocally(bookId, it) }
                    val estTotalPages = if (parsed.isFixedLayout) {
                        parsed.pdfPageCount
                    } else {
                        (parsed.fullTextLength / 1500).coerceAtLeast(1)
                    }

                    val book = BookEntity(
                        id = bookId,
                        fingerprint = fp,
                        documentUri = uri.toString(),
                        fileName = fileName,
                        title = parsed.title,
                        author = parsed.author,
                        format = inspection.format.name,
                        fileSizeBytes = size,
                        coverCachePath = coverPath,
                        sourceKind = "manual",
                        totalUnits = parsed.fullTextLength,
                        addedAt = System.currentTimeMillis()
                    )
                    val position = ReadingPositionEntity(
                        bookId = bookId,
                        currentPage = 1,
                        totalPages = estTotalPages,
                        anchorOffset = 0,
                        progressPercent = 0f,
                        currentChapterTitle = parsed.chapters.firstOrNull()?.title ?: parsed.title,
                        updatedAt = System.currentTimeMillis()
                    )
                    dao.insertBookWithInitialPosition(book, position)
                    existingFingerprints.add(fp)
                    imported += 1
                } catch (e: BookParseException) {
                    errors.add("$fileName: ${e.message}")
                } catch (_: Exception) {
                    errors.add("$fileName: No se pudo abrir el documento.")
                }
            }

            _importMessage.value = buildString {
                if (imported > 0) append("Importados $imported libro(s). ")
                if (duplicates > 0) append("Omitidos $duplicates duplicado(s). ")
                if (errors.isNotEmpty()) append(errors.joinToString(" "))
            }.ifBlank { null }
        }
    }

    fun startFolderScan(treeUri: Uri) {
        scanJob?.cancel()
        scanJob = viewModelScope.launch {
            val fps = dao.getAllFingerprints().toSet()
            val results = importManager.scanFolderTree(treeUri, fps) { scanned, found, folder ->
                _scanState.value = ScanUiState.Scanning(scanned, found, folder)
            }
            _scanState.value = ScanUiState.Results(results)
        }
    }

    fun startDeviceStorageScan() {
        scanJob?.cancel()
        scanJob = viewModelScope.launch {
            val fps = dao.getAllFingerprints().toSet()
            val results = importManager.scanDeviceStorage(fps) { scanned, found, folder ->
                _scanState.value = ScanUiState.Scanning(scanned, found, folder)
            }
            _scanState.value = ScanUiState.Results(results)
        }
    }

    fun cancelFolderScan() {
        scanJob?.cancel()
        _scanState.value = ScanUiState.Idle
    }

    fun importDiscovered(items: List<DiscoveredDocument>) {
        importManualUris(items.filter { !it.isDuplicate && it.format != null }.map { it.uri })
        _scanState.value = ScanUiState.Idle
    }

    suspend fun openBookDocument(book: BookEntity): Result<ParsedBookDocument> {
        if (!importManager.isUriReadable(book.documentUri)) {
            dao.updateBook(book.copy(isFileMissing = true))
            return Result.failure(BookParseException("El archivo original fue movido o eliminado. Relocalízalo desde la ficha del libro."))
        }
        val inspection = BookFormatRegistry.inspectFileName(book.fileName)
        val format = inspection.format
            ?: return Result.failure(BookParseException("Formato no compatible."))
        return runCatching {
            parsers.parseUri(Uri.parse(book.documentUri), book.fileName, format)
        }
    }

    fun persistReadingPulse(
        book: BookEntity,
        sessionId: String,
        sessionStartedAt: Long,
        currentPage: Int,
        totalPages: Int,
        anchorOffset: Int,
        chapterTitle: String,
        markFinished: Boolean,
        deltaSeconds: Long,
        deltaUniquePages: Int
    ) {
        viewModelScope.launch {
            val now = System.currentTimeMillis()
            val finished = markFinished || (book.status == "FINISHED" && currentPage >= totalPages)
            val pct = if (finished) 100f else ReadingStatsCalculator.calculateProgressPercent(currentPage, totalPages)

            val updatedBook = book.copy(
                status = if (finished) "FINISHED" else "READING",
                lastOpenedAt = now,
                startedAt = book.startedAt ?: now,
                finishedAt = if (finished) (book.finishedAt ?: now) else book.finishedAt,
                totalReadingSeconds = book.totalReadingSeconds + deltaSeconds,
                pagesReadCount = book.pagesReadCount + deltaUniquePages
            )

            val position = ReadingPositionEntity(
                bookId = book.id,
                currentPage = currentPage,
                totalPages = totalPages,
                anchorOffset = anchorOffset,
                progressPercent = pct,
                currentChapterTitle = chapterTitle,
                updatedAt = now
            )

            val session = ReadingSessionEntity(
                id = sessionId,
                bookId = book.id,
                dateKey = ReadingStatsCalculator.todayKey(),
                startedAt = sessionStartedAt,
                endedAt = now,
                durationSeconds = deltaSeconds,
                uniquePagesRead = deltaUniquePages
            )

            dao.recordReadingPulse(updatedBook, position, session, deltaSeconds, deltaUniquePages)
        }
    }

    fun toggleFavorite(book: BookEntity) {
        viewModelScope.launch {
            dao.updateBook(book.copy(isFavorite = !book.isFavorite))
        }
    }

    fun removeBookFromLibrary(bookId: String) {
        viewModelScope.launch {
            dao.deleteBookById(bookId)
        }
    }

    private fun saveCoverLocally(bookId: String, bytes: ByteArray): String {
        val dir = File(getApplication<Application>().filesDir, "covers").apply { mkdirs() }
        val file = File(dir, "$bookId.jpg")
        file.writeBytes(bytes)
        return file.absolutePath
    }
}
