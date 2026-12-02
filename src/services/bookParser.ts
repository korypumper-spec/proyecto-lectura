import JSZip from 'jszip';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { BookChapter, BookFormat, ParsedBookContent } from '../types/reader';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export class BookParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BookParseError';
  }
}

export const SUPPORTED_EXTENSIONS = ['epub', 'pdf', 'txt', 'html', 'htm', 'fb2'] as const;

export function detectBookFormat(fileName: string): {
  format: BookFormat | 'UNSUPPORTED';
  extension: string;
  unsupportedReason?: string;
} {
  const cleanName = fileName.trim();
  const dotIdx = cleanName.lastIndexOf('.');
  const ext = dotIdx >= 0 ? cleanName.slice(dotIdx + 1).toLowerCase() : '';

  switch (ext) {
    case 'epub':
      return { format: 'EPUB', extension: ext };
    case 'pdf':
      return { format: 'PDF', extension: ext };
    case 'txt':
      return { format: 'TXT', extension: ext };
    case 'html':
    case 'htm':
      return { format: 'HTML', extension: ext };
    case 'fb2':
      return { format: 'FB2', extension: ext };
    case 'mobi':
    case 'azw':
    case 'azw3':
    case 'kfx':
      return {
        format: 'UNSUPPORTED',
        extension: ext,
        unsupportedReason: `El formato propietario .${ext.toUpperCase()} aún no cuenta con motor integrado o puede incluir protección DRM. Convierte el archivo a EPUB o PDF sin DRM para leerlo localmente.`,
      };
    default:
      return {
        format: 'UNSUPPORTED',
        extension: ext || 'desconocido',
        unsupportedReason: `Formato no compatible (.${ext || '?'}). Formatos admitidos: EPUB, PDF, TXT, HTML y FB2.`,
      };
  }
}

export function computeBookFingerprint(fileName: string, fileSize: number): string {
  return `${fileName.toLowerCase()}::${fileSize}`;
}

function cleanFileTitle(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || 'Libro sin título';
}

function decodeTextSafe(buffer: ArrayBuffer): string {
  const utf8 = new TextDecoder('utf-8', { fatal: false }).decode(buffer);
  const replacementCount = (utf8.match(/\uFFFD/g) || []).length;
  if (replacementCount > 8) {
    try {
      return new TextDecoder('windows-1252').decode(buffer);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

function normalizePath(baseDir: string, relativePath: string): string {
  const cleaned = relativePath.split('#')[0].split('?')[0];
  if (!baseDir) return cleaned.replace(/^\/+/, '');
  const stack = baseDir.split('/').filter(Boolean);
  for (const part of cleaned.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') stack.pop();
    else stack.push(part);
  }
  return stack.join('/');
}

function extractParagraphsFromDocument(doc: Document): string[] {
  // Security & privacy: remove active/executable tags strictly without executing any code
  const dangerous = doc.querySelectorAll('script, style, noscript, iframe, object, embed, svg');
  dangerous.forEach((node) => node.remove());

  const blocks = doc.querySelectorAll('h1, h2, h3, h4, p, li, blockquote, pre');
  const paragraphs: string[] = [];

  if (blocks.length > 0) {
    blocks.forEach((el) => {
      // Skip nested blocks whose parent is already captured
      if (el.closest('p, blockquote, li') && el.closest('p, blockquote, li') !== el) return;
      const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
      if (text.length > 0) {
        paragraphs.push(text);
      }
    });
  } else if (doc.body) {
    const raw = (doc.body.textContent || '').split(/\n{2,}/);
    for (const chunk of raw) {
      const text = chunk.replace(/\s+/g, ' ').trim();
      if (text.length > 0) paragraphs.push(text);
    }
  }

  return paragraphs;
}

async function resizeCoverDataUrl(blob: Blob): Promise<string | undefined> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const maxWidth = 420;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(url);
          resolve(undefined);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        URL.revokeObjectURL(url);
        resolve(dataUrl);
      } catch {
        URL.revokeObjectURL(url);
        resolve(undefined);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(undefined);
    };
    img.src = url;
  });
}

