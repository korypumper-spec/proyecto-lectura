import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FolderSearch,
  Loader2,
  Plus,
  X,
} from 'lucide-react';
import {
  computeBookFingerprint,
  detectBookFormat,
  formatFileSize,
} from '../services/importHelpers';
import type { BookRecord, ScannedBookCandidate } from '../types/reader';

interface ImportDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  existingBooks: BookRecord[];
  onImportFiles: (
    files: { file: File; sourcePath: string; sourceKind: 'manual' | 'scan' }[]
  ) => Promise<{ imported: number; skippedDuplicates: number; errors: string[] }>;
}

interface DirectoryPickerWindow extends Window {
  showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
}

export const ImportDrawer: React.FC<ImportDrawerProps> = ({
  isOpen,
  onClose,
  existingBooks,
  onImportFiles,
}) => {
  const manualInputRef = useRef<HTMLInputElement>(null);
  const folderFallbackRef = useRef<HTMLInputElement>(null);
  const scanAbortRef = useRef<AbortController | null>(null);

  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState({ scanned: 0, found: 0, currentFolder: '' });
  const [candidates, setCandidates] = useState<ScannedBookCandidate[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [importStatus, setImportStatus] = useState<{
    busy: boolean;
    message?: string;
    errors: string[];
  }>({ busy: false, errors: [] });

  if (!isOpen) return null;

  const existingFingerprints = new Set(existingBooks.map((b) => b.fingerprint));

  const buildCandidate = (file: File, sourcePath: string): ScannedBookCandidate => {
    const { format, extension, unsupportedReason } = detectBookFormat(file.name);
    const fingerprint = computeBookFingerprint(file.name, file.size);
    const isDuplicate = existingFingerprints.has(fingerprint);
    return {
      id: `${fingerprint}::${sourcePath}`,
      file,
      fileName: file.name,
      extension: extension.toUpperCase(),
      format,
      sourcePath,
      fileSize: file.size,
      isDuplicate,
      unsupportedReason,
    };
  };

  const handleManualInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    setImportStatus({ busy: true, errors: [] });
    const items = Array.from(fileList).map((file) => ({
      file,
      sourcePath: file.name,
      sourceKind: 'manual' as const,
    }));

    const result = await onImportFiles(items);
    e.target.value = '';

    setImportStatus({
      busy: false,
      message:
        result.imported > 0
          ? `Se importaron ${result.imported} libro(s) a tu biblioteca.`
          : result.skippedDuplicates > 0
          ? `Se omitieron ${result.skippedDuplicates} libro(s) ya existentes en la biblioteca.`
          : undefined,
      errors: result.errors,
    });
  };

  const scanDirectoryHandle = async (
    dirHandle: FileSystemDirectoryHandle,
    parentPath: string,
    signal: AbortSignal,
    foundList: ScannedBookCandidate[]
  ) => {
    if (signal.aborted) return;
    setScanProgress((prev) => ({ ...prev, currentFolder: parentPath || dirHandle.name }));

    // TypeScript DOM lib may vary for entries()
    const iterable = dirHandle as unknown as {
      entries: () => AsyncIterable<[string, FileSystemHandle]>;
    };

    for await (const [name, handle] of iterable.entries()) {
      if (signal.aborted) return;
      const itemPath = parentPath ? `${parentPath}/${name}` : `${dirHandle.name}/${name}`;
      if (handle.kind === 'directory') {
        await scanDirectoryHandle(
          handle as FileSystemDirectoryHandle,
          itemPath,
          signal,
          foundList
        );
      } else if (handle.kind === 'file') {
        const fileHandle = handle as FileSystemFileHandle;
        const file = await fileHandle.getFile();
        const candidate = buildCandidate(file, itemPath);
        if (candidate.format !== 'UNSUPPORTED' || ['MOBI', 'AZW', 'AZW3'].includes(candidate.extension)) {
          foundList.push(candidate);
        }
        setScanProgress((prev) => ({
          ...prev,
          scanned: prev.scanned + 1,
          found: foundList.length,
        }));
      }
    }
  };

  const handleScanFolder = async () => {
    setImportStatus({ busy: false, errors: [] });
    const win = window as DirectoryPickerWindow;
    if (typeof win.showDirectoryPicker === 'function') {
      try {
        const dirHandle = await win.showDirectoryPicker({ mode: 'read' });
        const controller = new AbortController();
        scanAbortRef.current = controller;
        setIsScanning(true);
        setCandidates([]);
        setScanProgress({ scanned: 0, found: 0, currentFolder: dirHandle.name });

        const collected: ScannedBookCandidate[] = [];
        await scanDirectoryHandle(dirHandle, dirHandle.name, controller.signal, collected);

        setCandidates(collected);
        setSelectedIds(
          new Set(
            collected
              .filter((c) => c.format !== 'UNSUPPORTED' && !c.isDuplicate)
              .map((c) => c.id)
          )
        );
      } catch (err) {
        if ((err as Error)?.name !== 'AbortError') {
          // Fallback to webkitdirectory if browser blocks picker in iframe
          folderFallbackRef.current?.click();
        }
      } finally {
        setIsScanning(false);
        scanAbortRef.current = null;
      }
    } else {
      folderFallbackRef.current?.click();
    }
  };

  const handleFolderFallback = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    setIsScanning(true);
    const collected: ScannedBookCandidate[] = [];
    const arr = Array.from(fileList);

    for (let i = 0; i < arr.length; i += 1) {
      const file = arr[i];
      const relPath =
        (file as File & { webkitRelativePath?: string }).webkitRelativePath || file.name;
      const candidate = buildCandidate(file, relPath);
      if (candidate.format !== 'UNSUPPORTED' || ['MOBI', 'AZW', 'AZW3'].includes(candidate.extension)) {
        collected.push(candidate);
      }
    }

    setScanProgress({ scanned: arr.length, found: collected.length, currentFolder: 'Carpeta elegida' });
    setCandidates(collected);
    setSelectedIds(
      new Set(
        collected
          .filter((c) => c.format !== 'UNSUPPORTED' && !c.isDuplicate)
          .map((c) => c.id)
      )
    );
    setIsScanning(false);
    e.target.value = '';
  };

  const handleCancelScan = () => {
    scanAbortRef.current?.abort();
    setIsScanning(false);
  };

  const toggleCandidate = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleConfirmScannedImport = async () => {
    const chosen = candidates.filter((c) => selectedIds.has(c.id) && c.format !== 'UNSUPPORTED');
    if (chosen.length === 0) return;
    setImportStatus({ busy: true, errors: [] });
    const result = await onImportFiles(
      chosen.map((c) => ({
        file: c.file,
        sourcePath: c.sourcePath,
        sourceKind: 'scan',
      }))
    );
    setCandidates([]);
    setSelectedIds(new Set());
    setImportStatus({
      busy: false,
      message: `Se agregaron ${result.imported} libro(s) desde la carpeta seleccionada.`,
      errors: result.errors,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-drawer-title"
    >
      <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-[#F6F3EB] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] text-[#252525] dark:text-[#ECE9E0] shadow-xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#E4E1D8] dark:border-[#2C2C29]">
          <div>
            <h2 id="import-drawer-title" className="text-lg font-serif-reader font-semibold">
              Importar libros del dispositivo
            </h2>
            <p className="text-xs text-[#8A8A8A] dark:text-[#9B988F]">
              Formatos compatibles: EPUB, PDF, TXT, HTML y FB2 · Sin duplicados
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar panel de importación"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          <div className="rounded-xl bg-[#EFECE3] dark:bg-[#262623] border border-[#E4E1D8] dark:border-[#32322E] p-3.5 text-xs text-[#252525]/85 dark:text-[#ECE9E0]/85 leading-relaxed">
            <strong>Permiso de almacenamiento local:</strong> Al pulsar{' '}
            <em>Escanear carpeta</em>, el sistema te pedirá autorización únicamente para leer la
            carpeta elegida y buscar libros compatibles (EPUB, PDF, TXT, HTML, FB2) sin modificar
            ni subir tus archivos.
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={importStatus.busy || isScanning}
              onClick={() => manualInputRef.current?.click()}
              className="min-h-[56px] p-4 rounded-xl bg-[#5C6B55] hover:bg-[#4E5B48] text-white flex items-center gap-3 text-left transition-colors cursor-pointer disabled:opacity-60"
            >
              <Plus className="w-5 h-5 shrink-0" />
              <div>
                <div className="text-sm font-semibold">Agregar libro</div>
                <div className="text-xs opacity-85">Seleccionar uno o varios archivos</div>
              </div>
            </button>

            <button
              type="button"
              disabled={importStatus.busy || isScanning}
              onClick={handleScanFolder}
              className="min-h-[56px] p-4 rounded-xl bg-[#EFECE3] dark:bg-[#262623] hover:bg-[#E4E1D8] dark:hover:bg-[#30302C] border border-[#E4E1D8] dark:border-[#343430] flex items-center gap-3 text-left transition-colors cursor-pointer disabled:opacity-60"
            >
              <FolderSearch className="w-5 h-5 text-[#5C6B55] dark:text-[#8CA382] shrink-0" />
              <div>
                <div className="text-sm font-semibold">Conceder acceso y escanear</div>
                <div className="text-xs text-[#8A8A8A] dark:text-[#9B988F]">
                  Buscar libros compatibles en carpetas
                </div>
              </div>
            </button>
          </div>

          <input
            ref={manualInputRef}
            type="file"
            multiple
            accept=".epub,.pdf,.txt,.html,.htm,.fb2,.mobi,.azw,.azw3"
            onChange={handleManualInput}
            className="hidden"
          />
          <input
            ref={folderFallbackRef}
            type="file"
            webkitdirectory=""
            multiple
            onChange={handleFolderFallback}
            className="hidden"
          />

          {isScanning && (
            <div className="rounded-xl bg-[#EFECE3] dark:bg-[#262623] border border-[#E4E1D8] dark:border-[#32322E] p-4 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Loader2 className="w-4 h-4 animate-spin text-[#5C6B55]" />
                  <span>Explorando: {scanProgress.currentFolder}</span>
                </div>
                <button
                  type="button"
                  onClick={handleCancelScan}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E4E1D8] dark:border-[#3A3A35] hover:bg-black/5 cursor-pointer"
                >
                  Cancelar búsqueda
                </button>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[#E4E1D8] dark:bg-[#343430] overflow-hidden">
                <div className="h-full bg-[#5C6B55] w-2/3 animate-pulse rounded-full" />
              </div>
              <p className="text-xs text-[#8A8A8A] tabular-nums">
                {scanProgress.scanned} archivos revisados · {scanProgress.found} libros encontrados
              </p>
            </div>
          )}

          {candidates.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">
                  Resultados encontrados ({candidates.length})
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedIds(
                      new Set(
                        candidates
                          .filter((c) => c.format !== 'UNSUPPORTED' && !c.isDuplicate)
                          .map((c) => c.id)
                      )
                    )
                  }
                  className="text-xs font-medium text-[#5C6B55] dark:text-[#8CA382] hover:underline cursor-pointer"
                >
                  Seleccionar nuevos
                </button>
              </div>

              <div className="max-h-64 overflow-y-auto divide-y divide-[#E4E1D8] dark:divide-[#2C2C29] rounded-xl border border-[#E4E1D8] dark:border-[#2C2C29] bg-white/60 dark:bg-[#171715]">
                {candidates.map((item) => {
                  const disabled = item.format === 'UNSUPPORTED' || item.isDuplicate;
                  const checked = selectedIds.has(item.id);
                  return (
                    <label
                      key={item.id}
                      className={`flex items-start gap-3 p-3 text-sm ${
                        disabled ? 'opacity-65' : 'cursor-pointer hover:bg-black/3 dark:hover:bg-white/3'
                      }`}
                    >
                      <input
                        type="checkbox"
                        disabled={disabled}
                        checked={checked}
                        onChange={() => toggleCandidate(item.id)}
                        className="mt-1 accent-[#5C6B55] w-4 h-4"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium truncate">{item.fileName}</div>
                        <div className="text-xs text-[#8A8A8A] dark:text-[#9B988F] truncate">
                          {item.extension} · {formatFileSize(item.fileSize)} · {item.sourcePath}
                        </div>
                        {item.isDuplicate && (
                          <div className="text-xs text-[#8A8A8A] mt-0.5">
                            Ya existe en tu biblioteca
                          </div>
                        )}
                        {item.unsupportedReason && (
                          <div className="text-xs text-amber-700 dark:text-amber-400 mt-0.5">
                            {item.unsupportedReason}
                          </div>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  disabled={selectedIds.size === 0 || importStatus.busy}
                  onClick={handleConfirmScannedImport}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#5C6B55] hover:bg-[#4E5B48] text-white text-sm font-medium cursor-pointer disabled:opacity-50"
                >
                  Importar seleccionados ({selectedIds.size})
                </button>
              </div>
            </div>
          )}

          {importStatus.busy && (
            <div className="flex items-center gap-2 text-sm text-[#5C6B55] dark:text-[#8CA382]">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Procesando y validando libros localmente...</span>
            </div>
          )}

          {importStatus.message && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#5C6B55]/10 text-[#3F4B3A] dark:text-[#B9CEB0] text-sm">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{importStatus.message}</span>
            </div>
          )}

          {importStatus.errors.length > 0 && (
            <div className="space-y-1.5 p-3.5 rounded-xl bg-red-500/10 text-red-800 dark:text-red-300 text-xs">
              {importStatus.errors.map((err, i) => (
                <div key={i} className="flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          )}

          <p className="text-xs text-[#8A8A8A] dark:text-[#9B988F] leading-relaxed">
            La aplicación nunca copia, modifica ni elimina los archivos originales de tus carpetas
            ni envía documentos a servidores externos.
          </p>
        </div>
      </div>
    </div>
  );
};
