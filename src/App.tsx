import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, BookMarked, Home, Settings } from 'lucide-react';
import type {
  BookRecord,
  DailyReadingStat,
  MainTab,
  ReaderPreferences,
  ReadingGoals,
  ReadingSession,
} from './types/reader';
import {
  clearAllLocalDatabase,
  DEFAULT_GOALS,
  DEFAULT_PREFERENCES,
  deleteBookFromDb,
  getAllBooks,
  getAllDailyStats,
  getBookFileBuffer,
  getMetaValue,
  incrementDailySessionCount,
  recordReadingPulseTransaction,
  relocateBookFileInDb,
  saveBookWithFile,
  setMetaValue,
  updateBookRecord,
} from './db/localDatabase';
import {
  BookParseError,
  computeBookFingerprint,
  createPublicDomainSampleEpub,
  detectBookFormat,
  parseBookBuffer,
} from './services/bookParser';
import { calculateProgressPercent, getLocalDateKey } from './services/statsCalculator';
import { HomeView } from './components/HomeView';
import { LibraryView } from './components/LibraryView';
import { StatsView } from './components/StatsView';
import { SettingsView } from './components/SettingsView';
import { OnboardingModal } from './components/OnboardingModal';
import { ImportDrawer } from './components/ImportDrawer';
import { ReaderView } from './components/ReaderView';
import { AdBannerSlot } from './components/AdBannerSlot';