async function parseEpub(
  buffer: ArrayBuffer,
  fileName: string
): Promise<{ content: ParsedBookContent; coverDataUrl?: string }> {
  let zip: JSZip;
  try {
    zip = await JSZip.loadAsync(buffer);
  } catch {
    throw new BookParseError('El archivo EPUB está dañado o no es un archivo ZIP válido.');
  }

  if (zip.file('META-INF/encryption.xml') || zip.file('META-INF/rights.xml')) {
    const encXml = await zip.file('META-INF/encryption.xml')?.async('string');
    if (encXml && (encXml.includes('EncryptedKey') || encXml.includes('adept') || encXml.includes('rights'))) {
      throw new BookParseError(
        'Este libro EPUB está protegido con DRM. Un Respiro Lector respeta las protecciones y no elude cifrados DRM.'
      );
    }
  }

  const containerEntry = zip.file('META-INF/container.xml');
  if (!containerEntry) {
    throw new BookParseError('El archivo EPUB no contiene META-INF/container.xml válido.');
  }

  const parser = new DOMParser();
  const containerDoc = parser.parseFromString(await containerEntry.async('string'), 'application/xml');
  const rootfileEl = containerDoc.querySelector('rootfile');
  const opfPath = rootfileEl?.getAttribute('full-path');
  if (!opfPath) {
    throw new BookParseError('No se encontró el archivo OPF principal dentro del EPUB.');
  }

  const opfFile = zip.file(opfPath);
  if (!opfFile) {
    throw new BookParseError('El manifiesto OPF del EPUB está ausente o dañado.');
  }

  const opfDoc = parser.parseFromString(await opfFile.async('string'), 'application/xml');
  const opfDir = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/')) : '';

  const titleNode = opfDoc.getElementsByTagNameNS('*', 'title')[0] || opfDoc.querySelector('title');
  const creatorNode =
    opfDoc.getElementsByTagNameNS('*', 'creator')[0] || opfDoc.querySelector('creator');

  const title = titleNode?.textContent?.trim() || cleanFileTitle(fileName);
  const author = creatorNode?.textContent?.trim() || 'Autor desconocido';

  // Manifest lookup
  const manifestMap = new Map<string, { href: string; mediaType: string; properties: string }>();
  opfDoc.querySelectorAll('manifest > item').forEach((item) => {
    const id = item.getAttribute('id') || '';
    const href = item.getAttribute('href') || '';
    const mediaType = item.getAttribute('media-type') || '';
    const properties = item.getAttribute('properties') || '';
    if (id && href) {
      manifestMap.set(id, { href: decodeURIComponent(href), mediaType, properties });
    }
  });

  // Cover extraction
  let coverHref: string | undefined;
  const metaCover = opfDoc.querySelector('metadata meta[name="cover"]')?.getAttribute('content');
  if (metaCover && manifestMap.has(metaCover)) {
    coverHref = manifestMap.get(metaCover)?.href;
  }
  if (!coverHref) {
    for (const [id, entry] of manifestMap.entries()) {
      if (
        entry.properties.includes('cover-image') ||
        (entry.mediaType.startsWith('image/') && id.toLowerCase().includes('cover'))
      ) {
        coverHref = entry.href;
        break;
      }
    }
  }

  let coverDataUrl: string | undefined;
  if (coverHref) {
    const fullCoverPath = normalizePath(opfDir, coverHref);
    const coverEntry = zip.file(fullCoverPath);
    if (coverEntry) {
      const coverBlob = await coverEntry.async('blob');
      coverDataUrl = await resizeCoverDataUrl(coverBlob);
    }
  }

  // Spine chapters
  const spineIds: string[] = [];
  opfDoc.querySelectorAll('spine > itemref').forEach((ref) => {
    const idref = ref.getAttribute('idref');
    if (idref) spineIds.push(idref);
  });

  const chapters: BookChapter[] = [];
  let runningOffset = 0;

  for (let idx = 0; idx < spineIds.length; idx += 1) {
    const item = manifestMap.get(spineIds[idx]);
    if (!item) continue;
    const chapterPath = normalizePath(opfDir, item.href);
    const entry = zip.file(chapterPath);
    if (!entry) continue;

    const rawHtml = await entry.async('string');
    const doc = parser.parseFromString(rawHtml, 'text/html');
    const paragraphs = extractParagraphsFromDocument(doc);
    if (paragraphs.length === 0) continue;

    const headingEl = doc.querySelector('h1, h2, h3, title');
    const chapterTitle =
      headingEl?.textContent?.replace(/\s+/g, ' ').trim() || `Sección ${chapters.length + 1}`;
    const charLength = paragraphs.reduce((acc, p) => acc + p.length + 1, 0);

    chapters.push({
      id: `ch-${idx + 1}`,
      title: chapterTitle,
      paragraphs,
      startOffset: runningOffset,
      endOffset: runningOffset + charLength,
    });
    runningOffset += charLength;
  }

  if (chapters.length === 0) {
    throw new BookParseError('El EPUB no contiene texto legible.');
  }

  return {
    content: {
      title,
      author,
      format: 'EPUB',
      isFixedLayout: false,
      chapters,
      fullTextLength: runningOffset,
    },
    coverDataUrl,
  };
}

