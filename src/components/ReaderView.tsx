import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  ArrowLeft,
  BookCheck,
  ChevronLeft,
  ChevronRight,
  List,
  Maximize2,
  Minimize2,
  Moon,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  BookRecord,
  NightPresetId,
  ParsedBookContent,
  ReaderFitMode,
  ReaderPreferences,
  ReflowPage,
} from '../types/reader';
import { loadPdfDocument, parseBookBuffer } from '../services/bookParser';
import { findPageForOffset, paginateReflowBook } from '../services/reflowPaginator';
import { calculateProgressPercent } from '../services/statsCalculator';

interface ReaderViewProps {
  book: BookRecord;
  fileBuffer: ArrayBuffer | null;
  preferences: ReaderPreferences;
  startFromBeginning?: boolean;
  onUpdatePreferences: (next: ReaderPreferences) => void;
  onPersistProgress: (payload: {
    bookId: string;
    lastPage: number;
    totalPages: number;
    anchorOffset: number;
    currentChapterTitle?: string;
    markFinished?: boolean;
    deltaSeconds: number;
    deltaUniquePages: number;
  }) => Promise<void>;
  onClose: () => void;
}

const NIGHT_PRESETS: Record<
  Exclude<NightPresetId, 'custom'>,
  { label: string; bg: string; text: string; muted: string; border: string }
> = {
  charcoal: {
    label: 'Carbón suave',
    bg: '#1C1C1A',
    text: '#E2DFD5',
    muted: '#9A968C',
    border: '#2E2E2A',
  },
  amoled: {
    label: 'AMOLED puro',
    bg: '#000000',
    text: '#D4D2CA',
    muted: '#85837C',
    border: '#1F1F1D',
  },
  amber: {
    label: 'Ámbar nocturno',
    bg: '#19140E',
    text: '#E6CB9F',
    muted: '#A38B67',
    border: '#30251A',
  },
  slate: {
    label: 'Pizarra noche',
    bg: '#151921',
    text: '#D8E0EA',
    muted: '#8B96A6',
    border: '#262D3B',
  },
};

interface PdfCanvasProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  width: number;
  height: number;
  invertForNight: boolean;
  fitMode: ReaderFitMode;
  zoomScale: number;
}

const PdfPageCanvas: React.FC<PdfCanvasProps> = ({
  pdfDoc,
  pageNumber,
  width,
  height,
  invertForNight,
  fitMode,
  zoomScale,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    async function render() {
      const canvas = canvasRef.current;
      if (!canvas || width <= 0 || height <= 0) return;

      try {
        const safePage = Math.max(1, Math.min(pdfDoc.numPages, pageNumber));
        const page = await pdfDoc.getPage(safePage);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const fitWidthScale = (width - 12) / baseViewport.width;
        const fitPageScale = Math.min(
          (width - 16) / baseViewport.width,
          (height - 16) / baseViewport.height
        );
        const scale =
          fitMode === 'fit-width'
            ? fitWidthScale
            : fitMode === 'fit-page'
            ? fitPageScale
            : fitWidthScale * Math.max(0.75, Math.min(2.4, zoomScale));

        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: Math.max(0.3, scale * dpr) });

        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        canvas.style.width = `${Math.round(viewport.width / dpr)}px`;
        canvas.style.height = `${Math.round(viewport.height / dpr)}px`;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        renderTask = page.render({ canvasContext: ctx, viewport, canvas });
        await renderTask.promise;
      } catch {
        // Ignore cancellation errors during rapid page turns
      }
    }

    render();
    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, width, height, fitMode, zoomScale]);

  return (
    <div className="w-full h-full flex overflow-auto p-1 touch-pan-x touch-pan-y">
      <canvas
        ref={canvasRef}
        className={`m-auto shrink-0 rounded shadow-sm transition-[filter] duration-200 ${
          invertForNight ? 'invert hue-rotate-180 opacity-90' : ''
        }`}
      />
    </div>
  );
};

