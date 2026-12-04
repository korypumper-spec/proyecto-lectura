export type BookFormat = 'EPUB' | 'PDF' | 'TXT' | 'HTML' | 'FB2';

export type BookStatus = 'UNREAD' | 'READING' | 'FINISHED';

export type BookSourceKind = 'manual' | 'scan' | 'sample';

export interface BookRecord {
  id: string;
  fingerprint: string;
  title: string;
  author: string;
  format: BookFormat;
  fileSize: number;
  fileName: string;
  sourcePath: string;
  sourceKind: BookSourceKind;
  coverDataUrl?: string;
  totalUnits: number;
  lastPage: number;
  totalPages: number;
  progressPercent: number;
  normalizedPosition: number;
  anchorOffset: number;
  currentChapterTitle?: string;
  isFavorite: boolean;
  status: BookStatus;
  addedAt: number;
  lastOpenedAt?: number;
  startedAt?: number;
  finishedAt?: number;
  totalReadingSeconds: number;
  pagesReadCount: number;
  hasMissingFile?: boolean;
}

export interface BookChapter {
  id: string;
  title: string;
  paragraphs: string[];
  startOffset: number;
  endOffset: number;
}

export interface ParsedBookContent {
  title: string;
  author: string;
  format: BookFormat;
  isFixedLayout: boolean;
  chapters: BookChapter[];
  fullTextLength: number;
  pdfPageCount?: number;
}

export interface ReflowPage {
  pageNumber: number;
  chapterTitle: string;
  paragraphs: { text: string; isHeading?: boolean }[];
  startOffset: number;
  endOffset: number;
}

export interface ReadingSession {
  id: string;
  bookId: string;
  dateKey: string;
  startedAt: number;
  endedAt: number;
  durationSeconds: number;
  pagesRead: number;
}

export interface DailyReadingStat {
  dateKey: string;
  secondsRead: number;
  pagesRead: number;
  sessionsCount: number;
  bookIds: string[];
}

export type ReaderThemeMode = 'light' | 'sepia' | 'night';

export type NightPresetId = 'charcoal' | 'amoled' | 'amber' | 'slate' | 'custom';

export type ReaderFontFamily = 'lora' | 'sans' | 'georgia' | 'mono';

export type PageTurnMode = 'curl' | 'slide' | 'none';

export type TextAlignMode = 'justify' | 'left';

export type ReaderFitMode = 'fit-width' | 'fit-page' | 'custom';

export interface ReaderPreferences {
  appDarkMode: boolean;
  readerThemeMode: ReaderThemeMode;
  nightPreset: NightPresetId;
  customNightBg: string;
  customNightText: string;
  nightWarmth: number;
  brightness: number;
  fontFamily: ReaderFontFamily;
  fontSize: number;
  lineHeight: number;
  marginHorizontal: number;
  textAlign: TextAlignMode;
  pageTurnMode: PageTurnMode;
  continuousScroll: boolean;
  showNavigationButtons: boolean;
  hideSystemChromeWhileReading: boolean;
  orientationLock: 'auto' | 'portrait' | 'landscape';
  fitMode: ReaderFitMode;
  zoomScale: number;
  showAdBanner: boolean;
}

export interface ReadingGoals {
  dailyMinutesGoal: number;
  dailyPagesGoal: number;
  monthlyBooksGoal: number;
  annualBooksGoal: number;
  challenge30DaysEnabled: boolean;
  challengeStartDate?: string;
}

export interface ScannedBookCandidate {
  id: string;
  file: File;
  fileName: string;
  extension: string;
  format: BookFormat | 'UNSUPPORTED';
  sourcePath: string;
  fileSize: number;
  isDuplicate: boolean;
  unsupportedReason?: string;
}

export type MainTab = 'home' | 'library' | 'stats' | 'settings';
