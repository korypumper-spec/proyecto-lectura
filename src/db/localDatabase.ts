import type {
  BookRecord,
  DailyReadingStat,
  ReaderPreferences,
  ReadingGoals,
  ReadingSession,
} from '../types/reader';
import { getLocalDateKey } from '../services/statsCalculator';

const DB_NAME = 'un_respiro_lector_local_db';
const DB_VERSION = 1;

const STORE_BOOKS = 'books';
const STORE_FILES = 'bookFiles';
const STORE_SESSIONS = 'sessions';
const STORE_DAILY = 'dailyStats';
const STORE_META = 'meta';

export const DEFAULT_PREFERENCES: ReaderPreferences = {
  appDarkMode: false,
  readerThemeMode: 'light',
  nightPreset: 'charcoal',
  customNightBg: '#121316',
  customNightText: '#D8D4C9',
  nightWarmth: 18,
  brightness: 100,
  fontFamily: 'lora',
  fontSize: 18,
  lineHeight: 1.65,
  marginHorizontal: 36,
  textAlign: 'justify',
  pageTurnMode: 'curl',
  continuousScroll: false,
  showNavigationButtons: true,
  hideSystemChromeWhileReading: false,
  orientationLock: 'auto',
  fitMode: 'fit-width',
  zoomScale: 1,
  showAdBanner: true,
};

export const DEFAULT_GOALS: ReadingGoals = {
  dailyMinutesGoal: 20,
  dailyPagesGoal: 15,
  monthlyBooksGoal: 2,
  annualBooksGoal: 12,
  challenge30DaysEnabled: true,
  challengeStartDate: getLocalDateKey(),
};

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_BOOKS)) {
        db.createObjectStore(STORE_BOOKS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_FILES)) {
        db.createObjectStore(STORE_FILES, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_SESSIONS)) {
        const sessionStore = db.createObjectStore(STORE_SESSIONS, { keyPath: 'id' });
        sessionStore.createIndex('byBookId', 'bookId', { unique: false });
        sessionStore.createIndex('byDateKey', 'dateKey', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_DAILY)) {
        db.createObjectStore(STORE_DAILY, { keyPath: 'dateKey' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function txPromise<T>(tx: IDBTransaction, request?: IDBRequest<T>): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    let result: T | undefined;
    if (request) {
      request.onsuccess = () => {
        result = request.result;
      };
      request.onerror = () => reject(request.error);
    }
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export async function getAllBooks(): Promise<BookRecord[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_BOOKS, 'readonly');
  const req = tx.objectStore(STORE_BOOKS).getAll();
  const result = await txPromise<BookRecord[]>(tx, req);
  return result || [];
}

export async function saveBookWithFile(book: BookRecord, buffer: ArrayBuffer): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction([STORE_BOOKS, STORE_FILES], 'readwrite');
  tx.objectStore(STORE_BOOKS).put(book);
  tx.objectStore(STORE_FILES).put({ id: book.id, buffer });
  await txPromise(tx);
}

export async function updateBookRecord(book: BookRecord): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_BOOKS, 'readwrite');
  tx.objectStore(STORE_BOOKS).put(book);
  await txPromise(tx);
}

export async function getBookFileBuffer(bookId: string): Promise<ArrayBuffer | null> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_FILES, 'readonly');
  const req = tx.objectStore(STORE_FILES).get(bookId);
  const record = await txPromise<{ id: string; buffer: ArrayBuffer } | undefined>(tx, req);
  return record?.buffer || null;
}

export async function relocateBookFileInDb(
  book: BookRecord,
  newBuffer: ArrayBuffer
): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction([STORE_BOOKS, STORE_FILES], 'readwrite');
  tx.objectStore(STORE_BOOKS).put({ ...book, hasMissingFile: false });
  tx.objectStore(STORE_FILES).put({ id: book.id, buffer: newBuffer });
  await txPromise(tx);
}

export async function deleteBookFromDb(bookId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction([STORE_BOOKS, STORE_FILES], 'readwrite');
  tx.objectStore(STORE_BOOKS).delete(bookId);
  tx.objectStore(STORE_FILES).delete(bookId);
  await txPromise(tx);
}

