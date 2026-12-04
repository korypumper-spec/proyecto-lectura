import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Flame,
  Plus,
  RotateCcw,
  Settings,
  User,
} from 'lucide-react';
import type { BookRecord, DailyReadingStat, ReadingGoals } from '../types/reader';
import {
  calculateStreaks,
  computeGoalsProgress,
  estimateRemainingTimeSeconds,
  formatDurationCompact,
  getLocalDateKey,
  summarizePeriodStats,
} from '../services/statsCalculator';
import { BookCover } from './BookCover';

interface HomeViewProps {
  books: BookRecord[];
  dailyStats: DailyReadingStat[];
  goals: ReadingGoals;
  onOpenBook: (book: BookRecord, fromStart?: boolean) => void;
  onOpenImport: () => void;
  onNavigateTab: (tab: 'home' | 'library' | 'stats' | 'settings') => void;
  onLoadSampleBook: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  books,
  dailyStats,
  goals,
  onOpenBook,
  onOpenImport,
  onNavigateTab,
  onLoadSampleBook,
}) => {
  const [clockText, setClockText] = useState(() =>
    new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setClockText(
        new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
      );
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const todayKey = getLocalDateKey();
  const sortedRecent = [...books].sort(
    (a, b) => (b.lastOpenedAt || b.addedAt) - (a.lastOpenedAt || a.addedAt)
  );
  const currentBook =
    sortedRecent.find((b) => b.status === 'READING') || sortedRecent[0] || null;

  const recentShelf = sortedRecent
    .filter((b) => (currentBook ? b.id !== currentBook.id : true))
    .slice(0, 6);

  const { currentStreak } = calculateStreaks(dailyStats, todayKey);
  const weekSummary = summarizePeriodStats(dailyStats, 'week', todayKey);
  const allSummary = summarizePeriodStats(dailyStats, 'all', todayKey);
  const goalsProgress = computeGoalsProgress(books, dailyStats, goals, todayKey);
  const finishedBooksCount = books.filter((b) => b.status === 'FINISHED').length;

  const remainingSeconds = currentBook
    ? estimateRemainingTimeSeconds(currentBook, allSummary.pagesPerHour)
    : null;

  const maxWeekMinutes = Math.max(10, ...weekSummary.chartSeries.map((d) => d.minutes));

  return (
    <div className="space-y-8 pb-24 lg:pb-12">
      {/* Top Bar inspired by Kindle clean header */}
      <header className="flex items-center justify-between gap-4 pb-4 border-b border-[#E4E1D8] dark:border-[#2C2C29]">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-serif-reader font-semibold tracking-tight truncate">
            Inicio
          </h1>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <span
            aria-label="Hora del dispositivo"
            className="text-xs sm:text-sm font-mono-tabular text-[#8A8A8A] dark:text-[#9B988F] px-2"
          >
            {clockText}
          </span>

          <button
            type="button"
            onClick={() => onNavigateTab('stats')}
            title="Actividad de lectura"
            className="min-h-[40px] px-2.5 py-1.5 rounded-lg bg-[#EFECE3] dark:bg-[#22221F] border border-[#E4E1D8] dark:border-[#2C2C29] flex items-center gap-1.5 text-xs font-medium tabular-nums cursor-pointer hover:border-[#5C6B55]"
          >
            <Flame
              className={`w-3.5 h-3.5 ${
                currentStreak > 0
                  ? 'text-[#5C6B55] dark:text-[#8CA382]'
                  : 'text-[#8A8A8A]'
              }`}
            />
            <span>{currentStreak} d</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('stats')}
            aria-label="Perfil y metas de lectura"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-[#EFECE3] dark:hover:bg-[#22221F] cursor-pointer"
          >
            <User className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('settings')}
            aria-label="Abrir configuración"
            className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-[#EFECE3] dark:hover:bg-[#22221F] cursor-pointer"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Brand Identity & Zen Reading Screen Showcase */}
      <section className="rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-4 sm:p-5 flex items-center gap-4 sm:gap-5">
        <img
          src="/assets/aistudio/Reto_de_lectura_en_jard_n_zen_d62d6116.png"
          alt="Reto Lectura Conciente — Un Respiro Lector"
          referrerPolicy="no-referrer"
          className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover shrink-0 border border-[#E4E1D8] dark:border-[#2C2C29] shadow-xs"
        />
        <div className="min-w-0 flex-1 space-y-1">
          <h2 className="text-base sm:text-lg font-serif-reader font-semibold text-[#252525] dark:text-[#ECE9E0]">
            Reto Lectura Conciente
          </h2>
          <p className="text-xs sm:text-sm text-[#8A8A8A] dark:text-[#9B988F] leading-relaxed">
            Aprende, reflexiona y avanza a tu ritmo con tus libros guardados localmente en tu
            dispositivo.
          </p>
        </div>
      </section>

      {/* Main Focal Anchor: Current Book Hero */}
      <section aria-labelledby="current-book-heading">
        <div className="flex items-center justify-between mb-3">
          <h2
            id="current-book-heading"
            className="text-sm font-medium text-[#8A8A8A] dark:text-[#9B988F]"
          >
            Lectura actual
          </h2>
          <button
            type="button"
            onClick={onOpenImport}
            className="text-xs font-medium text-[#5C6B55] dark:text-[#8CA382] hover:underline flex items-center gap-1 cursor-pointer min-h-[36px] px-2"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Agregar libro</span>
          </button>
        </div>

        {currentBook ? (
          <div className="rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-5 sm:p-7">
            <div className="flex flex-col sm:flex-row gap-6 items-start sm:items-stretch">
              <button
                type="button"
                onClick={() => onOpenBook(currentBook, false)}
                className="w-32 sm:w-40 aspect-[2/3] shrink-0 cursor-pointer transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-[#5C6B55]"
              >
                <BookCover
                  title={currentBook.title}
                  author={currentBook.author}
                  format={currentBook.format}
                  coverDataUrl={currentBook.coverDataUrl}
                  className="w-full h-full"
                />
              </button>

              <div className="flex-1 min-w-0 flex flex-col justify-between w-full">
                <div>
                  <div className="text-xs text-[#8A8A8A] dark:text-[#9B988F] mb-1.5">
                    {currentBook.format} ·{' '}
                    {currentBook.status === 'FINISHED'
                      ? 'Terminado'
                      : currentBook.lastOpenedAt
                      ? 'En progreso'
                      : 'Listo para empezar'}
                  </div>

                  <h3 className="text-xl sm:text-2xl font-serif-reader font-semibold leading-snug text-[#252525] dark:text-[#ECE9E0] break-words">
                    {currentBook.title}
                  </h3>
                  <p className="text-sm text-[#8A8A8A] dark:text-[#9B988F] mt-1">
                    {currentBook.author}
                  </p>

                  {/* Progress readout */}
                  <div className="mt-5 space-y-2">
                    <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs sm:text-sm tabular-nums">
                      <span className="font-medium text-[#252525] dark:text-[#ECE9E0]">
                        Página {currentBook.lastPage} de {currentBook.totalPages} —{' '}
                        {currentBook.progressPercent.toFixed(1)}% leído
                      </span>
                      {remainingSeconds !== null && remainingSeconds > 0 && (
                        <span className="text-xs text-[#8A8A8A] dark:text-[#9B988F]">
                          Aprox. {formatDurationCompact(remainingSeconds)} restantes
                        </span>
                      )}
                    </div>

                    <div className="w-full h-2 rounded-full bg-[#E4E1D8] dark:bg-[#2F2F2B] overflow-hidden">
                      <div
                        className="h-full bg-[#5C6B55] dark:bg-[#7D9174] rounded-full transition-all duration-300"
                        style={{ width: `${Math.min(100, currentBook.progressPercent)}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenBook(currentBook, false)}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#5C6B55] hover:bg-[#4E5C48] text-white text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>
                      {currentBook.lastPage > 1 ? 'Continuar leyendo' : 'Comenzar a leer'}
                    </span>
                  </button>

                  {currentBook.lastPage > 1 && (
                    <button
                      type="button"
                      onClick={() => onOpenBook(currentBook, true)}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl bg-transparent hover:bg-black/5 dark:hover:bg-white/5 border border-[#E4E1D8] dark:border-[#353530] text-sm font-medium flex items-center gap-2 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Desde el principio</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="space-y-2 max-w-xl">
              <h3 className="text-lg font-serif-reader font-semibold">
                Tu mesa de lectura está despejada
              </h3>
              <p className="text-sm text-[#8A8A8A] dark:text-[#9B988F] leading-relaxed">
                Importa un libro en EPUB, PDF, TXT, HTML o FB2 desde tu dispositivo, o abre un
                ejemplar clásico de muestra para probar el paso de página físico.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onOpenImport}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#5C6B55] hover:bg-[#4E5C48] text-white text-sm font-medium cursor-pointer"
              >
                Importar libro
              </button>
              <button
                type="button"
                onClick={onLoadSampleBook}
                className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#E4E1D8] dark:border-[#343430] hover:bg-black/5 dark:hover:bg-white/5 text-sm font-medium cursor-pointer"
              >
                Cargar muestra clásica
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Reading Statistics Summary & Activity Chart */}
      <section aria-labelledby="home-stats-heading" className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 id="home-stats-heading" className="text-base font-semibold">
              Actividad de lectura
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('stats')}
              className="text-xs font-medium text-[#5C6B55] dark:text-[#8CA382] hover:underline cursor-pointer"
            >
              Ver detalle
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-5 border-b border-[#E4E1D8] dark:border-[#2C2C29] tabular-nums">
            <div>
              <div className="text-xs text-[#8A8A8A] dark:text-[#9B988F]">Hoy</div>
              <div className="text-lg font-semibold mt-0.5">
                {goalsProgress.todayMinutes} min
              </div>
            </div>
            <div>
              <div className="text-xs text-[#8A8A8A] dark:text-[#9B988F]">Páginas hoy</div>
              <div className="text-lg font-semibold mt-0.5">{goalsProgress.todayPages}</div>
            </div>
            <div>
              <div className="text-xs text-[#8A8A8A] dark:text-[#9B988F]">Tiempo total</div>
              <div className="text-lg font-semibold mt-0.5">
                {formatDurationCompact(allSummary.totalSeconds)}
              </div>
            </div>
            <div>
              <div className="text-xs text-[#8A8A8A] dark:text-[#9B988F]">Terminados</div>
              <div className="text-lg font-semibold mt-0.5">{finishedBooksCount}</div>
            </div>
          </div>

          {/* 7-day SVG activity bars */}
          <div className="pt-5">
            <div className="text-xs text-[#8A8A8A] dark:text-[#9B988F] mb-3">
              Últimos 7 días (minutos leídos)
            </div>
            <div className="grid grid-cols-7 gap-2 items-end h-28">
              {weekSummary.chartSeries.map((day) => {
                const heightPct = day.minutes > 0 ? Math.max(10, (day.minutes / maxWeekMinutes) * 100) : 4;
                return (
                  <div key={day.dateKey} className="flex flex-col items-center gap-1.5 h-full justify-end">
                    <span className="text-[11px] font-mono-tabular text-[#8A8A8A]">
                      {day.minutes > 0 ? day.minutes : ''}
                    </span>
                    <div className="w-full max-w-[32px] flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-md transition-all ${
                          day.minutes > 0
                            ? 'bg-[#5C6B55] dark:bg-[#7D9174]'
                            : 'bg-[#E4E1D8] dark:bg-[#2C2C29]'
                        }`}
                        style={{ height: `${heightPct}%` }}
                        title={`${day.label}: ${day.minutes} min · ${day.pages} págs`}
                      />
                    </div>
                    <span className="text-[11px] text-[#8A8A8A]">{day.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Monthly Challenge & Consecutive Streak Card */}
        <div className="lg:col-span-5 rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">Reto y constancia</h2>
            <span className="text-xs text-[#8A8A8A] dark:text-[#9B988F] tabular-nums">
              Racha: {currentStreak} día{currentStreak === 1 ? '' : 's'}
            </span>
          </div>

          <div className="flex items-center gap-5">
            {/* Circular Progress Ring */}
            <div className="relative w-20 h-20 shrink-0">
              <svg viewBox="0 0 80 80" className="w-full h-full -rotate-90">
                <circle
                  cx="40"
                  cy="40"
                  r="33"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="6"
                  className="text-[#E4E1D8] dark:text-[#2E2E2A]"
                />
                <circle
                  cx="40"
                  cy="40"
                  r="33"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeDasharray={2 * Math.PI * 33}
                  strokeDashoffset={
                    2 * Math.PI * 33 * (1 - goalsProgress.monthlyBooksPct / 100)
                  }
                  className="text-[#5C6B55] dark:text-[#7D9174] transition-all duration-500"
                />
              </svg>
              <div className="absolute inset-0 flex items-center justify-center text-sm font-semibold tabular-nums">
                {Math.round(goalsProgress.monthlyBooksPct)}%
              </div>
            </div>

            <div className="space-y-1.5 min-w-0">
              <div className="text-sm font-medium">Reto mensual de libros</div>
              <div className="text-xs text-[#8A8A8A] dark:text-[#9B988F] tabular-nums">
                {goalsProgress.booksFinishedThisMonth} de {goals.monthlyBooksGoal} libros
                completados este mes
              </div>
              {goals.challenge30DaysEnabled && (
                <div className="text-xs text-[#5C6B55] dark:text-[#8CA382] tabular-nums pt-1">
                  Reto 30 días: {goalsProgress.challengeDaysCompleted} / 30 días
                </div>
              )}
            </div>
          </div>

          <div className="space-y-2 pt-2 border-t border-[#E4E1D8] dark:border-[#2C2C29]">
            <div className="flex justify-between text-xs tabular-nums">
              <span className="text-[#8A8A8A]">Meta diaria de lectura</span>
              <span>
                {goalsProgress.todayMinutes} / {goals.dailyMinutesGoal} min
              </span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-[#E4E1D8] dark:bg-[#2E2E2A] overflow-hidden">
              <div
                className="h-full bg-[#5C6B55] dark:bg-[#7D9174] rounded-full"
                style={{ width: `${Math.min(100, goalsProgress.dailyMinutesPct)}%` }}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Recent Library Shelf */}
      <section aria-labelledby="recent-library-heading">
        <div className="flex items-center justify-between mb-3">
          <h2 id="recent-library-heading" className="text-base font-semibold">
            Biblioteca reciente
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTab('library')}
            className="text-xs font-medium text-[#5C6B55] dark:text-[#8CA382] hover:underline cursor-pointer min-h-[36px] px-2"
          >
            Ver toda ({books.length})
          </button>
        </div>

        {recentShelf.length > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
            {recentShelf.map((book) => (
              <button
                key={book.id}
                type="button"
                onClick={() => onOpenBook(book, false)}
                className="group text-left flex flex-col gap-2 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#5C6B55] rounded-xl"
              >
                <div className="w-full aspect-[2/3] transition-transform group-hover:-translate-y-0.5">
                  <BookCover
                    title={book.title}
                    author={book.author}
                    format={book.format}
                    coverDataUrl={book.coverDataUrl}
                    className="w-full h-full"
                  />
                </div>
                <div className="min-w-0 space-y-0.5">
                  <div className="text-sm font-medium leading-tight line-clamp-2 group-hover:text-[#5C6B55] dark:group-hover:text-[#8CA382]">
                    {book.title}
                  </div>
                  <div className="text-xs text-[#8A8A8A] truncate">{book.author}</div>
                  <div className="pt-1 flex items-center gap-2">
                    <div className="flex-1 h-1 rounded-full bg-[#E4E1D8] dark:bg-[#2C2C29] overflow-hidden">
                      <div
                        className="h-full bg-[#5C6B55] dark:bg-[#7D9174]"
                        style={{ width: `${Math.min(100, book.progressPercent)}%` }}
                      />
                    </div>
                    <span className="text-[11px] font-mono-tabular text-[#8A8A8A]">
                      {Math.round(book.progressPercent)}%
                    </span>
                  </div>
                </div>
              </button>
            ))}
          </div>
        ) : (
          <p className="text-sm text-[#8A8A8A] dark:text-[#9B988F]">
            {currentBook
              ? 'Agrega más libros para tener acceso rápido a tus últimas lecturas aquí.'
              : 'Todavía no hay libros en tu estantería reciente.'}
          </p>
        )}
      </section>
    </div>
  );
};
