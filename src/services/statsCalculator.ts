import type { BookRecord, DailyReadingStat, ReadingGoals } from '../types/reader';

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + deltaDays);
  return getLocalDateKey(dt);
}

/**
 * Exact formula requested:
 * Porcentaje de lectura = (posición actual / posición total) × 100
 * Clamped strictly to [0, 100].
 */
export function calculateProgressPercent(currentPosition: number, totalPositions: number): number {
  if (totalPositions <= 0 || currentPosition <= 0) return 0;
  const raw = (currentPosition / totalPositions) * 100;
  return Math.min(100, Math.max(0, Number(raw.toFixed(1))));
}

export function formatDurationCompact(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  if (hours > 0) {
    return `${hours} h ${minutes} min`;
  }
  if (minutes > 0) {
    return `${minutes} min`;
  }
  if (safe > 0) {
    return `${safe} s`;
  }
  return '0 min';
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export interface StreakResult {
  currentStreak: number;
  maxStreak: number;
}

export function calculateStreaks(
  dailyStats: DailyReadingStat[],
  todayKey: string = getLocalDateKey()
): StreakResult {
  const activeDays = new Set(
    dailyStats
      .filter((d) => d.secondsRead > 0 || d.pagesRead > 0)
      .map((d) => d.dateKey)
  );

  if (activeDays.size === 0) {
    return { currentStreak: 0, maxStreak: 0 };
  }

  // Current streak: counts backwards from today if active today, or yesterday if not read yet today
  let currentStreak = 0;
  let cursor = activeDays.has(todayKey) ? todayKey : addDaysToDateKey(todayKey, -1);
  if (activeDays.has(cursor)) {
    while (activeDays.has(cursor)) {
      currentStreak += 1;
      cursor = addDaysToDateKey(cursor, -1);
    }
  }

  // Max streak across all sorted active dates
  const sorted = Array.from(activeDays).sort();
  let maxStreak = 1;
  let run = 1;
  for (let i = 1; i < sorted.length; i += 1) {
    if (addDaysToDateKey(sorted[i - 1], 1) === sorted[i]) {
      run += 1;
      if (run > maxStreak) maxStreak = run;
    } else {
      run = 1;
    }
  }

  return { currentStreak, maxStreak };
}

export type StatsPeriod = 'day' | 'week' | 'month' | 'all';

export interface PeriodSummary {
  totalSeconds: number;
  totalPages: number;
  activeDaysCount: number;
  averageMinutesPerDay: number;
  pagesPerHour: number;
  chartSeries: { label: string; dateKey: string; minutes: number; pages: number }[];
}

export function summarizePeriodStats(
  dailyStats: DailyReadingStat[],
  period: StatsPeriod,
  todayKey: string = getLocalDateKey()
): PeriodSummary {
  const map = new Map<string, DailyReadingStat>();
  for (const stat of dailyStats) {
    map.set(stat.dateKey, stat);
  }

  const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
  const chartSeries: { label: string; dateKey: string; minutes: number; pages: number }[] = [];

  let filtered: DailyReadingStat[] = [];

  if (period === 'day') {
    const stat = map.get(todayKey);
    filtered = stat ? [stat] : [];
    chartSeries.push({
      label: 'Hoy',
      dateKey: todayKey,
      minutes: stat ? Math.round(stat.secondsRead / 60) : 0,
      pages: stat ? stat.pagesRead : 0,
    });
  } else if (period === 'week') {
    for (let i = 6; i >= 0; i -= 1) {
      const key = addDaysToDateKey(todayKey, -i);
      const [y, m, d] = key.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const stat = map.get(key);
      if (stat) filtered.push(stat);
      chartSeries.push({
        label: dayNames[dt.getDay()],
        dateKey: key,
        minutes: stat ? Math.round(stat.secondsRead / 60) : 0,
        pages: stat ? stat.pagesRead : 0,
      });
    }
  } else if (period === 'month') {
    for (let i = 29; i >= 0; i -= 1) {
      const key = addDaysToDateKey(todayKey, -i);
      const stat = map.get(key);
      if (stat) filtered.push(stat);
      chartSeries.push({
        label: key.slice(8, 10),
        dateKey: key,
        minutes: stat ? Math.round(stat.secondsRead / 60) : 0,
        pages: stat ? stat.pagesRead : 0,
      });
    }
  } else {
    filtered = [...dailyStats].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    const last14 = filtered.slice(-14);
    if (last14.length === 0) {
      for (let i = 6; i >= 0; i -= 1) {
        const key = addDaysToDateKey(todayKey, -i);
        const [y, m, d] = key.split('-').map(Number);
        const dt = new Date(y, m - 1, d);
        chartSeries.push({
          label: dayNames[dt.getDay()],
          dateKey: key,
          minutes: 0,
          pages: 0,
        });
      }
    } else {
      for (const item of last14) {
        chartSeries.push({
          label: item.dateKey.slice(5),
          dateKey: item.dateKey,
          minutes: Math.round(item.secondsRead / 60),
          pages: item.pagesRead,
        });
      }
    }
  }

  const totalSeconds = filtered.reduce((acc, s) => acc + s.secondsRead, 0);
  const totalPages = filtered.reduce((acc, s) => acc + s.pagesRead, 0);
  const activeDaysCount = filtered.filter((s) => s.secondsRead > 0 || s.pagesRead > 0).length;
  const divisor = period === 'day' ? 1 : Math.max(1, activeDaysCount);
  const averageMinutesPerDay = Math.round(totalSeconds / 60 / divisor);
  const pagesPerHour =
    totalSeconds >= 60 ? Math.round((totalPages / (totalSeconds / 3600)) * 10) / 10 : 0;

  return {
    totalSeconds,
    totalPages,
    activeDaysCount,
    averageMinutesPerDay,
    pagesPerHour,
    chartSeries,
  };
}

export function estimateRemainingTimeSeconds(
  book: BookRecord,
  globalPagesPerHour: number
): number | null {
  if (book.totalPages <= 0 || book.lastPage >= book.totalPages) return 0;
  const remainingPages = Math.max(0, book.totalPages - book.lastPage);
  const bookSpeed =
    book.totalReadingSeconds >= 120 && book.pagesReadCount > 0
      ? book.pagesReadCount / (book.totalReadingSeconds / 3600)
      : 0;
  const effectiveSpeed = bookSpeed > 0 ? bookSpeed : globalPagesPerHour > 0 ? globalPagesPerHour : 32;
  return Math.round((remainingPages / effectiveSpeed) * 3600);
}

export function computeGoalsProgress(
  books: BookRecord[],
  dailyStats: DailyReadingStat[],
  goals: ReadingGoals,
  todayKey: string = getLocalDateKey()
) {
  const todayStat = dailyStats.find((d) => d.dateKey === todayKey);
  const todayMinutes = todayStat ? Math.floor(todayStat.secondsRead / 60) : 0;
  const todayPages = todayStat ? todayStat.pagesRead : 0;

  const currentMonthPrefix = todayKey.slice(0, 7);
  const currentYearPrefix = todayKey.slice(0, 4);

  const booksFinishedThisMonth = books.filter(
    (b) =>
      b.status === 'FINISHED' &&
      b.finishedAt &&
      getLocalDateKey(new Date(b.finishedAt)).startsWith(currentMonthPrefix)
  ).length;

  const booksFinishedThisYear = books.filter(
    (b) =>
      b.status === 'FINISHED' &&
      b.finishedAt &&
      getLocalDateKey(new Date(b.finishedAt)).startsWith(currentYearPrefix)
  ).length;

  // 30-day challenge: days read in the last 30 days (or since challengeStartDate)
  const challengeCutoff = goals.challengeStartDate || addDaysToDateKey(todayKey, -29);
  const challengeDaysCompleted = Math.min(
    30,
    dailyStats.filter(
      (d) => d.dateKey >= challengeCutoff && d.dateKey <= todayKey && (d.secondsRead > 0 || d.pagesRead > 0)
    ).length
  );

  return {
    todayMinutes,
    todayPages,
    booksFinishedThisMonth,
    booksFinishedThisYear,
    challengeDaysCompleted,
    dailyMinutesPct: calculateProgressPercent(todayMinutes, goals.dailyMinutesGoal),
    dailyPagesPct: calculateProgressPercent(todayPages, goals.dailyPagesGoal),
    monthlyBooksPct: calculateProgressPercent(booksFinishedThisMonth, goals.monthlyBooksGoal),
    annualBooksPct: calculateProgressPercent(booksFinishedThisYear, goals.annualBooksGoal),
    challenge30Pct: calculateProgressPercent(challengeDaysCompleted, 30),
  };
}