async function parsePdf(
  buffer: ArrayBuffer,
  fileName: string
): Promise<{ content: ParsedBookContent; coverDataUrl?: string }> {
  let pdfDoc: pdfjsLib.PDFDocumentProxy;
  try {
    const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer.slice(0)) });
    pdfDoc = await loadingTask.promise;
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('password')) {
      throw new BookParseError(
        'Este PDF está protegido con contraseña o cifrado. No se admite su lectura sin desbloquear.'
      );
    }
    throw new BookParseError('No se pudo abrir el PDF. El archivo podría estar dañado.');
  }

  if (pdfDoc.numPages <= 0) {
    throw new BookParseError('El documento PDF está vacío.');
  }

  let title = cleanFileTitle(fileName);
  let author = 'Autor desconocido';
  try {
    const meta = await pdfDoc.getMetadata();
    const info = meta?.info as Record<string, unknown> | undefined;
    if (info?.Title && typeof info.Title === 'string' && info.Title.trim()) {
      title = info.Title.trim();
    }
    if (info?.Author && typeof info.Author === 'string' && info.Author.trim()) {
      author = info.Author.trim();
    }
  } catch {
    // Metadata optional
  }

  // Render page 1 thumbnail as cover
  let coverDataUrl: string | undefined;
  try {
    const page1 = await pdfDoc.getPage(1);
    const viewport = page1.getViewport({ scale: 0.6 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      await page1.render({ canvasContext: ctx, viewport, canvas }).promise;
      coverDataUrl = canvas.toDataURL('image/jpeg', 0.8);
    }
  } catch {
    // Cover fallback handled by typographic cover
  }

  const numPages = pdfDoc.numPages;
  await (pdfDoc as unknown as { destroy?: () => Promise<void> }).destroy?.();

  return {
    content: {
      title,
      author,
      format: 'PDF',
      isFixedLayout: true,
      chapters: [
        {
          id: 'pdf-doc',
          title,
          paragraphs: [],
          startOffset: 0,
          endOffset: numPages,
        },
      ],
      fullTextLength: numPages,
      pdfPageCount: numPages,
    },
    coverDataUrl,
  };
}

