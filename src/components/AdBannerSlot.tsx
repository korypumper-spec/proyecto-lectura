import React, { useState } from 'react';
import { Megaphone, Pencil, X } from 'lucide-react';

interface AdBannerSlotProps {
  visible: boolean;
  onDismiss: () => void;
}

export const AdBannerSlot: React.FC<AdBannerSlotProps> = ({ visible, onDismiss }) => {
  const [editing, setEditing] = useState(false);
  const [headline, setHeadline] = useState('Espacio disponible para anuncios o recomendaciones');
  const [subcopy, setSubcopy] = useState('Espacio publicitario inferior · 320×50 / 728×60');
  const [draftHeadline, setDraftHeadline] = useState(headline);
  const [draftSubcopy, setDraftSubcopy] = useState(subcopy);

  if (!visible) return null;

  return (
    <>
      <aside
        aria-label="Espacio inferior para publicidad o anuncios"
        className="fixed bottom-14 lg:bottom-0 left-0 lg:left-64 right-0 z-30 h-12 sm:h-14 bg-[#EFECE3]/95 dark:bg-[#1E1E1C]/95 backdrop-blur-md border-t border-[#E4E1D8] dark:border-[#2C2C29] px-3 sm:px-6 flex items-center justify-between gap-3"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#E4E1D8] dark:bg-[#2C2C29] text-[#5C6B55] dark:text-[#8CA382] flex items-center justify-center shrink-0">
            <Megaphone className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs font-medium text-[#252525] dark:text-[#ECE9E0] truncate">
              {headline}
            </div>
            <div className="text-[11px] text-[#8A8A8A] dark:text-[#9B988F] truncate">
              Publicidad · {subcopy}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => {
              setDraftHeadline(headline);
              setDraftSubcopy(subcopy);
              setEditing(true);
            }}
            aria-label="Configurar anuncio de prueba"
            title="Configurar anuncio"
            className="min-h-[36px] px-2.5 rounded-lg border border-[#E4E1D8] dark:border-[#343430] text-[11px] font-medium text-[#5C6B55] dark:text-[#8CA382] hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <Pencil className="w-3 h-3" />
            <span className="hidden sm:inline">Configurar</span>
          </button>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Ocultar espacio de anuncios"
            title="Ocultar"
            className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#8A8A8A] hover:text-[#252525] dark:hover:text-[#ECE9E0] hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {editing && (
        <div
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-end sm:items-center justify-center sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-[#F6F3EB] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-serif-reader font-semibold text-base">
                Configurar espacio de anuncios
              </h2>
              <button
                type="button"
                onClick={() => setEditing(false)}
                aria-label="Cerrar editor de anuncio"
                className="min-h-[36px] min-w-[36px] rounded-xl flex items-center justify-center hover:bg-black/5 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-[#8A8A8A] dark:text-[#9B988F]">
              Personaliza el texto local de este contenedor inferior para previsualizar campañas o
              conectar tu proveedor publicitario al compilar.
            </p>
            <label className="block space-y-1 text-xs">
              <span className="font-medium">Título del anuncio</span>
              <input
                type="text"
                value={draftHeadline}
                onChange={(e) => setDraftHeadline(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#EFECE3] dark:bg-[#151514] border border-[#E4E1D8] dark:border-[#2C2C29]"
              />
            </label>
            <label className="block space-y-1 text-xs">
              <span className="font-medium">Descripción breve</span>
              <input
                type="text"
                value={draftSubcopy}
                onChange={(e) => setDraftSubcopy(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#EFECE3] dark:bg-[#151514] border border-[#E4E1D8] dark:border-[#2C2C29]"
              />
            </label>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="min-h-[40px] px-4 rounded-xl border border-[#E4E1D8] dark:border-[#343430] text-xs font-medium cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setHeadline(draftHeadline.trim() || 'Espacio para publicidad o anuncios');
                  setSubcopy(draftSubcopy.trim() || 'Banner inferior local');
                  setEditing(false);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-[#5C6B55] text-white text-xs font-medium cursor-pointer"
              >
                Guardar anuncio
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