export async function getAllDailyStats(): Promise<DailyReadingStat[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_DAILY, 'readonly');
  const req = tx.objectStore(STORE_DAILY).getAll();
  const result = await txPromise<DailyReadingStat[]>(tx, req);
  return result || [];
}

export async function getAllSessions(): Promise<ReadingSession[]> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_SESSIONS, 'readonly');
  const req = tx.objectStore(STORE_SESSIONS).getAll();
  const result = await txPromise<ReadingSession[]>(tx, req);
  return result || [];
}

/**
 * Atomic transaction updating book progress, daily stats, and session log together
 * so reading time & pages never diverge across tables.
 */
export async function recordReadingPulseTransaction(params: {
  book: BookRecord;
  session: ReadingSession;
  deltaSeconds: number;
  deltaPages: number;
}): Promise<DailyReadingStat> {
  const { book, session, deltaSeconds, deltaPages } = params;
  const db = await openDatabase();
  const tx = db.transaction([STORE_BOOKS, STORE_DAILY, STORE_SESSIONS], 'readwrite');

  tx.objectStore(STORE_BOOKS).put(book);
  tx.objectStore(STORE_SESSIONS).put(session);

  const dailyStore = tx.objectStore(STORE_DAILY);
  const existingReq = dailyStore.get(session.dateKey);

  const updatedDaily = await new Promise<DailyReadingStat>((resolve, reject) => {
    existingReq.onsuccess = () => {
      const prev = existingReq.result as DailyReadingStat | undefined;
      const bookIds = new Set(prev?.bookIds || []);
      bookIds.add(book.id);
      const next: DailyReadingStat = {
        dateKey: session.dateKey,
        secondsRead: (prev?.secondsRead || 0) + Math.max(0, deltaSeconds),
        pagesRead: (prev?.pagesRead || 0) + Math.max(0, deltaPages),
        sessionsCount: prev ? prev.sessionsCount : 1,
        bookIds: Array.from(bookIds),
      };
      if (!prev) {
        next.sessionsCount = 1;
      }
      dailyStore.put(next);
      resolve(next);
    };
    existingReq.onerror = () => reject(existingReq.error);
  });

  await txPromise(tx);
  return updatedDaily;
}

export async function incrementDailySessionCount(dateKey: string, bookId: string): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_DAILY, 'readwrite');
  const store = tx.objectStore(STORE_DAILY);
  const req = store.get(dateKey);
  req.onsuccess = () => {
    const prev = req.result as DailyReadingStat | undefined;
    const bookIds = new Set(prev?.bookIds || []);
    bookIds.add(bookId);
    const next: DailyReadingStat = {
      dateKey,
      secondsRead: prev?.secondsRead || 0,
      pagesRead: prev?.pagesRead || 0,
      sessionsCount: (prev?.sessionsCount || 0) + 1,
      bookIds: Array.from(bookIds),
    };
    store.put(next);
  };
  await txPromise(tx);
}

export async function getMetaValue<T>(key: string, fallback: T): Promise<T> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_META, 'readonly');
  const req = tx.objectStore(STORE_META).get(key);
  const res = await txPromise<{ key: string; value: T } | undefined>(tx, req);
  return res ? res.value : fallback;
}

export async function setMetaValue<T>(key: string, value: T): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(STORE_META, 'readwrite');
  tx.objectStore(STORE_META).put({ key, value });
  await txPromise(tx);
}

export async function clearAllLocalDatabase(): Promise<void> {
  const db = await openDatabase();
  const tx = db.transaction(
    [STORE_BOOKS, STORE_FILES, STORE_SESSIONS, STORE_DAILY, STORE_META],
    'readwrite'
  );
  tx.objectStore(STORE_BOOKS).clear();
  tx.objectStore(STORE_FILES).clear();
  tx.objectStore(STORE_SESSIONS).clear();
  tx.objectStore(STORE_DAILY).clear();
  tx.objectStore(STORE_META).clear();
  await txPromise(tx);
}