function parseTxt(buffer: ArrayBuffer, fileName: string): ParsedBookContent {
  const raw = decodeTextSafe(buffer).trim();
  if (!raw) {
    throw new BookParseError('El archivo TXT está vacío.');
  }

  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const chapters: BookChapter[] = [];
  let currentTitle = 'Inicio';
  let currentParagraphs: string[] = [];
  let bufferPara: string[] = [];
  let runningOffset = 0;

  const headingRegex = /^(cap[íi]tulo|chapter|libro|parte)\s+[\dIVXLCDM]+/i;

  const flushParagraph = () => {
    if (bufferPara.length > 0) {
      const joined = bufferPara.join(' ').replace(/\s+/g, ' ').trim();
      if (joined) currentParagraphs.push(joined);
      bufferPara = [];
    }
  };

  const flushChapter = () => {
    flushParagraph();
    if (currentParagraphs.length > 0) {
      const charLength = currentParagraphs.reduce((acc, p) => acc + p.length + 1, 0);
      chapters.push({
        id: `txt-${chapters.length + 1}`,
        title: currentTitle,
        paragraphs: currentParagraphs,
        startOffset: runningOffset,
        endOffset: runningOffset + charLength,
      });
      runningOffset += charLength;
      currentParagraphs = [];
    }
  };

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      flushParagraph();
      continue;
    }
    if (headingRegex.test(trimmed) && currentParagraphs.length > 2) {
      flushChapter();
      currentTitle = trimmed;
      currentParagraphs.push(trimmed);
    } else {
      bufferPara.push(trimmed);
    }
  }
  flushChapter();

  if (chapters.length === 0) {
    throw new BookParseError('El archivo TXT no contiene texto legible.');
  }

  return {
    title: cleanFileTitle(fileName),
    author: 'Texto local',
    format: 'TXT',
    isFixedLayout: false,
    chapters,
    fullTextLength: runningOffset,
  };
}

