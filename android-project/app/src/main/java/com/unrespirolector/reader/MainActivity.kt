package com.unrespirolector.reader

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.lifecycle.viewmodel.compose.viewModel
import com.unrespirolector.reader.data.local.dao.BookWithPosition
import com.unrespirolector.reader.data.local.entity.ReadingGoalEntity
import com.unrespirolector.reader.reader.engine.ParsedBookDocument
import com.unrespirolector.reader.ui.screens.AppSection
import com.unrespirolector.reader.ui.screens.FolderScanDialog
import com.unrespirolector.reader.ui.screens.HomeScreen
import com.unrespirolector.reader.ui.screens.LibraryScreen
import com.unrespirolector.reader.ui.screens.MainAppScaffold
import com.unrespirolector.reader.ui.screens.OnboardingDialog
import com.unrespirolector.reader.ui.screens.ReaderScreen
import com.unrespirolector.reader.ui.screens.SettingsScreen
import com.unrespirolector.reader.ui.screens.StatsScreen
import com.unrespirolector.reader.ui.theme.UnRespiroLectorTheme
import com.unrespirolector.reader.viewmodel.ReaderViewModel

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        setContent {
            val vm: ReaderViewModel = viewModel()
            val books by vm.books.collectAsState()
            val dailyStats by vm.dailyStats.collectAsState()
            val goalsState by vm.goals.collectAsState()
            val prefs by vm.preferences.collectAsState()
            val scanState by vm.scanState.collectAsState()

            val goals = goalsState ?: ReadingGoalEntity()
            var currentSection by remember { mutableStateOf(AppSection.HOME) }
            var activeBook by remember { mutableStateOf<Pair<BookWithPosition, Boolean>?>(null) }
            var parsedDoc by remember { mutableStateOf<ParsedBookDocument?>(null) }
            var parseError by remember { mutableStateOf<String?>(null) }

            val openDocumentsLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.OpenMultipleDocuments()
            ) { uris ->
                if (uris.isNotEmpty()) {
                    vm.dismissOnboarding()
                    vm.importManualUris(uris)
                }
            }

            val openFolderLauncher = rememberLauncherForActivityResult(
                contract = ActivityResultContracts.OpenDocumentTree()
            ) { treeUri ->
                if (treeUri != null) {
                    vm.dismissOnboarding()
                    vm.startFolderScan(treeUri)
                }
            }

            val launchFilePicker = {
                openDocumentsLauncher.launch(
                    arrayOf(
                        "application/epub+zip",
                        "application/pdf",
                        "text/plain",
                        "text/html",
                        "application/octet-stream"
                    )
                )
            }

            LaunchedEffect(activeBook) {
                val target = activeBook?.first
                if (target != null) {
                    parsedDoc = null
                    parseError = null
                    vm.openBookDocument(target.book)
                        .onSuccess { parsedDoc = it }
                        .onFailure { parseError = it.message }
                }
            }

            UnRespiroLectorTheme(darkTheme = prefs.appDarkMode) {
                if (!prefs.onboardingSeen && books.isEmpty()) {
                    OnboardingDialog(
                        onPickFiles = launchFilePicker,
                        onPickFolder = { openFolderLauncher.launch(null) },
                        onDismiss = { vm.dismissOnboarding() }
                    )
                }

                FolderScanDialog(
                    scanState = scanState,
                    onCancel = vm::cancelFolderScan,
                    onImportAll = vm::importDiscovered
                )

                val readingTarget = activeBook
                if (readingTarget != null) {
                    ReaderScreen(
                        bookItem = readingTarget.first,
                        document = parsedDoc,
                        errorMessage = parseError,
                        preferences = prefs,
                        startFromBeginning = readingTarget.second,
                        onUpdatePreferences = vm::updatePreferences,
                        onPersistPulse = { sId, sStart, page, total, offset, chTitle, fin, dSec, dPages ->
                            vm.persistReadingPulse(
                                book = readingTarget.first.book,
                                sessionId = sId,
                                sessionStartedAt = sStart,
                                currentPage = page,
                                totalPages = total,
                                anchorOffset = offset,
                                chapterTitle = chTitle,
                                markFinished = fin,
                                deltaSeconds = dSec,
                                deltaUniquePages = dPages
                            )
                        },
                        onBack = { activeBook = null }
                    )
                } else {
                    MainAppScaffold(
                        currentSection = currentSection,
                        onSelectSection = { currentSection = it }
                    ) { innerPadding ->
                        when (currentSection) {
                            AppSection.HOME -> HomeScreen(
                                books = books,
                                dailyStats = dailyStats,
                                onOpenBook = { b, fromStart -> activeBook = b to fromStart },
                                onPickFiles = launchFilePicker,
                                onPickFolder = { openFolderLauncher.launch(null) },
                                onNavigateSettings = { currentSection = AppSection.SETTINGS },
                                modifier = Modifier.padding(innerPadding)
                            )
                            AppSection.LIBRARY -> LibraryScreen(
                                books = books,
                                onOpenBook = { b -> activeBook = b to false },
                                onPickFiles = launchFilePicker,
                                onPickFolder = { openFolderLauncher.launch(null) },
                                onToggleFavorite = { vm.toggleFavorite(it.book) },
                                onDeleteBook = { vm.removeBookFromLibrary(it) },
                                modifier = Modifier.padding(innerPadding)
                            )
                            AppSection.STATS -> StatsScreen(
                                books = books,
                                dailyStats = dailyStats,
                                goals = goals,
                                modifier = Modifier.padding(innerPadding)
                            )
                            AppSection.SETTINGS -> SettingsScreen(
                                preferences = prefs,
                                goals = goals,
                                onUpdatePreferences = vm::updatePreferences,
                                onUpdateGoals = vm::updateGoals,
                                modifier = Modifier.padding(innerPadding)
                            )
                        }
                    }
                }
            }
        }
    }
}
