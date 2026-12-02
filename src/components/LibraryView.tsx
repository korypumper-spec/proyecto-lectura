import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FolderSearch,
  Heart,
  LayoutGrid,
  List,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { BookRecord } from '../types/reader';
import { formatDurationCompact, formatFileSize } from '../services/statsCalculator';
import { BookCover } from './BookCover';

type LibraryFilter = 'all' | 'recent' | 'reading' | 'finished' | 'favorites' | 'manual';
type LibrarySort = 'lastOpened' | 'addedAt' | 'title' | 'author';

interface LibraryViewProps {
  books: BookRecord[];
  onOpenBook: (book: BookRecord, fromStart?: boolean) => void;
  onToggleFavorite: (book: BookRecord) => void;
  onMarkFinished: (book: BookRecord) => void;
  onDeleteBook: (book: BookRecord) => void;
  onRelocateBookFile: (book: BookRecord, file: File) => Promise<void>;
  onOpenImport: () => void;
}

const FILTER_OPTIONS: { id: LibraryFilter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'recent', label: 'Recientes' },
  { id: 'reading', label: 'En progreso' },
  { id: 'finished', label: 'Terminados' },
  { id: 'favorites', label: 'Favoritos' },
  { id: 'manual', label: 'Manuales' },
];

export const LibraryView: React.FC<LibraryViewProps> = ({
  books,
  onOpenBook,
  onToggleFavorite,
  onMarkFinished,
  onDeleteBook,
  onRelocateBookFile,
  onOpenImport,
}) => {
  const [filter, setFilter] = useState<LibraryFilter>('all');
  const [sortBy, setSortBy] = useState<LibrarySort>('lastOpened');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [selectedBook, setSelectedBook] = useState<BookRecord | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const relocateInputRef = useRef<HTMLInputElement>(null);

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = books.filter((b) => {
      if (filter === 'recent' && !b.lastOpenedAt) return false;
      if (filter === 'reading' && b.status !== 'READING') return false;
      if (filter === 'finished' && b.status !== 'FINISHED') return false;
      if (filter === 'favorites' && !b.isFavorite) return false;
      if (filter === 'manual' && b.sourceKind !== 'manual') return false;

      if (q) {
        return (
          b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)
        );
      }
      return true;
    });

    return list.sort((a, b) => {
      switch (sortBy) {
        case 'title':
          return a.title.localeCompare(b.title, 'es');
        case 'author':
          return a.author.localeCompare(b.author, 'es');
        case 'addedAt':
          return b.addedAt - a.addedAt;
        case 'lastOpened':
        default:
          return (b.lastOpenedAt || b.addedAt) - (a.lastOpenedAt || a.addedAt);
      }
    });
  }, [books, filter, searchQuery, sortBy]);

  const statusLabel = (book: BookRecord) => {
    if (book.status === 'FINISHED') return 'Terminado';
    if (book.status === 'READING') return 'En progreso';
    return 'Sin comenzar';
  };

  const handleRelocateChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file && selectedBook) {
      await onRelocateBookFile(selectedBook, file);
      setSelectedBook({ ...selectedBook, hasMissingFile: false });
    }
    e.target.value = '';
  };

  return (
    <div className="space-y-6 pb-24 lg:pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E4E1D8] dark:border-[#2C2C29]">
        <div>
          <h1 className="text-2xl font-serif-reader font-semibold">Biblioteca personal</h1>
          <p className="text-xs text-[#8A8A8A] dark:text-[#9B988F] mt-0.5 tabular-nums">
            {books.length} libro{books.length === 1 ? '' : 's'} guardado{books.length === 1 ? '' : 's'} localmente
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenImport}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#5C6B55] hover:bg-[#4E5C48] text-white text-sm font-medium flex items-center justify-center gap-2 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Importar o escanear</span>
        </button>
      </div>

      {/* Search, Sort & View Controls */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#8A8A8A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por título o autor..."
            aria-label="Buscar por título o autor"
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] text-sm focus:outline-none focus:border-[#5C6B55]"
          />
        </div>

        <div className="flex items-center gap-2.5">
          <select
            aria-label="Ordenar biblioteca"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as LibrarySort)}
            className="min-h-[44px] px-3 rounded-xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] text-xs sm:text-sm cursor-pointer focus:outline-none focus:border-[#5C6B55]"
          >
            <option value="lastOpened">Último acceso</option>
            <option value="addedAt">Fecha de incorporación</option>
            <option value="title">Título (A-Z)</option>
            <option value="author">Autor (A-Z)</option>
          </select>

          <div className="flex items-center p-1 rounded-xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29]">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label="Vista en cuadrícula"
              className={`min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-[#F6F3EB] dark:bg-[#2C2C29] text-[#252525] dark:text-[#ECE9E0] shadow-xs'
                  : 'text-[#8A8A8A]'
              }`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label="Vista en lista"
              className={`min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[#F6F3EB] dark:bg-[#2C2C29] text-[#252525] dark:text-[#ECE9E0] shadow-xs'
                  : 'text-[#8A8A8A]'
              }`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {FILTER_OPTIONS.map((opt) => (
          <button
            key={opt.id}
            type="button"
            onClick={() => setFilter(opt.id)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              filter === opt.id
                ? 'bg-[#5C6B55] text-white'
                : 'bg-[#EFECE3] dark:bg-[#1E1E1C] text-[#252525]/80 dark:text-[#ECE9E0]/80 hover:bg-[#E4E1D8] dark:hover:bg-[#2A2A27]'
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>

      {/* Library Content */}
      {filteredBooks.length === 0 ? (
        <div className="rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-10 text-center space-y-3">
          <p className="text-base font-serif-reader font-medium">
            {books.length === 0
              ? 'Tu biblioteca está vacía'
              : 'No hay libros que coincidan con tu búsqueda o filtro'}
          </p>
          <p className="text-sm text-[#8A8A8A]">
            {books.length === 0
              ? 'Importa tus libros EPUB, PDF, TXT, HTML o FB2 para empezar a leer.'
              : 'Prueba cambiando el filtro o limpiando la búsqueda.'}
          </p>
          {books.length === 0 && (
            <button
              type="button"
              onClick={onOpenImport}
              className="mt-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-[#5C6B55] text-white text-sm font-medium cursor-pointer"
            >
              Agregar primer libro
            </button>
          )}
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-5">
          {filteredBooks.map((book) => (
            <div
              key={book.id}
              className="group flex flex-col gap-2.5 rounded-2xl p-3 bg-[#EFECE3]/65 dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29]"
            >
              <div className="relative w-full aspect-[2/3]">
                <button
                  type="button"
                  onClick={() => onOpenBook(book, false)}
                  className="w-full h-full cursor-pointer text-left"
                >
                  <BookCover
                    title={book.title}
                    author={book.author}
                    format={book.format}
                    coverDataUrl={book.coverDataUrl}
                    className="w-full h-full"
                  />
                </button>
                <button
                  type="button"
                  onClick={() => onToggleFavorite(book)}
                  aria-label={book.isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
                  className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/45 backdrop-blur-xs text-white flex items-center justify-center cursor-pointer hover:bg-black/65"
                >
                  <Heart
                    className={`w-4 h-4 ${book.isFavorite ? 'fill-current text-rose-400' : ''}`}
                  />
                </button>
              </div>

              <div className="min-w-0 flex-1 flex flex-col justify-between gap-2">
                <div>
                  <button
                    type="button"
                    onClick={() => setSelectedBook(book)}
                    className="text-sm font-medium leading-snug line-clamp-2 text-left hover:text-[#5C6B55] dark:hover:text-[#8CA382] cursor-pointer"
                  >
                    {book.title}
                  </button>
                  <div className="text-xs text-[#8A8A8A] truncate mt-0.5">{book.author}</div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[11px] text-[#8A8A8A] tabular-nums truncate">
                    {book.format} · {formatFileSize(book.fileSize)} ·{' '}
                    {Math.round(book.progressPercent)}%
                  </div>
                  <div className="w-full h-1 rounded-full bg-[#E4E1D8] dark:bg-[#2F2F2B] overflow-hidden">
                    <div
                      className="h-full bg-[#5C6B55] dark:bg-[#7D9174]"
                      style={{ width: `${Math.min(100, book.progressPercent)}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => onOpenBook(book, false)}
                      className="text-xs font-medium text-[#5C6B55] dark:text-[#8CA382] hover:underline cursor-pointer"
                    >
                      Leer
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedBook(book);
                        setConfirmDelete(false);
                      }}
                      className="text-xs text-[#8A8A8A] hover:text-[#252525] dark:hover:text-[#ECE9E0] cursor-pointer"
                    >
                      Ficha
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="divide-y divide-[#E4E1D8] dark:divide-[#2C2C29] rounded-2xl border border-[#E4E1D8] dark:border-[#2C2C29] bg-[#EFECE3]/65 dark:bg-[#1E1E1C] overflow-hidden">
          {filteredBooks.map((book) => (
            <div
              key={book.id}
              className="flex items-center gap-4 p-4 hover:bg-black/3 dark:hover:bg-white/3 transition-colors"
            >
              <button
                type="button"
                onClick={() => onOpenBook(book, false)}
                className="w-12 h-18 shrink-0 cursor-pointer"
              >
                <BookCover
                  title={book.title}
                  author={book.author}
                  format={book.format}
                  coverDataUrl={book.coverDataUrl}
                  className="w-full h-full"
                />
              </button>

              <div className="min-w-0 flex-1">
                <button
                  type="button"
                  onClick={() => onOpenBook(book, false)}
                  className="text-sm sm:text-base font-medium text-left truncate block w-full hover:text-[#5C6B55] dark:hover:text-[#8CA382] cursor-pointer"
                >
                  {book.title}
                </button>
                <div className="text-xs text-[#8A8A8A] truncate mt-0.5">{book.author}</div>
                <div className="text-xs text-[#8A8A8A] mt-1.5 tabular-nums flex flex-wrap gap-x-2">
                  <span>{book.format}</span>
                  <span>·</span>
                  <span>{formatFileSize(book.fileSize)}</span>
                  <span>·</span>
                  <span>{statusLabel(book)}</span>
                  <span>·</span>
                  <span>
                    Pág. {book.lastPage}/{book.totalPages} ({book.progressPercent.toFixed(1)}%)
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleFavorite(book)}
                  aria-label="Favorito"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl hover:bg-black/5 cursor-pointer"
                >
                  <Heart
                    className={`w-4 h-4 ${
                      book.isFavorite ? 'fill-current text-rose-500' : 'text-[#8A8A8A]'
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedBook(book);
                    setConfirmDelete(false);
                  }}
                  className="min-h-[40px] px-3 rounded-xl border border-[#E4E1D8] dark:border-[#343430] text-xs font-medium cursor-pointer hover:bg-black/5"
                >
                  Detalles
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Book Detail Modal */}
      {selectedBook && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl bg-[#F6F3EB] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-6 shadow-xl space-y-5 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div className="flex gap-4 min-w-0">
                <div className="w-20 aspect-[2/3] shrink-0">
                  <BookCover
                    title={selectedBook.title}
                    author={selectedBook.author}
                    format={selectedBook.format}
                    coverDataUrl={selectedBook.coverDataUrl}
                    className="w-full h-full"
                  />
                </div>
                <div className="min-w-0">
                  <h3 className="text-lg font-serif-reader font-semibold leading-snug">
                    {selectedBook.title}
                  </h3>
                  <p className="text-sm text-[#8A8A8A] mt-0.5">{selectedBook.author}</p>
                  <p className="text-xs text-[#8A8A8A] mt-2 tabular-nums">
                    {selectedBook.format} · {formatFileSize(selectedBook.fileSize)} ·{' '}
                    {statusLabel(selectedBook)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBook(null)}
                aria-label="Cerrar ficha"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-black/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {selectedBook.hasMissingFile && (
              <div className="p-3.5 rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-300 text-xs flex items-start justify-between gap-3">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    No se encontró el archivo original en caché local. Localízalo nuevamente para
                    continuar desde la página {selectedBook.lastPage}.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => relocateInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg bg-amber-700 text-white font-medium shrink-0 cursor-pointer"
                >
                  Localizar
                </button>
              </div>
            )}

            <input
              ref={relocateInputRef}
              type="file"
              accept=".epub,.pdf,.txt,.html,.htm,.fb2"
              onChange={handleRelocateChange}
              className="hidden"
            />

            <div className="grid grid-cols-2 gap-3 text-xs p-4 rounded-xl bg-[#EFECE3] dark:bg-[#262623] border border-[#E4E1D8] dark:border-[#30302C] tabular-nums">
              <div>
                <div className="text-[#8A8A8A]">Progreso</div>
                <div className="font-semibold mt-0.5">
                  {selectedBook.progressPercent.toFixed(1)}% (Pág. {selectedBook.lastPage}/
                  {selectedBook.totalPages})
                </div>
              </div>
              <div>
                <div className="text-[#8A8A8A]">Tiempo invertido</div>
                <div className="font-semibold mt-0.5">
                  {formatDurationCompact(selectedBook.totalReadingSeconds)}
                </div>
              </div>
              <div>
                <div className="text-[#8A8A8A]">Incorporado</div>
                <div className="font-semibold mt-0.5">
                  {new Date(selectedBook.addedAt).toLocaleDateString('es-ES')}
                </div>
              </div>
              <div>
                <div className="text-[#8A8A8A]">Origen</div>
                <div className="font-semibold mt-0.5 truncate" title={selectedBook.sourcePath}>
                  {selectedBook.sourcePath}
                </div>
              </div>
              {selectedBook.startedAt && (
                <div>
                  <div className="text-[#8A8A8A]">Iniciado</div>
                  <div className="font-semibold mt-0.5">
                    {new Date(selectedBook.startedAt).toLocaleDateString('es-ES')}
                  </div>
                </div>
              )}
              {selectedBook.finishedAt && (
                <div>
                  <div className="text-[#8A8A8A]">Finalizado</div>
                  <div className="font-semibold mt-0.5">
                    {new Date(selectedBook.finishedAt).toLocaleDateString('es-ES')}
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const target = selectedBook;
                  setSelectedBook(null);
                  onOpenBook(target, false);
                }}
                className="flex-1 min-h-[44px] px-4 py-2 rounded-xl bg-[#5C6B55] hover:bg-[#4E5C48] text-white text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <BookOpen className="w-4 h-4" />
                <span>Abrir lector</span>
              </button>

              {selectedBook.status !== 'FINISHED' && (
                <button
                  type="button"
                  onClick={() => {
                    onMarkFinished(selectedBook);
                    setSelectedBook({
                      ...selectedBook,
                      status: 'FINISHED',
                      progressPercent: 100,
                      lastPage: selectedBook.totalPages,
                      finishedAt: Date.now(),
                    });
                  }}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E4E1D8] dark:border-[#353530] text-xs font-medium flex items-center gap-1.5 hover:bg-black/5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#5C6B55]" />
                  <span>Marcar terminado</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => relocateInputRef.current?.click()}
                className="min-h-[44px] px-3.5 py-2 rounded-xl border border-[#E4E1D8] dark:border-[#353530] text-xs font-medium flex items-center gap-1.5 hover:bg-black/5 cursor-pointer"
              >
                <FolderSearch className="w-4 h-4" />
                <span>Relocalizar</span>
              </button>
            </div>

            <div className="pt-3 border-t border-[#E4E1D8] dark:border-[#2C2C29]">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="text-xs text-red-700 dark:text-red-400 hover:underline flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Quitar de mi biblioteca</span>
                </button>
              ) : (
                <div className="p-3 rounded-xl bg-red-500/10 space-y-2.5 text-xs">
                  <p className="text-red-800 dark:text-red-300">
                    Se eliminará este libro de la biblioteca de Un Respiro Lector. El archivo
                    original en tus carpetas del dispositivo NO se borrará.
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteBook(selectedBook);
                        setSelectedBook(null);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-red-700 text-white font-medium cursor-pointer"
                    >
                      Confirmar eliminación
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-3 py-1.5 rounded-lg border border-[#E4E1D8] dark:border-[#343430] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