function parseHtml(buffer: ArrayBuffer, fileName: string): ParsedBookContent {
  const raw = decodeTextSafe(buffer).trim();
  if (!raw) {
    throw new BookParseError('El archivo HTML está vacío.');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(raw, 'text/html');
  const title = doc.querySelector('title')?.textContent?.trim() || cleanFileTitle(fileName);
  const authorMeta =
    doc.querySelector('meta[name="author"]')?.getAttribute('content')?.trim() || 'Documento HTML';

  const paragraphs = extractParagraphsFromDocument(doc);
  if (paragraphs.length === 0) {
    throw new BookParseError('El documento HTML no contiene contenido legible.');
  }

  const charLength = paragraphs.reduce((acc, p) => acc + p.length + 1, 0);
  return {
    title,
    author: authorMeta,
    format: 'HTML',
    isFixedLayout: false,
    chapters: [
      {
        id: 'html-1',
        title,
        paragraphs,
        startOffset: 0,
        endOffset: charLength,
      },
    ],
    fullTextLength: charLength,
  };
}

async function parseFb2(
  buffer: ArrayBuffer,
  fileName: string
): Promise<{ content: ParsedBookContent; coverDataUrl?: string }> {
  const raw = decodeTextSafe(buffer).trim();
  if (!raw) {
    throw new BookParseError('El archivo FB2 está vacío.');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(raw, 'application/xml');
  if (doc.querySelector('parsererror')) {
    throw new BookParseError('El archivo FB2 tiene un formato XML dañado o inválido.');
  }

  const title =
    doc.querySelector('description title-info book-title')?.textContent?.trim() ||
    cleanFileTitle(fileName);

  const firstName =
    doc.querySelector('description title-info author first-name')?.textContent?.trim() || '';
  const lastName =
    doc.querySelector('description title-info author last-name')?.textContent?.trim() || '';
  const author = [firstName, lastName].filter(Boolean).join(' ') || 'Autor desconocido';

  // Embedded cover binary
  let coverDataUrl: string | undefined;
  const coverRef = doc
    .querySelector('description title-info coverpage image')
    ?.getAttribute('l:href') ||
    doc.querySelector('description title-info coverpage image')?.getAttribute('xlink:href');
  if (coverRef) {
    const cleanId = coverRef.replace(/^#/, '');
    const binaryEl = Array.from(doc.querySelectorAll('binary')).find(
      (b) => b.getAttribute('id') === cleanId
    );
    if (binaryEl?.textContent) {
      const contentType = binaryEl.getAttribute('content-type') || 'image/jpeg';
      const cleanedB64 = binaryEl.textContent.replace(/\s+/g, '');
      coverDataUrl = `data:${contentType};base64,${cleanedB64}`;
    }
  }

  const sections = Array.from(doc.querySelectorAll('body > section'));
  const chapters: BookChapter[] = [];
  let runningOffset = 0;

  const extractSection = (sec: Element, index: number) => {
    const secTitle =
      sec.querySelector(':scope > title')?.textContent?.replace(/\s+/g, ' ').trim() ||
      `Capítulo ${index + 1}`;
    const paras = Array.from(sec.querySelectorAll('p, v, subtitle'))
      .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (paras.length === 0) return;
    const charLength = paras.reduce((acc, p) => acc + p.length + 1, 0);
    chapters.push({
      id: `fb2-${chapters.length + 1}`,
      title: secTitle,
      paragraphs: paras,
      startOffset: runningOffset,
      endOffset: runningOffset + charLength,
    });
    runningOffset += charLength;
  };

  if (sections.length > 0) {
    sections.forEach(extractSection);
  } else {
    const fallbackParas = Array.from(doc.querySelectorAll('body p'))
      .map((el) => (el.textContent || '').replace(/\s+/g, ' ').trim())
      .filter(Boolean);
    if (fallbackParas.length > 0) {
      const charLength = fallbackParas.reduce((acc, p) => acc + p.length + 1, 0);
      chapters.push({
        id: 'fb2-1',
        title,
        paragraphs: fallbackParas,
        startOffset: 0,
        endOffset: charLength,
      });
      runningOffset = charLength;
    }
  }

  if (chapters.length === 0) {
    throw new BookParseError('El archivo FB2 no contiene capítulos legibles.');
  }

  return {
    content: {
      title,
      author,
      format: 'FB2',
      isFixedLayout: false,
      chapters,
      fullTextLength: runningOffset,
    },
    coverDataUrl,
  };
}

export async function parseBookBuffer(
  buffer: ArrayBuffer,
  fileName: string,
  format: BookFormat
): Promise<{ content: ParsedBookContent; coverDataUrl?: string }> {
  if (!buffer || buffer.byteLength === 0) {
    throw new BookParseError('El archivo seleccionado está vacío (0 bytes).');
  }

  switch (format) {
    case 'EPUB':
      return parseEpub(buffer, fileName);
    case 'PDF':
      return parsePdf(buffer, fileName);
    case 'TXT':
      return { content: parseTxt(buffer, fileName) };
    case 'HTML':
      return { content: parseHtml(buffer, fileName) };
    case 'FB2':
      return parseFb2(buffer, fileName);
  }
}

export async function loadPdfDocument(buffer: ArrayBuffer): Promise<pdfjsLib.PDFDocumentProxy> {
  return pdfjsLib.getDocument({ data: new Uint8Array(buffer.slice(0)) }).promise;
}

/**
 * Generates an authentic, valid EPUB binary locally (no remote calls) containing
 * public-domain Spanish literary classics (Bécquer & Cervantes) so users can test
 * real EPUB parsing and page-turn physics on demand without any mocked stats.
 */
export async function createPublicDomainSampleEpub(): Promise<File> {
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file(
    'META-INF/container.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>`
  );

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="2.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:title>Páginas Clásicas de Reposado Silencio</dc:title>
    <dc:creator>Gustavo Adolfo Bécquer y Miguel de Cervantes</dc:creator>
    <dc:language>es</dc:language>
  </metadata>
  <manifest>
    <item id="ch1" href="ch1.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch2" href="ch2.xhtml" media-type="application/xhtml+xml"/>
    <item id="ch3" href="ch3.xhtml" media-type="application/xhtml+xml"/>
  </manifest>
  <spine>
    <itemref idref="ch1"/>
    <itemref idref="ch2"/>
    <itemref idref="ch3"/>
  </spine>
</package>`
  );

  zip.file(
    'OEBPS/ch1.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Capítulo I: El Ingenioso Hidalgo</title></head><body>
<h1>Capítulo I: De la condición y ejercicio del famoso hidalgo</h1>
<p>En un lugar de la Mancha, de cuyo nombre no quiero acordarme, no ha mucho tiempo que vivía un hidalgo de los de lanza en astillero, adarga antigua, rocín flaco y galgo corredor. Una olla de algo más vaca que carnero, salpicón las más noches, duelos y quebrantos los sábados, lantejas los viernes, algún palomino de añadidura los domingos, consumían las tres partes de su hacienda.</p>
<p>El resto della concluían sayo de velarte, calzas de velludo para las fiestas, con sus pantuflos de lo mesmo, y los días de entresemana se honraba con su vellorí de lo más fino. Tenía en su casa una ama que pasaba de los cuarenta, y una sobrina que no llegaba a los veinte, y un mozo de campo y plaza, que así ensillaba el rocín como tomaba la podadera.</p>
<p>Frisaba la edad de nuestro hidalgo con los cincuenta años; era de complexión recia, seco de carnes, enjuto de rostro, gran madrugador y amigo de la caza. Quieren decir que tenía el sobrenombre de Quijada, o Quesada, que en esto hay alguna diferencia en los autores que deste caso escriben; aunque, por conjeturas verosímiles, se deja entender que se llamaba Quijana.</p>
<p>Es, pues, de saber que este sobredicho hidalgo, los ratos que estaba ocioso —que eran los más del año—, se daba a leer libros de caballerías con tanta afición y gusto, que olvidó casi de todo punto el ejercicio de la caza, y aun la administración de su hacienda; y llegó a tanto su curiosidad y desatino en esto, que vendió muchas hanegas de tierra de sembradura para comprar libros de caballerías en que leer, y así, llevó a su casa todos cuantos pudo haber dellos.</p>
</body></html>`
  );

  zip.file(
    'OEBPS/ch2.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Capítulo II: Cartas desde mi celda</title></head><body>
<h1>Capítulo II: De la soledad y la lectura pausada</h1>
<p>En Veruela, cuando la tarde comienza a declinar sobre las cumbres del Moncayo y el viento murmura entre los álamos del valle, no hay compañía más serena que un libro abierto sobre la mesa de roble. Cada hoja que se vuelve suena como un compás lento que mide el tiempo sin prisa ni sobresaltos.</p>
<p>Los pensamientos que parecían dispersos durante el bullicio del día encuentran reposo entre los márgenes blancos del papel. Leer es detener por un instante la corriente apresurada de las horas para conversar en silencio con quienes supieron nombrar la luz, la melancolía y el asombro.</p>
<p>Cuando las sombras se alargan sobre el claustro y la primera lámpara se enciende en la estancia, el papel cálido devuelve una claridad amable a los ojos fatigados. La tinta se torna más nítida y cada frase invita a proseguir un poco más antes de cerrar las tapas por la noche.</p>
</body></html>`
  );

  zip.file(
    'OEBPS/ch3.xhtml',
    `<?xml version="1.0" encoding="UTF-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Capítulo III: Rimas del silencio</title></head><body>
<h1>Capítulo III: Breves estancias de papel</h1>
<p>Volverán las oscuras golondrinas en tu balcón sus nidos a colgar, y otra vez con el ala a sus cristales jugando llamarán. Pero aquellas que el vuelo refrenaban tu hermosura y mi dicha a contemplar, aquellas que aprendieron nuestros nombres... ¡esas no volverán!</p>
<p>Del salón en el ángulo oscuro, de su dueño tal vez olvidada, silenciosa y cubierta de polvo veíase el arpa. ¡Cuánta nota dormía en sus cuerdas, como el pájaro duerme en las ramas, esperando la mano de nieve que sabe arrancarlas!</p>
<p>Así aguarda todo volumen cerrado en un estante: paciente, inmóvil, guardando intactas las voces de otro siglo hasta que un lector curioso vuelve la primera página y reanuda el diálogo interrumpido.</p>
</body></html>`
  );

  const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/epub+zip' });
  return new File([blob], 'Paginas_Clasicas_Dominio_Publico.epub', {
    type: 'application/epub+zip',
  });
}
