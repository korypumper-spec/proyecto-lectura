import type { BookFormat } from '../types/reader';
import { SUPPORTED_EXTENSIONS } from './bookParser';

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
        unsupportedReason: `El formato .${ext.toUpperCase()} no está soportado directamente (o puede tener DRM). Convierte el libro a EPUB o PDF sin DRM.`,
      };
    default:
      return {
        format: 'UNSUPPORTED',
        extension: ext || 'desconocido',
        unsupportedReason: `Formato no compatible (.${ext || '?'}). Admitidos: ${SUPPORTED_EXTENSIONS.join(', ').toUpperCase()}.`,
      };
  }
}

export function computeBookFingerprint(fileName: string, fileSize: number): string {
  return `${fileName.toLowerCase()}::${fileSize}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}
