import type { ParsedBookContent, ReaderPreferences, ReflowPage } from '../types/reader';

/**
 * Real viewport-calibrated reflow paginator.
 * Measures paragraph heights in an offscreen clone matching the exact reader typography,
 * font size, line height, and available column dimensions so pages never clip mid-line
 * and total page counts adapt dynamically while preserving exact character offset.
 */
export function paginateReflowBook(
  content: ParsedBookContent,
  prefs: ReaderPreferences,
  viewportWidth: number,
  viewportHeight: number
): ReflowPage[] {
  if (content.isFixedLayout) {
    return [];
  }

  const safeWidth = Math.max(260, viewportWidth - prefs.marginHorizontal * 2);
  const safeHeight = Math.max(220, viewportHeight);

  const fontStack =
    prefs.fontFamily === 'lora'
      ? "'Lora', Georgia, serif"
      : prefs.fontFamily === 'georgia'
      ? "Georgia, 'Times New Roman', serif"
      : prefs.fontFamily === 'mono'
      ? "'JetBrains Mono', monospace"
      : "'Plus Jakarta Sans', system-ui, sans-serif";

  const measurer = document.createElement('div');
  measurer.style.position = 'fixed';
  measurer.style.left = '-99999px';
  measurer.style.top = '0';
  measurer.style.visibility = 'hidden';
  measurer.style.width = `${safeWidth}px`;
  measurer.style.fontFamily = fontStack;
  measurer.style.fontSize = `${prefs.fontSize}px`;
  measurer.style.lineHeight = String(prefs.lineHeight);
  measurer.style.textAlign = prefs.textAlign;
  measurer.style.wordBreak = 'normal';
  measurer.style.overflowWrap = 'break-word';
  document.body.appendChild(measurer);

  const pages: ReflowPage[] = [];
  let currentItems: { text: string; isHeading?: boolean }[] = [];
  let currentHeight = 0;
  let currentChapterTitle = content.chapters[0]?.title || content.title;
  let pageStartOffset = 0;
  let runningOffset = 0;

  const paragraphGap = Math.round(prefs.fontSize * 0.72);
  const headingExtra = Math.round(prefs.fontSize * 0.9);

  const measureBlock = (text: string, isHeading: boolean): number => {
    const el = document.createElement(isHeading ? 'h2' : 'p');
    el.style.margin = '0';
    if (isHeading) {
      el.style.fontSize = `${Math.round(prefs.fontSize * 1.25)}px`;
      el.style.fontWeight = '600';
      el.style.lineHeight = '1.35';
      el.style.marginBottom = `${headingExtra}px`;
    } else {
      el.style.marginBottom = `${paragraphGap}px`;
    }
    el.textContent = text;
    measurer.appendChild(el);
    const height = el.getBoundingClientRect().height + (isHeading ? headingExtra : paragraphGap);
    measurer.removeChild(el);
    return height;
  };

  const splitLongParagraph = (para: string, maxAvailHeight: number): string[] => {
    const words = para.split(' ');
    if (words.length <= 1) return [para];
    const chunks: string[] = [];
    let low = 1;
    let remaining = words;

    while (remaining.length > 0) {
      let lo = 1;
      let hi = remaining.length;
      let best = 1;
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        const candidate = remaining.slice(0, mid).join(' ');
        const h = measureBlock(candidate, false);
        if (h <= maxAvailHeight) {
          best = mid;
          lo = mid + 1;
        } else {
          hi = mid - 1;
        }
      }
      low = Math.max(1, best);
      chunks.push(remaining.slice(0, low).join(' '));
      remaining = remaining.slice(low);
    }
    return chunks;
  };

  const commitPage = (endOffset: number) => {
    if (currentItems.length === 0) return;
    pages.push({
      pageNumber: pages.length + 1,
      chapterTitle: currentChapterTitle,
      paragraphs: currentItems,
      startOffset: pageStartOffset,
      endOffset,
    });
    currentItems = [];
    currentHeight = 0;
    pageStartOffset = endOffset;
  };

  try {
    for (let cIdx = 0; cIdx < content.chapters.length; cIdx += 1) {
      const ch = content.chapters[cIdx];
      // Start new chapter cleanly on a fresh page after chapter 1
      if (cIdx > 0 && currentItems.length > 0) {
        commitPage(runningOffset);
      }
      currentChapterTitle = ch.title;

      for (let pIdx = 0; pIdx < ch.paragraphs.length; pIdx += 1) {
        const rawText = ch.paragraphs[pIdx];
        const isHeading = pIdx === 0 && rawText.length < 110;
        const blockH = measureBlock(rawText, isHeading);

        if (blockH > safeHeight && !isHeading) {
          if (currentItems.length > 0 && safeHeight - currentHeight < prefs.fontSize * 3) {
            commitPage(runningOffset);
          }
          const availFirst = Math.max(prefs.fontSize * 3, safeHeight - currentHeight);
          const firstPass = splitLongParagraph(rawText, availFirst);
          const firstChunk = firstPass[0];
          currentItems.push({ text: firstChunk });
          runningOffset += firstChunk.length + 1;
          commitPage(runningOffset);

          const restText = firstPass.slice(1).join(' ');
          if (restText) {
            const chunks = splitLongParagraph(restText, safeHeight);
            for (const chunk of chunks) {
              const chH = measureBlock(chunk, false);
              if (currentHeight + chH > safeHeight && currentItems.length > 0) {
                commitPage(runningOffset);
              }
              currentItems.push({ text: chunk });
              currentHeight += chH;
              runningOffset += chunk.length + 1;
            }
          }
          continue;
        }

        if (currentHeight + blockH > safeHeight && currentItems.length > 0) {
          commitPage(runningOffset);
        }

        currentItems.push({ text: rawText, isHeading });
        currentHeight += blockH;
        runningOffset += rawText.length + 1;
      }
    }

    if (currentItems.length > 0) {
      commitPage(runningOffset);
    }
  } finally {
    document.body.removeChild(measurer);
  }

  return pages.length > 0
    ? pages
    : [
        {
          pageNumber: 1,
          chapterTitle: content.title,
          paragraphs: [{ text: 'Sin contenido visible.' }],
          startOffset: 0,
          endOffset: 1,
        },
      ];
}

export function findPageForOffset(pages: ReflowPage[], offset: number): number {
  if (pages.length === 0) return 1;
  if (offset <= 0) return 1;
  for (let i = 0; i < pages.length; i += 1) {
    if (offset >= pages[i].startOffset && offset <= pages[i].endOffset) {
      return pages[i].pageNumber;
    }
  }
  return pages[pages.length - 1].pageNumber;
}