export const ReaderView: React.FC<ReaderViewProps> = ({
  book,
  fileBuffer,
  preferences,
  startFromBeginning = false,
  onUpdatePreferences,
  onPersistProgress,
  onClose,
}) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ width: 760, height: 560 });

  const [parsedContent, setParsedContent] = useState<ParsedBookContent | null>(null);
  const [pdfDoc, setPdfDoc] = useState<PDFDocumentProxy | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const [currentPage, setCurrentPage] = useState<number>(
    startFromBeginning ? 1 : Math.max(1, book.lastPage)
  );
  const [anchorOffset, setAnchorOffset] = useState<number>(
    startFromBeginning ? 0 : Math.max(0, book.anchorOffset || 0)
  );

  // Panels & Chrome
  const [chromeVisible, setChromeVisible] = useState(true);
  const [showAppearance, setShowAppearance] = useState(false);
  const [showToc, setShowToc] = useState(false);

  // Page turn physics state
  const [dragDeltaX, setDragDeltaX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [turnAnim, setTurnAnim] = useState<{
    active: boolean;
    direction: 'next' | 'prev';
    fromPage: number;
  } | null>(null);

  const pointerStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const pinchStartRef = useRef<{ distance: number; initialZoom: number } | null>(null);

  // Active reading timer & anti-double-counting refs
  const accumulatedSecondsRef = useRef(0);
  const seenPagesSessionRef = useRef<Set<number>>(
    new Set([startFromBeginning ? 1 : Math.max(1, book.lastPage)])
  );
  const countedUniquePagesBufferRef = useRef(0);
  const lastUserInteractionRef = useRef(Date.now());
  const latestStateRef = useRef({
    currentPage: startFromBeginning ? 1 : Math.max(1, book.lastPage),
    totalPages: Math.max(1, book.totalPages),
    anchorOffset: startFromBeginning ? 0 : Math.max(0, book.anchorOffset || 0),
    chapterTitle: book.currentChapterTitle || book.title,
  });

  // Load & parse book buffer locally
  useEffect(() => {
    let active = true;
    let loadedPdf: PDFDocumentProxy | null = null;

    async function init() {
      if (!fileBuffer) {
        setLoadError(
          'No se encontró el archivo local del libro. Usa "Relocalizar" en la biblioteca para volver a vincularlo.'
        );
        setIsLoading(false);
        return;
      }

      try {
        setIsLoading(true);
        setLoadError(null);
        const { content } = await parseBookBuffer(fileBuffer, book.fileName, book.format);
        if (!active) return;
        setParsedContent(content);

        if (content.isFixedLayout && book.format === 'PDF') {
          const doc = await loadPdfDocument(fileBuffer);
          if (!active) {
            await (doc as unknown as { destroy?: () => Promise<void> }).destroy?.();
            return;
          }
          loadedPdf = doc;
          setPdfDoc(doc);
        }
      } catch (err) {
        if (!active) return;
        setLoadError(
          err instanceof Error
            ? err.message
            : 'No se pudo abrir el libro debido a un error en el formato.'
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }

    init();
    return () => {
      active = false;
      (loadedPdf as unknown as { destroy?: () => Promise<void> } | null)?.destroy?.();
    };
  }, [book.id, book.fileName, book.format, fileBuffer]);

  // Measure reading viewport dynamically (handles resize & orientation changes)
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const update = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 120 && rect.height > 120) {
        setStageSize({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    };

    update();
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [chromeVisible]);

  const activeFitMode: ReaderFitMode = preferences.fitMode || 'fit-width';
  const activeZoomScale = Number.isFinite(preferences.zoomScale) ? preferences.zoomScale : 1;

  const effectivePreferences: ReaderPreferences = useMemo(() => {
    const scaledFontSize =
      activeFitMode === 'custom'
        ? Math.max(12, Math.min(42, Math.round(preferences.fontSize * activeZoomScale * 10) / 10))
        : preferences.fontSize;
    const fittedMargin =
      activeFitMode === 'fit-width'
        ? Math.min(preferences.marginHorizontal, stageSize.width < 640 ? 14 : 22)
        : preferences.marginHorizontal;
    return {
      ...preferences,
      fitMode: activeFitMode,
      zoomScale: activeZoomScale,
      fontSize: scaledFontSize,
      marginHorizontal: fittedMargin,
    };
  }, [preferences, activeFitMode, activeZoomScale, stageSize.width]);

  const adjustZoom = useCallback(
    (delta: number) => {
      const next = Math.max(0.75, Math.min(2.4, Math.round((activeZoomScale + delta) * 20) / 20));
      onUpdatePreferences({
        ...preferences,
        fitMode: 'custom',
        zoomScale: next,
      });
    },
    [activeZoomScale, onUpdatePreferences, preferences]
  );

  // Reflow pagination calculation
  const reflowPages: ReflowPage[] = useMemo(() => {
    if (!parsedContent || parsedContent.isFixedLayout) return [];
    const verticalPadding = 48;
    const availHeight = Math.max(200, stageSize.height - verticalPadding);
    const maxColWidth =
      activeFitMode === 'fit-width' ? stageSize.width : Math.min(stageSize.width, 820);
    return paginateReflowBook(parsedContent, effectivePreferences, maxColWidth, availHeight);
  }, [parsedContent, effectivePreferences, activeFitMode, stageSize.width, stageSize.height]);

  const totalPages = useMemo(() => {
    if (!parsedContent) return Math.max(1, book.totalPages);
    if (parsedContent.isFixedLayout) {
      return parsedContent.pdfPageCount || Math.max(1, book.totalPages);
    }
    return Math.max(1, reflowPages.length);
  }, [parsedContent, reflowPages.length, book.totalPages]);

  // Keep relative reading position when font size / margins / orientation change
  useEffect(() => {
    if (!parsedContent || parsedContent.isFixedLayout || reflowPages.length === 0) return;
    const targetPage = findPageForOffset(reflowPages, anchorOffset);
    setCurrentPage(targetPage);
  }, [reflowPages]);

  // Sync latest state ref for periodic/unmount flushing
  useEffect(() => {
    const pageObj = reflowPages[currentPage - 1];
    latestStateRef.current = {
      currentPage,
      totalPages,
      anchorOffset: pageObj ? pageObj.startOffset : currentPage,
      chapterTitle: pageObj?.chapterTitle || book.title,
    };
  }, [currentPage, totalPages, reflowPages, book.title]);

  const flushReadingMetrics = useCallback(
    async (markFinished = false) => {
      const deltaSeconds = accumulatedSecondsRef.current;
      const deltaUniquePages = countedUniquePagesBufferRef.current;
      accumulatedSecondsRef.current = 0;
      countedUniquePagesBufferRef.current = 0;

      const latest = latestStateRef.current;
      await onPersistProgress({
        bookId: book.id,
        lastPage: latest.currentPage,
        totalPages: latest.totalPages,
        anchorOffset: latest.anchorOffset,
        currentChapterTitle: latest.chapterTitle,
        markFinished,
        deltaSeconds,
        deltaUniquePages,
      });
    },
    [book.id, onPersistProgress]
  );

  // Active reading time tracker (pauses on tab blur, hidden screen, or >90s idle)
  useEffect(() => {
    const markInteraction = () => {
      lastUserInteractionRef.current = Date.now();
    };
    window.addEventListener('pointerdown', markInteraction);
    window.addEventListener('keydown', markInteraction);

    const tick = window.setInterval(() => {
      const isVisible = document.visibilityState === 'visible';
      const isFocused = document.hasFocus();
      const idleMs = Date.now() - lastUserInteractionRef.current;
      if (isVisible && isFocused && idleMs < 90_000 && !isLoading && !loadError) {
        accumulatedSecondsRef.current += 1;
      }
    }, 1000);

    const autoSaveTimer = window.setInterval(() => {
      flushReadingMetrics(false);
    }, 15_000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushReadingMetrics(false);
      } else {
        lastUserInteractionRef.current = Date.now();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      window.clearInterval(tick);
      window.clearInterval(autoSaveTimer);
      window.removeEventListener('pointerdown', markInteraction);
      window.removeEventListener('keydown', markInteraction);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      flushReadingMetrics(false);
    };
  }, [flushReadingMetrics, isLoading, loadError]);

  const goToPage = useCallback(
    (target: number, animateDirection?: 'next' | 'prev') => {
      const clamped = Math.max(1, Math.min(totalPages, target));
      if (clamped === currentPage) return;

      lastUserInteractionRef.current = Date.now();

      if (!seenPagesSessionRef.current.has(clamped)) {
        seenPagesSessionRef.current.add(clamped);
        countedUniquePagesBufferRef.current += 1;
      }

      const nextOffset =
        !parsedContent?.isFixedLayout && reflowPages[clamped - 1]
          ? reflowPages[clamped - 1].startOffset
          : clamped;
      setAnchorOffset(nextOffset);

      if (animateDirection && preferences.pageTurnMode !== 'none' && !preferences.continuousScroll) {
        setTurnAnim({
          active: true,
          direction: animateDirection,
          fromPage: currentPage,
        });
        setCurrentPage(clamped);
        window.setTimeout(() => {
          setTurnAnim(null);
        }, 320);
      } else {
        setCurrentPage(clamped);
      }
    },
    [
      currentPage,
      totalPages,
      parsedContent?.isFixedLayout,
      reflowPages,
      preferences.pageTurnMode,
      preferences.continuousScroll,
    ]
  );

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showAppearance || showToc) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown') {
        e.preventDefault();
        goToPage(currentPage + 1, 'next');
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        goToPage(currentPage - 1, 'prev');
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPage, goToPage, onClose, showAppearance, showToc]);

  // Pointer drag & edge tap handlers for realistic page turn
  const handlePointerDown = (e: React.PointerEvent) => {
    if (preferences.continuousScroll || showAppearance || showToc) return;
    if (pinchStartRef.current) return;
    if ((e.target as HTMLElement).closest('button, input, select')) return;
    pointerStartRef.current = { x: e.clientX, y: e.clientY, time: Date.now() };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (pinchStartRef.current) return;
    if (!isDragging || !pointerStartRef.current) return;
    const dx = e.clientX - pointerStartRef.current.x;
    const dy = e.clientY - pointerStartRef.current.y;
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 6) {
      setDragDeltaX(dx);
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (pinchStartRef.current) {
      pointerStartRef.current = null;
      setIsDragging(false);
      setDragDeltaX(0);
      return;
    }
    if (!pointerStartRef.current) return;
    const start = pointerStartRef.current;
    pointerStartRef.current = null;
    setIsDragging(false);

    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const elapsed = Date.now() - start.time;
    const threshold = Math.min(90, stageSize.width * 0.16);

    if (Math.abs(dx) > threshold && Math.abs(dx) > Math.abs(dy)) {
      setDragDeltaX(0);
      if (dx < 0) {
        goToPage(currentPage + 1, 'next');
      } else {
        goToPage(currentPage - 1, 'prev');
      }
      return;
    }

    setDragDeltaX(0);

    // Quick tap zones: left 26% -> prev, right 26% -> next, center -> toggle chrome
    if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && elapsed < 350) {
      const rect = stageRef.current?.getBoundingClientRect();
      if (!rect) return;
      const relX = (e.clientX - rect.left) / rect.width;
      if (relX > 0.74) {
        goToPage(currentPage + 1, 'next');
      } else if (relX < 0.26) {
        goToPage(currentPage - 1, 'prev');
      } else {
        setChromeVisible((v) => !v);
      }
    }
  };

  const getTouchDistance = (touches: React.TouchList) => {
    const dx = touches[0].clientX - touches[1].clientX;
    const dy = touches[0].clientY - touches[1].clientY;
    return Math.hypot(dx, dy);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      pointerStartRef.current = null;
      setIsDragging(false);
      setDragDeltaX(0);
      pinchStartRef.current = {
        distance: Math.max(10, getTouchDistance(e.touches)),
        initialZoom: activeZoomScale,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const dist = getTouchDistance(e.touches);
      const ratio = dist / pinchStartRef.current.distance;
      const nextZoom = Math.max(
        0.75,
        Math.min(2.4, Math.round(pinchStartRef.current.initialZoom * ratio * 20) / 20)
      );
      if (Math.abs(nextZoom - activeZoomScale) >= 0.05) {
        onUpdatePreferences({
          ...preferences,
          fitMode: 'custom',
          zoomScale: nextZoom,
        });
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length < 2) {
      pinchStartRef.current = null;
    }
  };

  const handleWheelZoom = (e: React.WheelEvent) => {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      adjustZoom(e.deltaY < 0 ? 0.1 : -0.1);
    }
  };

  // Resolve visual theme colors
  const themeColors = useMemo(() => {
    if (preferences.readerThemeMode === 'sepia') {
      return {
        bg: '#EFE3C8',
        surface: '#E6D6B4',
        text: '#3A2C1D',
        muted: '#7B6750',
        border: '#D9C8A6',
      };
    }
    if (preferences.readerThemeMode === 'night') {
      if (preferences.nightPreset === 'custom') {
        return {
          bg: preferences.customNightBg,
          text: preferences.customNightText,
          surface: preferences.customNightBg,
          muted: '#94928B',
          border: '#2E2E2B',
        };
      }
      return NIGHT_PRESETS[preferences.nightPreset];
    }
    return {
      bg: '#F6F3EB',
      surface: '#EFECE3',
      text: '#252525',
      muted: '#8A8A8A',
      border: '#E4E1D8',
    };
  }, [
    preferences.readerThemeMode,
    preferences.nightPreset,
    preferences.customNightBg,
    preferences.customNightText,
  ]);

  const fontStack =
    preferences.fontFamily === 'lora'
      ? "'Lora', Georgia, serif"
      : preferences.fontFamily === 'georgia'
      ? "Georgia, 'Times New Roman', serif"
      : preferences.fontFamily === 'mono'
      ? "'JetBrains Mono', monospace"
      : "'Plus Jakarta Sans', system-ui, sans-serif";

  const progressPercent = calculateProgressPercent(currentPage, totalPages);
  const currentReflowPage = reflowPages[currentPage - 1];
  const prevReflowPage = reflowPages[currentPage - 2];
  const nextReflowPage = reflowPages[currentPage];

  // Dynamic drag curl angle (-70deg to +70deg)
  const dragRatio = Math.max(-1, Math.min(1, dragDeltaX / Math.max(240, stageSize.width * 0.65)));

  const renderReflowContent = (page: ReflowPage | undefined) => {
    if (!page) return null;
    return (
      <div
        style={{
          fontFamily: fontStack,
          fontSize: `${effectivePreferences.fontSize}px`,
          lineHeight: effectivePreferences.lineHeight,
          textAlign: effectivePreferences.textAlign,
          paddingLeft: `${effectivePreferences.marginHorizontal}px`,
          paddingRight: `${effectivePreferences.marginHorizontal}px`,
        }}
        className={`w-full mx-auto select-none ${
          activeFitMode === 'fit-width' ? 'max-w-none' : 'max-w-[820px]'
        }`}
      >
        {page.paragraphs.map((item, idx) =>
          item.isHeading ? (
            <h2
              key={idx}
              style={{
                fontSize: `${Math.round(effectivePreferences.fontSize * 1.25)}px`,
                lineHeight: 1.35,
                marginBottom: `${Math.round(effectivePreferences.fontSize * 0.9)}px`,
              }}
              className="font-semibold text-left"
            >
              {item.text}
            </h2>
          ) : (
            <p
              key={idx}
              style={{
                marginBottom: `${Math.round(effectivePreferences.fontSize * 0.72)}px`,
              }}
            >
              {item.text}
            </p>
          )
        )}
      </div>
    );
  };

  return (
    <div
      style={{
        backgroundColor: themeColors.bg,
        color: themeColors.text,
      }}
      className="fixed inset-0 z-50 flex flex-col overflow-hidden transition-colors duration-200"
    >
      {/* Brightness & Warm Night Filter Overlay (purely visual, pointer-events-none) */}
      {preferences.brightness < 100 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 bg-black"
          style={{ opacity: (100 - preferences.brightness) / 115 }}
        />
      )}
      {preferences.readerThemeMode === 'night' && preferences.nightWarmth > 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-50 bg-amber-500 mix-blend-multiply"
          style={{ opacity: preferences.nightWarmth / 160 }}
        />
      )}

      {/* Top Chrome Bar */}
      {chromeVisible && (
        <header
          style={{
            backgroundColor: themeColors.bg,
            borderColor: themeColors.border,
          }}
          className="relative z-30 flex items-center justify-between gap-3 px-3 sm:px-6 h-14 border-b shrink-0"
        >
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={async () => {
                await flushReadingMetrics(false);
                onClose();
              }}
              aria-label="Volver a la biblioteca"
              className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-medium truncate">{book.title}</div>
              <div style={{ color: themeColors.muted }} className="text-[11px] truncate">
                {currentReflowPage?.chapterTitle || book.author}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
            <button
              type="button"
              onClick={() => adjustZoom(-0.1)}
              aria-label="Alejar zoom"
              title="Alejar"
              className="min-h-[44px] min-w-[38px] sm:min-w-[44px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => {
                const nextFit: ReaderFitMode =
                  activeFitMode === 'fit-width' ? 'fit-page' : 'fit-width';
                onUpdatePreferences({
                  ...preferences,
                  fitMode: nextFit,
                  zoomScale: 1,
                });
              }}
              aria-label="Ajustar libro a la pantalla"
              title="Alternar ajuste al ancho / página completa"
              className="min-h-[44px] px-2 rounded-xl text-[11px] font-mono-tabular font-medium hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              {activeFitMode === 'custom'
                ? `${Math.round(activeZoomScale * 100)}%`
                : activeFitMode === 'fit-width'
                ? 'Ancho'
                : 'Página'}
            </button>

            <button
              type="button"
              onClick={() => adjustZoom(0.1)}
              aria-label="Acercar zoom"
              title="Acercar"
              className="min-h-[44px] min-w-[38px] sm:min-w-[44px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              <ZoomIn className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() =>
                onUpdatePreferences({
                  ...preferences,
                  readerThemeMode:
                    preferences.readerThemeMode === 'night' ? 'light' : 'night',
                })
              }
              aria-label="Alternar modo nocturno"
              title="Modo nocturno"
              className="min-h-[44px] min-w-[40px] sm:min-w-[44px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              {preferences.readerThemeMode === 'night' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setShowToc(true)}
              aria-label="Índice de capítulos"
              title="Capítulos"
              className="min-h-[44px] min-w-[40px] sm:min-w-[44px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              <List className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setShowAppearance((v) => !v)}
              aria-label="Configurar lectura, zoom y tipografía"
              title="Apariencia y zoom"
              className="min-h-[44px] min-w-[40px] sm:min-w-[44px] rounded-xl flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={() => setChromeVisible(false)}
              aria-label="Modo lectura inmersiva"
              title="Ocultar barras"
              className="hidden sm:flex min-h-[44px] min-w-[44px] rounded-xl items-center justify-center hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </header>
      )}

      {/* Subtle restore button when chrome is hidden */}
      {!chromeVisible && (
        <button
          type="button"
          onClick={() => setChromeVisible(true)}
          aria-label="Mostrar controles del lector"
          className="fixed top-3 right-3 z-40 min-h-[40px] min-w-[40px] rounded-full bg-black/15 backdrop-blur-xs flex items-center justify-center opacity-50 hover:opacity-100 cursor-pointer"
        >
          <Minimize2 className="w-4 h-4" />
        </button>
      )}

      {/* Main Book Reading Stage */}
      <main
        ref={stageRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => {
          pointerStartRef.current = null;
          pinchStartRef.current = null;
          setIsDragging(false);
          setDragDeltaX(0);
        }}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onWheel={handleWheelZoom}
        className="relative flex-1 overflow-hidden touch-pan-y select-none"
      >
        {isLoading ? (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-sm">
            <div className="w-8 h-8 rounded-full border-2 border-[#5C6B55] border-t-transparent animate-spin" />
            <span style={{ color: themeColors.muted }}>Preparando páginas del libro...</span>
          </div>
        ) : loadError ? (
          <div className="h-full flex flex-col items-center justify-center p-6 text-center max-w-md mx-auto gap-4">
            <p className="text-base font-serif-reader font-semibold">
              No se pudo abrir este libro
            </p>
            <p style={{ color: themeColors.muted }} className="text-sm leading-relaxed">
              {loadError}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#5C6B55] text-white text-sm font-medium cursor-pointer"
            >
              Volver a la biblioteca
            </button>
          </div>
        ) : preferences.continuousScroll && !parsedContent?.isFixedLayout ? (
          /* Continuous vertical reading mode */
          <div className="h-full overflow-y-auto py-8 px-2">
            <div
              style={{
                fontFamily: fontStack,
                fontSize: `${effectivePreferences.fontSize}px`,
                lineHeight: effectivePreferences.lineHeight,
                textAlign: effectivePreferences.textAlign,
                paddingLeft: `${effectivePreferences.marginHorizontal}px`,
                paddingRight: `${effectivePreferences.marginHorizontal}px`,
              }}
              className={`w-full mx-auto space-y-6 ${
                activeFitMode === 'fit-width' ? 'max-w-none' : 'max-w-[820px]'
              }`}
            >
              {parsedContent?.chapters.map((ch) => (
                <section key={ch.id} className="space-y-4 pb-8">
                  <h2
                    style={{ fontSize: `${Math.round(effectivePreferences.fontSize * 1.3)}px` }}
                    className="font-semibold text-left"
                  >
                    {ch.title}
                  </h2>
                  {ch.paragraphs.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                </section>
              ))}
            </div>
          </div>
        ) : (
          /* Physical Paginated Stage with 3D Page Curl / Fold */
          <div className="book-stage relative w-full h-full flex items-center justify-center">
            {/* Subtle center spine shadow on wide screens */}
            <div
              aria-hidden="true"
              className="pointer-events-none hidden md:block absolute inset-y-4 left-1/2 -translate-x-1/2 w-8 bg-gradient-to-r from-transparent via-black/[0.03] to-transparent"
            />

            {/* Underlying destination page preview during drag */}
            {isDragging && dragDeltaX !== 0 && !parsedContent?.isFixedLayout && (
              <div
                style={{ backgroundColor: themeColors.bg }}
                className="absolute inset-0 py-6 overflow-hidden pointer-events-none"
              >
                {dragDeltaX < 0
                  ? renderReflowContent(nextReflowPage)
                  : renderReflowContent(prevReflowPage)}
              </div>
            )}

            {/* Active Leaf with Realistic Curvature & Edge Shadow */}
            <div
              style={{
                backgroundColor: themeColors.bg,
                transform:
                  preferences.pageTurnMode === 'curl'
                    ? isDragging && dragDeltaX !== 0
                      ? `rotateY(${dragRatio * 42}deg) translateX(${dragDeltaX * 0.25}px)`
                      : turnAnim?.active
                      ? turnAnim.direction === 'next'
                        ? 'rotateY(0deg)'
                        : 'rotateY(0deg)'
                      : 'rotateY(0deg)'
                    : preferences.pageTurnMode === 'slide'
                    ? `translateX(${dragDeltaX * 0.6}px)`
                    : 'none',
                transformOrigin:
                  dragDeltaX < 0 || turnAnim?.direction === 'next'
                    ? 'left center'
                    : 'right center',
                transition: isDragging
                  ? 'none'
                  : preferences.pageTurnMode === 'none'
                  ? 'none'
                  : 'transform 300ms cubic-bezier(0.22, 1, 0.36, 1), opacity 240ms ease-out',
                boxShadow:
                  isDragging && Math.abs(dragDeltaX) > 10
                    ? dragDeltaX < 0
                      ? '24px 0 42px -12px rgba(0,0,0,0.28)'
                      : '-24px 0 42px -12px rgba(0,0,0,0.28)'
                    : 'none',
              }}
              className="book-leaf relative w-full h-full py-6 overflow-hidden"
            >
              {/* Soft curved edge highlight & shadow during curl */}
              {preferences.pageTurnMode === 'curl' &&
                (isDragging && Math.abs(dragDeltaX) > 12 ? (
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 w-16 z-20"
                    style={{
                      right: dragDeltaX < 0 ? 0 : undefined,
                      left: dragDeltaX > 0 ? 0 : undefined,
                      background:
                        dragDeltaX < 0
                          ? 'linear-gradient(to left, rgba(0,0,0,0.16), rgba(255,255,255,0.08) 45%, transparent)'
                          : 'linear-gradient(to right, rgba(0,0,0,0.16), rgba(255,255,255,0.08) 45%, transparent)',
                    }}
                  />
                ) : null)}

              {/* Turning ghost leaf overlay for snappy physical flip feedback */}
              {turnAnim?.active && preferences.pageTurnMode === 'curl' && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 z-20 animate-[pulse_280ms_ease-out]"
                  style={{
                    background:
                      turnAnim.direction === 'next'
                        ? 'linear-gradient(to left, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0.03) 22%, transparent 55%)'
                        : 'linear-gradient(to right, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0.03) 22%, transparent 55%)',
                  }}
                />
              )}

              {parsedContent?.isFixedLayout && pdfDoc ? (
                <PdfPageCanvas
                  pdfDoc={pdfDoc}
                  pageNumber={currentPage}
                  width={stageSize.width}
                  height={stageSize.height - 48}
                  invertForNight={preferences.readerThemeMode === 'night'}
                  fitMode={activeFitMode}
                  zoomScale={activeZoomScale}
                />
              ) : (
                renderReflowContent(currentReflowPage)
              )}
            </div>

            {/* Optional left/right edge navigation buttons */}
            {preferences.showNavigationButtons && (
              <>
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => goToPage(currentPage - 1, 'prev')}
                  aria-label="Página anterior"
                  className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-20 w-10 h-14 rounded-xl items-center justify-center opacity-30 hover:opacity-90 disabled:opacity-0 bg-black/5 dark:bg-white/5 transition-opacity cursor-pointer"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  disabled={currentPage >= totalPages}
                  onClick={() => goToPage(currentPage + 1, 'next')}
                  aria-label="Página siguiente"
                  className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-20 w-10 h-14 rounded-xl items-center justify-center opacity-30 hover:opacity-90 disabled:opacity-0 bg-black/5 dark:bg-white/5 transition-opacity cursor-pointer"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}
          </div>
        )}

        {/* Finish-of-book completion prompt */}
        {!isLoading && !loadError && currentPage >= totalPages && book.status !== 'FINISHED' && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30">
            <button
              type="button"
              onClick={() => flushReadingMetrics(true)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#5C6B55] text-white text-xs sm:text-sm font-medium shadow-lg flex items-center gap-2 cursor-pointer"
            >
              <BookCheck className="w-4 h-4" />
              <span>Has llegado al final · Marcar libro como terminado</span>
            </button>
          </div>
        )}
      </main>

      {/* Persistent Bottom Progress Bar */}
      <footer
        style={{
          backgroundColor: themeColors.bg,
          borderColor: themeColors.border,
        }}
        className={`relative z-30 border-t px-4 sm:px-8 transition-all duration-200 shrink-0 ${
          chromeVisible ? 'py-2.5' : 'py-1.5 opacity-80'
        }`}
      >
        <div className="max-w-3xl mx-auto space-y-1.5">
          {chromeVisible && (
            <input
              type="range"
              min={1}
              max={totalPages}
              value={currentPage}
              onChange={(e) => goToPage(Number(e.target.value))}
              aria-label="Deslizador de páginas"
              className="w-full accent-[#5C6B55] h-1.5 cursor-pointer"
            />
          )}
          <div className="flex items-center justify-between gap-4 text-xs tabular-nums">
            <span className="font-medium">
              Página {currentPage} de {totalPages} — {progressPercent.toFixed(1)}% leído
            </span>
            <div className="w-24 sm:w-40 h-1.5 rounded-full bg-black/10 dark:bg-white/15 overflow-hidden">
              <div
                className="h-full bg-[#5C6B55] rounded-full transition-all duration-150"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
          </div>
        </div>
      </footer>

      {/* Table of Contents Drawer */}
      {showToc && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex justify-end"
          role="dialog"
          aria-modal="true"
        >
          <div
            style={{ backgroundColor: themeColors.bg, color: themeColors.text }}
            className="w-full max-w-sm h-full flex flex-col border-l border-black/10 dark:border-white/10 shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-black/10 dark:border-white/10">
              <h2 className="font-serif-reader font-semibold text-base">Índice de capítulos</h2>
              <button
                type="button"
                onClick={() => setShowToc(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-black/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-black/5 dark:divide-white/5 p-2">
              {parsedContent?.chapters.map((ch, idx) => {
                const targetPage = parsedContent.isFixedLayout
                  ? 1
                  : findPageForOffset(reflowPages, ch.startOffset);
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      goToPage(targetPage);
                      setShowToc(false);
                    }}
                    className="w-full text-left px-4 py-3 rounded-xl hover:bg-black/5 dark:hover:bg-white/5 flex items-center justify-between gap-3 cursor-pointer"
                  >
                    <span className="text-sm line-clamp-2">
                      {idx + 1}. {ch.title}
                    </span>
                    <span
                      style={{ color: themeColors.muted }}
                      className="text-xs font-mono-tabular shrink-0"
                    >
                      p. {targetPage}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Appearance & Customizable Night Mode Sheet */}
      {showAppearance && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            style={{ backgroundColor: themeColors.bg, color: themeColors.text }}
            className="w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-t-3xl sm:rounded-2xl border border-black/15 dark:border-white/15 p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif-reader font-semibold text-lg">
                Experiencia de lectura y modo nocturno
              </h2>
              <button
                type="button"
                onClick={() => setShowAppearance(false)}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-black/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Zoom & Screen Fit Controls */}
            <div className="space-y-2.5 p-3.5 rounded-xl border border-black/10 dark:border-white/10">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium">Zoom y ajuste a pantalla</span>
                <span className="font-mono-tabular opacity-75">
                  {activeFitMode === 'custom'
                    ? `${Math.round(activeZoomScale * 100)}%`
                    : activeFitMode === 'fit-width'
                    ? 'Ajustado al ancho'
                    : 'Página completa'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'fit-width', label: 'Ajustar al ancho' },
                    { id: 'fit-page', label: 'Página completa' },
                    { id: 'custom', label: 'Zoom manual' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() =>
                      onUpdatePreferences({
                        ...preferences,
                        fitMode: mode.id,
                        zoomScale: mode.id === 'custom' ? activeZoomScale : 1,
                      })
                    }
                    className={`min-h-[40px] px-2 rounded-xl text-[11px] font-medium border cursor-pointer ${
                      activeFitMode === mode.id
                        ? 'border-[#5C6B55] bg-[#5C6B55]/15'
                        : 'border-black/15 dark:border-white/15'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => adjustZoom(-0.1)}
                  aria-label="Reducir zoom"
                  className="min-h-[38px] min-w-[38px] rounded-lg border border-black/15 dark:border-white/15 flex items-center justify-center cursor-pointer"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  min={0.75}
                  max={2.4}
                  step={0.05}
                  value={activeZoomScale}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...preferences,
                      fitMode: 'custom',
                      zoomScale: Number(e.target.value),
                    })
                  }
                  aria-label="Nivel de zoom"
                  className="flex-1 accent-[#5C6B55]"
                />
                <button
                  type="button"
                  onClick={() => adjustZoom(0.1)}
                  aria-label="Aumentar zoom"
                  className="min-h-[38px] min-w-[38px] rounded-lg border border-black/15 dark:border-white/15 flex items-center justify-center cursor-pointer"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onUpdatePreferences({
                      ...preferences,
                      fitMode: 'fit-width',
                      zoomScale: 1,
                    })
                  }
                  title="Restablecer ajuste"
                  aria-label="Restablecer ajuste"
                  className="min-h-[38px] min-w-[38px] rounded-lg border border-black/15 dark:border-white/15 flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] opacity-65">
                También puedes pellizcar con dos dedos sobre la página para ajustar el tamaño en tu teléfono.
              </p>
            </div>

            {/* Theme Modes */}
            <div className="space-y-2">
              <div className="text-xs font-medium opacity-75">Modo de papel</div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'light', label: 'Papel cálido', bg: '#F6F3EB', fg: '#252525' },
                    { id: 'sepia', label: 'Sepia clásico', bg: '#EFE3C8', fg: '#3A2C1D' },
                    { id: 'night', label: 'Nocturno', bg: '#1C1C1A', fg: '#E2DFD5' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() =>
                      onUpdatePreferences({ ...preferences, readerThemeMode: mode.id })
                    }
                    style={{ backgroundColor: mode.bg, color: mode.fg }}
                    className={`min-h-[44px] rounded-xl text-xs font-medium border-2 cursor-pointer ${
                      preferences.readerThemeMode === mode.id
                        ? 'border-[#5C6B55]'
                        : 'border-black/15'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Customizable Night Mode Presets & Color Pickers */}
            {preferences.readerThemeMode === 'night' && (
              <div className="p-4 rounded-xl border border-white/10 bg-black/20 space-y-3">
                <div className="text-xs font-medium">Personalización de modo nocturno</div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(Object.keys(NIGHT_PRESETS) as Exclude<NightPresetId, 'custom'>[]).map(
                    (presetId) => (
                      <button
                        key={presetId}
                        type="button"
                        onClick={() =>
                          onUpdatePreferences({ ...preferences, nightPreset: presetId })
                        }
                        className={`min-h-[38px] px-2.5 rounded-lg text-xs border cursor-pointer ${
                          preferences.nightPreset === presetId
                            ? 'border-[#7D9174] bg-[#5C6B55]/25'
                            : 'border-white/10'
                        }`}
                      >
                        {NIGHT_PRESETS[presetId].label}
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onUpdatePreferences({ ...preferences, nightPreset: 'custom' })
                    }
                    className={`min-h-[38px] px-2.5 rounded-lg text-xs border cursor-pointer ${
                      preferences.nightPreset === 'custom'
                        ? 'border-[#7D9174] bg-[#5C6B55]/25'
                        : 'border-white/10'
                    }`}
                  >
                    Colores propios
                  </button>
                </div>

                {preferences.nightPreset === 'custom' && (
                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <label className="text-xs flex items-center justify-between gap-2">
                      <span>Fondo</span>
                      <input
                        type="color"
                        value={preferences.customNightBg}
                        onChange={(e) =>
                          onUpdatePreferences({
                            ...preferences,
                            customNightBg: e.target.value,
                          })
                        }
                        className="w-9 h-7 rounded cursor-pointer"
                      />
                    </label>
                    <label className="text-xs flex items-center justify-between gap-2">
                      <span>Texto</span>
                      <input
                        type="color"
                        value={preferences.customNightText}
                        onChange={(e) =>
                          onUpdatePreferences({
                            ...preferences,
                            customNightText: e.target.value,
                          })
                        }
                        className="w-9 h-7 rounded cursor-pointer"
                      />
                    </label>
                  </div>
                )}

                <label className="block space-y-1">
                  <div className="flex justify-between text-xs tabular-nums">
                    <span>Filtro cálido luz azul</span>
                    <span>{preferences.nightWarmth}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={60}
                    value={preferences.nightWarmth}
                    onChange={(e) =>
                      onUpdatePreferences({
                        ...preferences,
                        nightWarmth: Number(e.target.value),
                      })
                    }
                    className="w-full accent-[#7D9174]"
                  />
                </label>
              </div>
            )}

            {/* Brightness */}
            <label className="block space-y-1">
              <div className="flex justify-between text-xs tabular-nums">
                <span>Brillo de lectura</span>
                <span>{preferences.brightness}%</span>
              </div>
              <input
                type="range"
                min={40}
                max={100}
                value={preferences.brightness}
                onChange={(e) =>
                  onUpdatePreferences({ ...preferences, brightness: Number(e.target.value) })
                }
                className="w-full accent-[#5C6B55]"
              />
            </label>

            {/* Typography */}
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1 text-xs">
                <span>Tipografía</span>
                <select
                  value={preferences.fontFamily}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...preferences,
                      fontFamily: e.target.value as ReaderPreferences['fontFamily'],
                    })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent"
                >
                  <option value="lora">Lora (Libro clásica)</option>
                  <option value="georgia">Georgia (Editorial)</option>
                  <option value="sans">Plus Jakarta (Limpia)</option>
                  <option value="mono">Monoespaciada</option>
                </select>
              </label>

              <label className="space-y-1 text-xs">
                <span>Alineación</span>
                <select
                  value={preferences.textAlign}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...preferences,
                      textAlign: e.target.value as ReaderPreferences['textAlign'],
                    })
                  }
                  className="w-full min-h-[40px] px-2.5 rounded-lg border border-black/15 dark:border-white/15 bg-transparent"
                >
                  <option value="justify">Justificado</option>
                  <option value="left">Izquierda</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums">
              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Letra</span>
                  <span>{preferences.fontSize}px</span>
                </div>
                <input
                  type="range"
                  min={14}
                  max={28}
                  value={preferences.fontSize}
                  onChange={(e) =>
                    onUpdatePreferences({ ...preferences, fontSize: Number(e.target.value) })
                  }
                  className="w-full accent-[#5C6B55]"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Interlineado</span>
                  <span>{preferences.lineHeight.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min={1.3}
                  max={2.2}
                  step={0.05}
                  value={preferences.lineHeight}
                  onChange={(e) =>
                    onUpdatePreferences({ ...preferences, lineHeight: Number(e.target.value) })
                  }
                  className="w-full accent-[#5C6B55]"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between">
                  <span>Márgenes</span>
                  <span>{preferences.marginHorizontal}px</span>
                </div>
                <input
                  type="range"
                  min={16}
                  max={72}
                  step={4}
                  value={preferences.marginHorizontal}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...preferences,
                      marginHorizontal: Number(e.target.value),
                    })
                  }
                  className="w-full accent-[#5C6B55]"
                />
              </label>
            </div>

            {/* Page Turn Animation & Mode */}
            <div className="space-y-2 pt-2 border-t border-black/10 dark:border-white/10">
              <div className="text-xs font-medium opacity-75">Paso de página</div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'curl', label: 'Curvatura 3D' },
                    { id: 'slide', label: 'Deslizamiento' },
                    { id: 'none', label: 'Sin animación' },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() =>
                      onUpdatePreferences({ ...preferences, pageTurnMode: mode.id })
                    }
                    className={`min-h-[40px] rounded-xl text-xs font-medium border cursor-pointer ${
                      preferences.pageTurnMode === mode.id
                        ? 'border-[#5C6B55] bg-[#5C6B55]/15'
                        : 'border-black/15 dark:border-white/15'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <label className="flex items-center justify-between pt-2 text-xs cursor-pointer">
                <span>Lectura continua (desplazamiento vertical)</span>
                <input
                  type="checkbox"
                  checked={preferences.continuousScroll}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...preferences,
                      continuousScroll: e.target.checked,
                    })
                  }
                  className="accent-[#5C6B55] w-4 h-4"
                />
              </label>

              <label className="flex items-center justify-between pt-1 text-xs cursor-pointer">
                <span>Mostrar botones laterales de paso de página</span>
                <input
                  type="checkbox"
                  checked={preferences.showNavigationButtons}
                  onChange={(e) =>
                    onUpdatePreferences({
                      ...preferences,
                      showNavigationButtons: e.target.checked,
                    })
                  }
                  className="accent-[#5C6B55] w-4 h-4"
                />
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
