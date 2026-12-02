import React from 'react';
import { BookOpen, FolderSearch, Lock, Plus } from 'lucide-react';

interface OnboardingModalProps {
  isOpen: boolean;
  onImportManual: () => void;
  onScanFolder: () => void;
  onLoadSampleBook: () => void;
  onDismiss: () => void;
  isBusy?: boolean;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  onImportManual,
  onScanFolder,
  onLoadSampleBook,
  onDismiss,
  isBusy = false,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#F6F3EB] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-6 sm:p-8 shadow-xl text-[#252525] dark:text-[#ECE9E0]">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-xl bg-[#5C6B55]/15 text-[#5C6B55] dark:text-[#8CA382] flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h2 id="onboarding-title" className="text-xl font-serif-reader font-semibold">
              Bienvenido a Un Respiro Lector
            </h2>
            <p className="text-xs text-[#8A8A8A] dark:text-[#9B988F]">
              Lectura digital serena, privada y sin conexión
            </p>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-[#252525]/85 dark:text-[#ECE9E0]/85 mb-4">
          Puedes importar tus propios libros en formato EPUB, PDF, TXT, HTML o FB2 directamente
          desde tu dispositivo. El lector recrea la textura del papel y guarda tu progreso exacto.
        </p>

        <div className="rounded-xl bg-[#EFECE3] dark:bg-[#262623] border border-[#E4E1D8] dark:border-[#32322E] p-4 mb-6 flex items-start gap-3">
          <Lock className="w-4 h-4 text-[#5C6B55] dark:text-[#8CA382] mt-0.5 shrink-0" />
          <div className="text-xs leading-relaxed text-[#252525]/80 dark:text-[#ECE9E0]/80">
            <span className="font-semibold text-[#252525] dark:text-[#ECE9E0]">
              100% local y privado:
            </span>{' '}
            Tus libros, notas de progreso y estadísticas permanecen exclusivamente en tu
            dispositivo. No utilizamos servidores externos ni sincronización en la nube.
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={isBusy}
            onClick={onImportManual}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#5C6B55] hover:bg-[#4F5D49] text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>Agregar libro desde el dispositivo</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={onScanFolder}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#EFECE3] dark:bg-[#262623] hover:bg-[#E4E1D8] dark:hover:bg-[#30302C] text-[#252525] dark:text-[#ECE9E0] border border-[#E4E1D8] dark:border-[#343430] text-sm font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <FolderSearch className="w-4 h-4" />
            <span>Elegir carpeta para buscar libros</span>
          </button>

          <button
            type="button"
            disabled={isBusy}
            onClick={onLoadSampleBook}
            className="w-full min-h-[44px] px-4 py-2 rounded-xl text-sm font-medium text-[#5C6B55] dark:text-[#8CA382] hover:bg-[#5C6B55]/10 transition-colors cursor-pointer disabled:opacity-60"
          >
            Cargar libro clásico de dominio público (prueba inmediata)
          </button>
        </div>

        <div className="mt-4 pt-3 border-t border-[#E4E1D8] dark:border-[#2C2C29] flex justify-end">
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[40px] px-3 py-1.5 text-xs font-medium text-[#8A8A8A] hover:text-[#252525] dark:hover:text-[#ECE9E0] cursor-pointer"
          >
            Explorar biblioteca primero
          </button>
        </div>
      </div>
    </div>
  );
};
