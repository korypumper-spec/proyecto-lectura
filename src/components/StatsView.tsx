import React, { useMemo, useState } from 'react';
import type { BookRecord, DailyReadingStat, ReadingGoals } from '../types/reader';
import {
  calculateProgressPercent,
  calculateStreaks,
  computeGoalsProgress,
  formatDurationCompact,
  getLocalDateKey,
  type StatsPeriod,
  summarizePeriodStats,
} from '../services/statsCalculator';

interface StatsViewProps {
  books: BookRecord[];
  dailyStats: DailyReadingStat[];
  goals: ReadingGoals;
  onEditGoals: () => void;
}

const PERIOD_TABS: { id: StatsPeriod; label: string }[] = [
  { id: 'day', label: 'Día' },
  { id: 'week', label: 'Semana' },
  { id: 'month', label: 'Mes' },
  { id: 'all', label: 'Periodo completo' },
];

export const StatsView: React.FC<StatsViewProps> = ({
  books,
  dailyStats,
  goals,
  onEditGoals,
}) => {
  const [period, setPeriod] = useState<StatsPeriod>('week');
  const [chartMetric, setChartMetric] = useState<'minutes' | 'pages'>('minutes');

  const todayKey = getLocalDateKey();

  const summary = useMemo(
    () => summarizePeriodStats(dailyStats, period, todayKey),
    [dailyStats, period, todayKey]
  );

  const allTimeSummary = useMemo(
    () => summarizePeriodStats(dailyStats, 'all', todayKey),
    [dailyStats, todayKey]
  );

  const { currentStreak, maxStreak } = useMemo(
    () => calculateStreaks(dailyStats, todayKey),
    [dailyStats, todayKey]
  );

  const goalsProgress = useMemo(
    () => computeGoalsProgress(books, dailyStats, goals, todayKey),
    [books, dailyStats, goals, todayKey]
  );

  const booksStarted = books.filter((b) => b.status === 'READING' || b.status === 'FINISHED').length;
  const booksFinished = books.filter((b) => b.status === 'FINISHED').length;
  const completedPercent = calculateProgressPercent(booksFinished, Math.max(1, books.length));

  const maxChartVal = Math.max(
    1,
    ...summary.chartSeries.map((c) => (chartMetric === 'minutes' ? c.minutes : c.pages))
  );

  const booksWithActivity = [...books]
    .filter((b) => b.startedAt || b.totalReadingSeconds > 0 || b.pagesReadCount > 0)
    .sort((a, b) => (b.lastOpenedAt || b.addedAt) - (a.lastOpenedAt || a.addedAt));

  return (
    <div className="space-y-8 pb-24 lg:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E4E1D8] dark:border-[#2C2C29]">
        <div>
          <h1 className="text-2xl font-serif-reader font-semibold">Estadísticas de lectura</h1>
          <p className="text-xs text-[#8A8A8A] dark:text-[#9B988F] mt-0.5">
            Datos reales medidos únicamente durante lectura activa en pantalla
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] overflow-x-auto">
          {PERIOD_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setPeriod(tab.id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                period === tab.id
                  ? 'bg-[#5C6B55] text-white'
                  : 'text-[#8A8A8A] hover:text-[#252525] dark:hover:text-[#ECE9E0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4 tabular-nums">
        <div className="rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-4 sm:p-5">
          <div className="text-xs text-[#8A8A8A]">Tiempo del periodo</div>
          <div className="text-xl sm:text-2xl font-semibold mt-1">
            {formatDurationCompact(summary.totalSeconds)}
          </div>
          <div className="text-[11px] text-[#8A8A8A] mt-1">
            Acumulado: {formatDurationCompact(allTimeSummary.totalSeconds)}
          </div>
        </div>

        <div className="rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-4 sm:p-5">
          <div className="text-xs text-[#8A8A8A]">Páginas leídas</div>
          <div className="text-xl sm:text-2xl font-semibold mt-1">{summary.totalPages}</div>
          <div className="text-[11px] text-[#8A8A8A] mt-1">
            Velocidad: {summary.pagesPerHour > 0 ? `${summary.pagesPerHour} págs/h` : 'Sin datos aún'}
          </div>
        </div>

        <div className="rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-4 sm:p-5">
          <div className="text-xs text-[#8A8A8A]">Racha actual / Máxima</div>
          <div className="text-xl sm:text-2xl font-semibold mt-1">
            {currentStreak} d / {maxStreak} d
          </div>
          <div className="text-[11px] text-[#8A8A8A] mt-1">
            Promedio: {summary.averageMinutesPerDay} min/día activo
          </div>
        </div>

        <div className="rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-4 sm:p-5">
          <div className="text-xs text-[#8A8A8A]">Libros terminados</div>
          <div className="text-xl sm:text-2xl font-semibold mt-1">
            {booksFinished} / {books.length}
          </div>
          <div className="text-[11px] text-[#8A8A8A] mt-1">
            Iniciados: {booksStarted} · {completedPercent.toFixed(0)}% completados
          </div>
        </div>
      </section>

      {/* Activity Chart */}
      <section className="rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-semibold">Actividad gráfica</h2>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#F6F3EB] dark:bg-[#151514] border border-[#E4E1D8] dark:border-[#2C2C29]">
            <button
              type="button"
              onClick={() => setChartMetric('minutes')}
              className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                chartMetric === 'minutes'
                  ? 'bg-[#5C6B55] text-white'
                  : 'text-[#8A8A8A]'
              }`}
            >
              Minutos
            </button>
            <button
              type="button"
              onClick={() => setChartMetric('pages')}
              className={`px-3 py-1 rounded-md text-xs font-medium cursor-pointer ${
                chartMetric === 'pages'
                  ? 'bg-[#5C6B55] text-white'
                  : 'text-[#8A8A8A]'
              }`}
            >
              Páginas
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <div className="min-w-[320px] h-44 flex items-end gap-1.5 sm:gap-2 pt-6">
            {summary.chartSeries.map((pt) => {
              const val = chartMetric === 'minutes' ? pt.minutes : pt.pages;
              const pct = val > 0 ? Math.max(8, (val / maxChartVal) * 100) : 3;
              return (
                <div
                  key={pt.dateKey}
                  className="flex-1 min-w-[14px] h-full flex flex-col items-center justify-end gap-1"
                >
                  <span className="text-[10px] font-mono-tabular text-[#8A8A8A]">
                    {val > 0 ? val : ''}
                  </span>
                  <div className="w-full flex-1 flex items-end justify-center">
                    <div
                      title={`${pt.dateKey}: ${pt.minutes} min · ${pt.pages} págs`}
                      style={{ height: `${pct}%` }}
                      className={`w-full max-w-[28px] rounded-t-md transition-all ${
                        val > 0
                          ? 'bg-[#5C6B55] dark:bg-[#7D9174]'
                          : 'bg-[#E4E1D8] dark:bg-[#2B2B27]'
                      }`}
                    />
                  </div>
                  <span className="text-[10px] text-[#8A8A8A] truncate max-w-full">
                    {pt.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Reading Goals & 30-day Challenge */}
      <section className="rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold">Retos y objetivos personales</h2>
            <p className="text-xs text-[#8A8A8A] mt-0.5">
              Opcionales y orientativos · Nunca bloquean tu lectura
            </p>
          </div>
          <button
            type="button"
            onClick={onEditGoals}
            className="min-h-[38px] px-3.5 rounded-xl border border-[#E4E1D8] dark:border-[#343430] text-xs font-medium hover:bg-black/5 cursor-pointer"
          >
            Editar metas
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 tabular-nums">
          {[
            {
              title: 'Meta diaria (minutos)',
              current: goalsProgress.todayMinutes,
              target: goals.dailyMinutesGoal,
              unit: 'min',
              pct: goalsProgress.dailyMinutesPct,
            },
            {
              title: 'Meta diaria (páginas)',
              current: goalsProgress.todayPages,
              target: goals.dailyPagesGoal,
              unit: 'págs',
              pct: goalsProgress.dailyPagesPct,
            },
            {
              title: 'Meta mensual (libros)',
              current: goalsProgress.booksFinishedThisMonth,
              target: goals.monthlyBooksGoal,
              unit: 'libros',
              pct: goalsProgress.monthlyBooksPct,
            },
            {
              title: 'Meta anual (libros)',
              current: goalsProgress.booksFinishedThisYear,
              target: goals.annualBooksGoal,
              unit: 'libros',
              pct: goalsProgress.annualBooksPct,
            },
          ].map((goal) => (
            <div
              key={goal.title}
              className="p-4 rounded-xl bg-[#F6F3EB] dark:bg-[#161614] border border-[#E4E1D8] dark:border-[#2B2B27] flex items-center gap-4"
            >
              <div className="relative w-14 h-14 shrink-0">
                <svg viewBox="0 0 56 56" className="w-full h-full -rotate-90">
                  <circle
                    cx="28"
                    cy="28"
                    r="23"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="5"
                    className="text-[#E4E1D8] dark:text-[#2D2D29]"
                  />
                  <circle
                    cx="28"
                    cy="28"
                    r="23"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 23}
                    strokeDashoffset={2 * Math.PI * 23 * (1 - goal.pct / 100)}
                    className="text-[#5C6B55] dark:text-[#7D9174]"
                  />
                </svg>
                <span className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold">
                  {Math.round(goal.pct)}%
                </span>
              </div>
              <div className="min-w-0">
                <div className="text-xs font-medium">{goal.title}</div>
                <div className="text-xs text-[#8A8A8A] mt-1">
                  {goal.current} / {goal.target} {goal.unit}
                </div>
              </div>
            </div>
          ))}
        </div>

        {goals.challenge30DaysEnabled && (
          <div className="pt-3 border-t border-[#E4E1D8] dark:border-[#2C2C29] space-y-2 tabular-nums">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium">Reto de lectura de 30 días</span>
              <span className="text-[#8A8A8A]">
                {goalsProgress.challengeDaysCompleted} de 30 días ({goalsProgress.challenge30Pct.toFixed(0)}%)
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[#E4E1D8] dark:bg-[#2D2D29] overflow-hidden">
              <div
                className="h-full bg-[#5C6B55] dark:bg-[#7D9174] rounded-full"
                style={{ width: `${Math.min(100, goalsProgress.challenge30Pct)}%` }}
              />
            </div>
          </div>
        )}
      </section>

      {/* Per-Book Reading History */}
      <section className="rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold">Desglose por libro</h2>
        {booksWithActivity.length === 0 ? (
          <p className="text-sm text-[#8A8A8A]">
            Cuando comiences a leer tus libros, verás aquí su tiempo acumulado, páginas leídas y
            fechas reales de inicio y finalización.
          </p>
        ) : (
          <div className="divide-y divide-[#E4E1D8] dark:divide-[#2C2C29]">
            {booksWithActivity.map((b) => (
              <div
                key={b.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm tabular-nums"
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">{b.title}</div>
                  <div className="text-xs text-[#8A8A8A]">
                    {b.author} · Inicio:{' '}
                    {b.startedAt ? new Date(b.startedAt).toLocaleDateString('es-ES') : '—'}
                    {b.finishedAt
                      ? ` · Fin: ${new Date(b.finishedAt).toLocaleDateString('es-ES')}`
                      : ''}
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs text-[#8A8A8A] shrink-0">
                  <span>{formatDurationCompact(b.totalReadingSeconds)}</span>
                  <span>{b.pagesReadCount} págs únicas</span>
                  <span className="font-medium text-[#252525] dark:text-[#ECE9E0]">
                    {b.progressPercent.toFixed(1)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