export default function App() {
  const [activeTab, setActiveTab] = useState<MainTab>('home');
  const [isReady, setIsReady] = useState(false);
  const [showSplash, setShowSplash] = useState(true);

  const [books, setBooks] = useState<BookRecord[]>([]);
  const [dailyStats, setDailyStats] = useState<DailyReadingStat[]>([]);
  const [preferences, setPreferences] = useState<ReaderPreferences>(DEFAULT_PREFERENCES);
  const [goals, setGoals] = useState<ReadingGoals>(DEFAULT_GOALS);

  const [showOnboarding, setShowOnboarding] = useState(false);
  const [showImportDrawer, setShowImportDrawer] = useState(false);

  const [activeReader, setActiveReader] = useState<{
    book: BookRecord;
    buffer: ArrayBuffer | null;
    fromStart: boolean;
    sessionId: string;
    sessionStartedAt: number;
  } | null>(null);

  const loadInitialState = useCallback(async () => {
    const [loadedBooks, loadedStats, loadedPrefs, loadedGoals, onboardingSeen] =
      await Promise.all([
        getAllBooks(),
        getAllDailyStats(),
        getMetaValue<ReaderPreferences>('preferences', DEFAULT_PREFERENCES),
        getMetaValue<ReadingGoals>('goals', DEFAULT_GOALS),
        getMetaValue<boolean>('onboardingSeen', false),
      ]);

    setBooks(loadedBooks);
    setDailyStats(loadedStats);
    setPreferences({ ...DEFAULT_PREFERENCES, ...loadedPrefs });
    setGoals({ ...DEFAULT_GOALS, ...loadedGoals });
    setShowOnboarding(!onboardingSeen && loadedBooks.length === 0);
    setIsReady(true);
  }, []);

  useEffect(() => {
    loadInitialState();
    const timer = window.setTimeout(() => setShowSplash(false), 650);
    return () => window.clearTimeout(timer);
  }, [loadInitialState]);

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.appDarkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [preferences.appDarkMode]);

  const dismissOnboarding = async () => {
    setShowOnboarding(false);
    await setMetaValue('onboardingSeen', true);
  };

  const handleUpdatePreferences = async (next: ReaderPreferences) => {
    setPreferences(next);
    await setMetaValue('preferences', next);
  };

  const handleUpdateGoals = async (next: ReadingGoals) => {
    setGoals(next);
    await setMetaValue('goals', next);
  };

  const handleImportFiles = async (
    items: { file: File; sourcePath: string; sourceKind: 'manual' | 'scan' | 'sample' }[]
  ): Promise<{ imported: number; skippedDuplicates: number; errors: string[] }> => {
    let imported = 0;
    let skippedDuplicates = 0;
    const errors: string[] = [];
    const currentFingerprints = new Set(books.map((b) => b.fingerprint));
    const newlyAdded: BookRecord[] = [];

    for (const item of items) {
      const detected = detectBookFormat(item.file.name);
      if (detected.format === 'UNSUPPORTED') {
        errors.push(`${item.file.name}: ${detected.unsupportedReason}`);
        continue;
      }

      const fingerprint = computeBookFingerprint(item.file.name, item.file.size);
      if (currentFingerprints.has(fingerprint)) {
        skippedDuplicates += 1;
        continue;
      }

      try {
        const buffer = await item.file.arrayBuffer();
        const { content, coverDataUrl } = await parseBookBuffer(
          buffer,
          item.file.name,
          detected.format
        );

        const estPages = content.isFixedLayout
          ? content.pdfPageCount || 1
          : Math.max(1, Math.ceil(content.fullTextLength / 1500));

        const record: BookRecord = {
          id: crypto.randomUUID(),
          fingerprint,
          title: content.title,
          author: content.author,
          format: detected.format,
          fileSize: item.file.size,
          fileName: item.file.name,
          sourcePath: item.sourcePath,
          sourceKind: item.sourceKind,
          coverDataUrl,
          totalUnits: content.fullTextLength,
          lastPage: 1,
          totalPages: estPages,
          progressPercent: 0,
          normalizedPosition: 0,
          anchorOffset: 0,
          currentChapterTitle: content.chapters[0]?.title,
          isFavorite: false,
          status: 'UNREAD',
          addedAt: Date.now(),
          totalReadingSeconds: 0,
          pagesReadCount: 0,
        };

        await saveBookWithFile(record, buffer);
        currentFingerprints.add(fingerprint);
        newlyAdded.push(record);
        imported += 1;
      } catch (err) {
        if (err instanceof BookParseError) {
          errors.push(`${item.file.name}: ${err.message}`);
        } else {
          errors.push(`${item.file.name}: No se pudo procesar el archivo localmente.`);
        }
      }
    }

    if (newlyAdded.length > 0) {
      setBooks((prev) => [...newlyAdded, ...prev]);
      await setMetaValue('onboardingSeen', true);
      setShowOnboarding(false);
    }

    return { imported, skippedDuplicates, errors };
  };

  const handleLoadSampleBook = async () => {
    const sampleFile = await createPublicDomainSampleEpub();
    const res = await handleImportFiles([
      { file: sampleFile, sourcePath: 'Muestra clásica local', sourceKind: 'sample' },
    ]);
    if (res.imported > 0) {
      const updated = await getAllBooks();
      setBooks(updated);
      const newest = updated.find((b) => b.sourceKind === 'sample');
      if (newest) {
        await handleOpenBook(newest, false);
      }
    }
  };

  const handleOpenBook = async (book: BookRecord, fromStart = false) => {
    const buffer = await getBookFileBuffer(book.id);
    if (!buffer) {
      const flagged = { ...book, hasMissingFile: true };
      await updateBookRecord(flagged);
      setBooks((prev) => prev.map((b) => (b.id === book.id ? flagged : b)));
    }

    const now = Date.now();
    const updatedBook: BookRecord = {
      ...book,
      lastOpenedAt: now,
      startedAt: book.startedAt || now,
      status: book.status === 'UNREAD' ? 'READING' : book.status,
      ...(fromStart
        ? { lastPage: 1, anchorOffset: 0, progressPercent: 0, normalizedPosition: 0 }
        : {}),
    };

    await updateBookRecord(updatedBook);
    const todayKey = getLocalDateKey();
    await incrementDailySessionCount(todayKey, updatedBook.id);
    const refreshedStats = await getAllDailyStats();
    setDailyStats(refreshedStats);
    setBooks((prev) => prev.map((b) => (b.id === book.id ? updatedBook : b)));

    setActiveReader({
      book: updatedBook,
      buffer,
      fromStart,
      sessionId: crypto.randomUUID(),
      sessionStartedAt: now,
    });
  };

  const handlePersistProgress = useCallback(
    async (payload: {
      bookId: string;
      lastPage: number;
      totalPages: number;
      anchorOffset: number;
      currentChapterTitle?: string;
      markFinished?: boolean;
      deltaSeconds: number;
      deltaUniquePages: number;
    }) => {
      const target = books.find((b) => b.id === payload.bookId);
      if (!target) return;

      const isNowFinished =
        payload.markFinished ||
        (target.status === 'FINISHED' && payload.lastPage >= payload.totalPages);

      const pct = isNowFinished
        ? 100
        : calculateProgressPercent(payload.lastPage, payload.totalPages);

      const updatedBook: BookRecord = {
        ...target,
        lastPage: payload.lastPage,
        totalPages: payload.totalPages,
        anchorOffset: payload.anchorOffset,
        currentChapterTitle: payload.currentChapterTitle || target.currentChapterTitle,
        progressPercent: pct,
        normalizedPosition: pct / 100,
        lastOpenedAt: Date.now(),
        startedAt: target.startedAt || Date.now(),
        status: isNowFinished ? 'FINISHED' : 'READING',
        finishedAt: isNowFinished ? target.finishedAt || Date.now() : target.finishedAt,
        totalReadingSeconds: target.totalReadingSeconds + payload.deltaSeconds,
        pagesReadCount: target.pagesReadCount + payload.deltaUniquePages,
      };

      const todayKey = getLocalDateKey();
      const session: ReadingSession = {
        id: activeReader?.sessionId || crypto.randomUUID(),
        bookId: updatedBook.id,
        dateKey: todayKey,
        startedAt: activeReader?.sessionStartedAt || Date.now(),
        endedAt: Date.now(),
        durationSeconds: payload.deltaSeconds,
        pagesRead: payload.deltaUniquePages,
      };

      const updatedDaily = await recordReadingPulseTransaction({
        book: updatedBook,
        session,
        deltaSeconds: payload.deltaSeconds,
        deltaPages: payload.deltaUniquePages,
      });

      setBooks((prev) => prev.map((b) => (b.id === updatedBook.id ? updatedBook : b)));
      setDailyStats((prev) => {
        const exists = prev.some((d) => d.dateKey === updatedDaily.dateKey);
        return exists
          ? prev.map((d) => (d.dateKey === updatedDaily.dateKey ? updatedDaily : d))
          : [...prev, updatedDaily];
      });
    },
    [books, activeReader?.sessionId, activeReader?.sessionStartedAt]
  );

  const handleToggleFavorite = async (book: BookRecord) => {
    const updated = { ...book, isFavorite: !book.isFavorite };
    await updateBookRecord(updated);
    setBooks((prev) => prev.map((b) => (b.id === book.id ? updated : b)));
  };

  const handleMarkFinished = async (book: BookRecord) => {
    const updated: BookRecord = {
      ...book,
      status: 'FINISHED',
      progressPercent: 100,
      normalizedPosition: 1,
      lastPage: book.totalPages,
      finishedAt: book.finishedAt || Date.now(),
    };
    await updateBookRecord(updated);
    setBooks((prev) => prev.map((b) => (b.id === book.id ? updated : b)));
  };

  const handleDeleteBook = async (book: BookRecord) => {
    await deleteBookFromDb(book.id);
    setBooks((prev) => prev.filter((b) => b.id !== book.id));
  };

  const handleRelocateBookFile = async (book: BookRecord, file: File) => {
    const buffer = await file.arrayBuffer();
    await relocateBookFileInDb(book, buffer);
    setBooks((prev) =>
      prev.map((b) => (b.id === book.id ? { ...b, hasMissingFile: false } : b))
    );
  };

  const handleClearAllData = async () => {
    await clearAllLocalDatabase();
    setBooks([]);
    setDailyStats([]);
    setPreferences(DEFAULT_PREFERENCES);
    setGoals(DEFAULT_GOALS);
    setShowOnboarding(true);
  };

  if (!isReady || showSplash) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-5 bg-[#F6F3EB] dark:bg-[#151514] text-[#252525] dark:text-[#ECE9E0] p-6 text-center">
        <img
          src="/assets/aistudio/Reto_de_lectura_en_jard_n_zen_d62d6116.png"
          alt="Un Respiro Lector"
          referrerPolicy="no-referrer"
          className="w-36 h-36 sm:w-44 sm:h-44 rounded-3xl object-cover shadow-lg border border-[#E4E1D8] dark:border-[#2C2C29]"
        />
        <div className="space-y-1">
          <h1 className="text-2xl font-serif-reader font-semibold tracking-tight">
            Un Respiro Lector
          </h1>
          <p className="text-xs text-[#8A8A8A] dark:text-[#9B988F]">
            Lectura consciente, local y sin conexión
          </p>
        </div>
        <div className="flex items-center gap-2.5 text-xs text-[#5C6B55] dark:text-[#8CA382]">
          <div className="w-4 h-4 rounded-full border-2 border-current border-t-transparent animate-spin" />
          <span>Cargando biblioteca local...</span>
        </div>
      </div>
    );
  }

  const navItems: { id: MainTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { id: 'home', label: 'Inicio', icon: Home },
    { id: 'library', label: 'Biblioteca', icon: BookMarked },
    { id: 'stats', label: 'Estadísticas', icon: BarChart3 },
    { id: 'settings', label: 'Ajustes', icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-[#F6F3EB] dark:bg-[#151514] text-[#252525] dark:text-[#ECE9E0] transition-colors duration-200">
      <div className="max-w-7xl mx-auto flex flex-col lg:flex-row min-h-screen">
        {/* Mobile & Tablet Non-Overlapping Top-Left Brand Bar */}
        <div className="lg:hidden flex items-center justify-between gap-3 px-4 pt-3.5 pb-2.5 border-b border-[#E4E1D8] dark:border-[#2C2C29]">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/assets/aistudio/Reto_de_lectura_en_jard_n_zen_d62d6116.png"
              alt="Logo Un Respiro Lector"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-xl object-cover shrink-0 border border-[#E4E1D8] dark:border-[#2C2C29]"
            />
            <span className="text-base font-serif-reader font-semibold tracking-tight truncate">
              Un Respiro Lector
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowImportDrawer(true)}
            className="min-h-[38px] px-3 rounded-lg bg-[#5C6B55] text-white text-xs font-medium shrink-0 cursor-pointer"
          >
            Agregar libro
          </button>
        </div>

        {/* Desktop Persistent Side Navigation with Top-Left Logo */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-[#E4E1D8] dark:border-[#2C2C29] p-5 justify-between sticky top-0 h-screen">
          <div className="space-y-8">
            <div className="flex items-center gap-3 px-1">
              <img
                src="/assets/aistudio/Reto_de_lectura_en_jard_n_zen_d62d6116.png"
                alt="Logo Un Respiro Lector"
                referrerPolicy="no-referrer"
                className="w-11 h-11 rounded-xl object-cover shrink-0 border border-[#E4E1D8] dark:border-[#2C2C29]"
              />
              <div className="min-w-0">
                <div className="text-base font-serif-reader font-semibold tracking-tight truncate">
                  Un Respiro Lector
                </div>
                <div className="text-[11px] text-[#8A8A8A] dark:text-[#9B988F] truncate">
                  Biblioteca local
                </div>
              </div>
            </div>

            <nav className="space-y-1" aria-label="Navegación principal">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-sm font-medium transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#5C6B55] text-white'
                        : 'text-[#252525]/80 dark:text-[#ECE9E0]/80 hover:bg-[#EFECE3] dark:hover:bg-[#1E1E1C]'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="px-2 text-[11px] text-[#8A8A8A] dark:text-[#9B988F] leading-relaxed">
            Almacenamiento exclusivamente local en el dispositivo.
          </div>
        </aside>

        {/* Main Scrollable Content */}
        <main className="flex-1 min-w-0 px-4 sm:px-8 pt-5 sm:pt-7 pb-14 lg:pb-16">
          {activeTab === 'home' && (
            <HomeView
              books={books}
              dailyStats={dailyStats}
              goals={goals}
              onOpenBook={handleOpenBook}
              onOpenImport={() => setShowImportDrawer(true)}
              onNavigateTab={setActiveTab}
              onLoadSampleBook={handleLoadSampleBook}
            />
          )}

          {activeTab === 'library' && (
            <LibraryView
              books={books}
              onOpenBook={handleOpenBook}
              onToggleFavorite={handleToggleFavorite}
              onMarkFinished={handleMarkFinished}
              onDeleteBook={handleDeleteBook}
              onRelocateBookFile={handleRelocateBookFile}
              onOpenImport={() => setShowImportDrawer(true)}
            />
          )}

          {activeTab === 'stats' && (
            <StatsView
              books={books}
              dailyStats={dailyStats}
              goals={goals}
              onEditGoals={() => setActiveTab('settings')}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              preferences={preferences}
              goals={goals}
              books={books}
              dailyStats={dailyStats}
              onUpdatePreferences={handleUpdatePreferences}
              onUpdateGoals={handleUpdateGoals}
              onClearAllData={handleClearAllData}
            />
          )}
        </main>
      </div>

      {/* Dedicated Bottom Ad / Announcement Space */}
      <AdBannerSlot
        visible={preferences.showAdBanner !== false && !activeReader}
        onDismiss={() =>
          handleUpdatePreferences({
            ...preferences,
            showAdBanner: false,
          })
        }
      />

      {/* Mobile Bottom Navigation Bar (4 sections, <= 15% combined sticky height, >= 44px touch targets) */}
      <nav
        aria-label="Barra inferior"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-14 bg-[#F6F3EB]/95 dark:bg-[#151514]/95 backdrop-blur-md border-t border-[#E4E1D8] dark:border-[#2C2C29] grid grid-cols-4 items-center px-2"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-xl cursor-pointer ${
                active
                  ? 'text-[#5C6B55] dark:text-[#8CA382] font-semibold'
                  : 'text-[#8A8A8A] dark:text-[#9B988F]'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[11px] tracking-tight">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals & Immersive Reader */}
      <OnboardingModal
        isOpen={showOnboarding}
        onImportManual={() => {
          dismissOnboarding();
          setShowImportDrawer(true);
        }}
        onScanFolder={() => {
          dismissOnboarding();
          setShowImportDrawer(true);
        }}
        onLoadSampleBook={async () => {
          await dismissOnboarding();
          await handleLoadSampleBook();
        }}
        onDismiss={dismissOnboarding}
      />

      <ImportDrawer
        isOpen={showImportDrawer}
        onClose={() => setShowImportDrawer(false)}
        existingBooks={books}
        onImportFiles={handleImportFiles}
      />

      {activeReader && (
        <ReaderView
          book={activeReader.book}
          fileBuffer={activeReader.buffer}
          preferences={preferences}
          startFromBeginning={activeReader.fromStart}
          onUpdatePreferences={handleUpdatePreferences}
          onPersistProgress={handlePersistProgress}
          onClose={() => setActiveReader(null)}
        />
      )}
    </div>
  );
}
