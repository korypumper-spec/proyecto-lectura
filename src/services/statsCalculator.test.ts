import assert from 'node:assert/strict';
import {
  calculateProgressPercent,
  calculateStreaks,
  computeGoalsProgress,
  estimateRemainingTimeSeconds,
  summarizePeriodStats,
} from './statsCalculator.ts';
import type { BookRecord, DailyReadingStat, ReadingGoals } from '../types/reader.ts';

// 1. Progress formula tests
assert.equal(calculateProgressPercent(0, 100), 0);
assert.equal(calculateProgressPercent(125, 380), 32.9);
assert.equal(calculateProgressPercent(500, 380), 100);
assert.equal(calculateProgressPercent(5, 0), 0);

// 2. Streak calculation tests
const stats: DailyReadingStat[] = [
  { dateKey: '2026-11-25', secondsRead: 600, pagesRead: 10, sessionsCount: 1, bookIds: ['b1'] },
  { dateKey: '2026-11-26', secondsRead: 900, pagesRead: 14, sessionsCount: 1, bookIds: ['b1'] },
  { dateKey: '2026-11-27', secondsRead: 300, pagesRead: 4, sessionsCount: 1, bookIds: ['b1'] },
  { dateKey: '2026-12-01', secondsRead: 1200, pagesRead: 18, sessionsCount: 1, bookIds: ['b1'] },
  { dateKey: '2026-12-02', secondsRead: 900, pagesRead: 15, sessionsCount: 1, bookIds: ['b1'] },
];

const streaks = calculateStreaks(stats, '2026-12-02');
assert.equal(streaks.currentStreak, 2);
assert.equal(streaks.maxStreak, 3);

// 3. Period summary & reading speed tests (7 days inclusive: Nov 26 .. Dec 2)
const weekSummary = summarizePeriodStats(stats, 'week', '2026-12-02');
assert.equal(weekSummary.totalSeconds, 3300);
assert.equal(weekSummary.totalPages, 51);
assert.equal(weekSummary.activeDaysCount, 4);
assert.equal(weekSummary.chartSeries.length, 7);

// 4. Goals & remaining time tests
const sampleBook: BookRecord = {
  id: 'b1',
  fingerprint: 'b1::1000',
  title: 'Prueba',
  author: 'Autor',
  format: 'EPUB',
  fileSize: 1000,
  fileName: 'prueba.epub',
  sourcePath: 'prueba.epub',
  sourceKind: 'manual',
  totalUnits: 10000,
  lastPage: 50,
  totalPages: 100,
  progressPercent: 50,
  normalizedPosition: 0.5,
  anchorOffset: 5000,
  isFavorite: false,
  status: 'READING',
  addedAt: Date.now(),
  totalReadingSeconds: 3600,
  pagesReadCount: 50,
};

const remaining = estimateRemainingTimeSeconds(sampleBook, 30);
assert.equal(remaining, 3600);

const goals: ReadingGoals = {
  dailyMinutesGoal: 20,
  dailyPagesGoal: 15,
  monthlyBooksGoal: 2,
  annualBooksGoal: 12,
  challenge30DaysEnabled: true,
  challengeStartDate: '2026-11-10',
};
const gp = computeGoalsProgress([sampleBook], stats, goals, '2026-12-02');
assert.equal(gp.todayMinutes, 15);
assert.equal(gp.todayPages, 15);
assert.equal(gp.dailyPagesPct, 100);
assert.equal(gp.challengeDaysCompleted, 5);

console.log('ALL_STATS_TESTS_PASSED');
