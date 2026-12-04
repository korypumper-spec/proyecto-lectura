import React, { useState } from 'react';
import {
  Download,
  Lock,
  Moon,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
} from 'lucide-react';
import type {
  BookRecord,
  DailyReadingStat,
  ReaderPreferences,
  ReadingGoals,
} from '../types/reader';

interface SettingsViewProps {
  preferences: ReaderPreferences;
  goals: ReadingGoals;
  books: BookRecord[];
  dailyStats: DailyReadingStat[];
  onUpdatePreferences: (next: ReaderPreferences) => void;
  onUpdateGoals: (next: ReadingGoals) => void;
  onClearAllData: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  preferences,
  goals,
  books,
  dailyStats,
  onUpdatePreferences,
  onUpdateGoals,
  onClearAllData,
}) => {
  const [confirmReset, setConfirmReset] = useState(false);

  const handleExportLocalBackup = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      app: 'Un Respiro Lector',
      localOnly: true,
      goals,
      preferences,
      booksMetadata: books.map(({ coverDataUrl: _omit, ...rest }) => rest),
      dailyStats,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `un-respiro-lector-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-8 pb-24 lg:pb-12 max-w-4xl">
      <div className="pb-4 border-b border-[#E4E1D8] dark:border-[#2C2C29]">
        <h1 className="text-2xl font-serif-reader font-semibold">Ajustes y privacidad</h1>
        <p className="text-xs text-[#8A8A8A] dark:text-[#9B988F] mt-0.5">
          Configura la lectura, el modo nocturno personalizable, tus metas y el almacenamiento local
        </p>
      </div>

      {/* App Appearance & Customizable Night Mode */}
      <section className="rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold">Apariencia y modo nocturno personalizable</h2>

        <div className="flex items-center justify-between gap-4 py-1">
          <div>
            <div className="text-sm font-medium">Modo nocturno de la interfaz</div>
            <div className="text-xs text-[#8A8A8A]">
              Reduce el brillo en entornos oscuros en todas las pantallas
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdatePreferences({
                ...preferences,
                appDarkMode: !preferences.appDarkMode,
              })
            }
            className="min-h-[42px] px-4 rounded-xl border border-[#E4E1D8] dark:border-[#343430] flex items-center gap-2 text-xs font-medium cursor-pointer hover:bg-black/5"
          >
            {preferences.appDarkMode ? (
              <>
                <Sun className="w-4 h-4" />
                <span>Cambiar a claro</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4" />
                <span>Activar nocturno</span>
              </>
            )}
          </button>
        </div>

        <label className="flex items-center justify-between gap-4 py-1 text-xs sm:text-sm cursor-pointer">
          <div>
            <div className="font-medium">Espacio inferior para publicidad o anuncios</div>
            <div className="text-xs text-[#8A8A8A]">
              Muestra u oculta el contenedor de anuncios en la parte inferior de la aplicación
            </div>
          </div>
          <input
            type="checkbox"
            checked={preferences.showAdBanner !== false}
            onChange={(e) =>
              onUpdatePreferences({
                ...preferences,
                showAdBanner: e.target.checked,
              })
            }
            className="accent-[#5C6B55] w-4 h-4 shrink-0"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-[#E4E1D8] dark:border-[#2C2C29]">
          <label className="space-y-1.5 text-xs">
            <span className="font-medium block">Tema predeterminado del lector</span>
            <select
              value={preferences.readerThemeMode}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  readerThemeMode: e.target.value as ReaderPreferences['readerThemeMode'],
                })
              }
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F6F3EB] dark:bg-[#151514] border border-[#E4E1D8] dark:border-[#2C2C29]"
            >
              <option value="light">Papel cálido (#F6F3EB)</option>
              <option value="sepia">Sepia clásico</option>
              <option value="night">Nocturno personalizable</option>
            </select>
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-medium block">Animación de paso de página</span>
            <select
              value={preferences.pageTurnMode}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  pageTurnMode: e.target.value as ReaderPreferences['pageTurnMode'],
                })
              }
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F6F3EB] dark:bg-[#151514] border border-[#E4E1D8] dark:border-[#2C2C29]"
            >
              <option value="curl">Curvatura física 3D con sombra</option>
              <option value="slide">Transición simplificada</option>
              <option value="none">Sin animación (accesibilidad / rendimiento)</option>
            </select>
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-medium block">Preset de modo nocturno</span>
            <select
              value={preferences.nightPreset}
              onChange={(e) =>
                onUpdatePreferences({
                  ...preferences,
                  nightPreset: e.target.value as ReaderPreferences['nightPreset'],
                })
              }
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F6F3EB] dark:bg-[#151514] border border-[#E4E1D8] dark:border-[#2C2C29]"
            >
              <option value="charcoal">Carbón suave</option>
              <option value="amoled">Negro AMOLED puro</option>
              <option value="amber">Ámbar nocturno</option>
              <option value="slate">Pizarra noche</option>
              <option value="custom">Personalizado (selector propio)</option>
            </select>
          </label>

          <label className="space-y-1.5 text-xs tabular-nums">
            <div className="flex justify-between font-medium">
              <span>Filtro cálido nocturno</span>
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
              className="w-full accent-[#5C6B55] mt-2"
            />
          </label>
        </div>
      </section>

      {/* Personal Reading Goals */}
      <section className="rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-semibold">Objetivos personales de lectura</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 tabular-nums">
          <label className="space-y-1.5 text-xs">
            <span className="font-medium block">Meta diaria (minutos)</span>
            <input
              type="number"
              min={5}
              max={360}
              value={goals.dailyMinutesGoal}
              onChange={(e) =>
                onUpdateGoals({
                  ...goals,
                  dailyMinutesGoal: Math.max(1, Number(e.target.value) || 1),
                })
              }
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F6F3EB] dark:bg-[#151514] border border-[#E4E1D8] dark:border-[#2C2C29]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-medium block">Meta diaria (páginas)</span>
            <input
              type="number"
              min={1}
              max={500}
              value={goals.dailyPagesGoal}
              onChange={(e) =>
                onUpdateGoals({
                  ...goals,
                  dailyPagesGoal: Math.max(1, Number(e.target.value) || 1),
                })
              }
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F6F3EB] dark:bg-[#151514] border border-[#E4E1D8] dark:border-[#2C2C29]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-medium block">Meta mensual (libros)</span>
            <input
              type="number"
              min={1}
              max={60}
              value={goals.monthlyBooksGoal}
              onChange={(e) =>
                onUpdateGoals({
                  ...goals,
                  monthlyBooksGoal: Math.max(1, Number(e.target.value) || 1),
                })
              }
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F6F3EB] dark:bg-[#151514] border border-[#E4E1D8] dark:border-[#2C2C29]"
            />
          </label>

          <label className="space-y-1.5 text-xs">
            <span className="font-medium block">Meta anual (libros)</span>
            <input
              type="number"
              min={1}
              max={365}
              value={goals.annualBooksGoal}
              onChange={(e) =>
                onUpdateGoals({
                  ...goals,
                  annualBooksGoal: Math.max(1, Number(e.target.value) || 1),
                })
              }
              className="w-full min-h-[42px] px-3 rounded-xl bg-[#F6F3EB] dark:bg-[#151514] border border-[#E4E1D8] dark:border-[#2C2C29]"
            />
          </label>
        </div>

        <label className="flex items-center justify-between pt-2 text-sm cursor-pointer">
          <span>Activar reto de lectura de 30 días</span>
          <input
            type="checkbox"
            checked={goals.challenge30DaysEnabled}
            onChange={(e) =>
              onUpdateGoals({
                ...goals,
                challenge30DaysEnabled: e.target.checked,
              })
            }
            className="accent-[#5C6B55] w-4 h-4"
          />
        </label>
      </section>

      {/* Privacy & Local Security */}
      <section className="rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#5C6B55] dark:text-[#8CA382]" />
          <h2 className="text-base font-semibold">Privacidad y almacenamiento 100% local</h2>
        </div>

        <ul className="space-y-2 text-xs sm:text-sm text-[#252525]/85 dark:text-[#ECE9E0]/85 leading-relaxed">
          <li className="flex items-start gap-2">
            <Lock className="w-4 h-4 text-[#5C6B55] mt-0.5 shrink-0" />
            <span>
              <strong>Sin nube ni servidores externos:</strong> Todos tus libros, posiciones de
              lectura y estadísticas se almacenan exclusivamente en la base de datos local de tu
              dispositivo.
            </span>
          </li>
          <li>
            • Los archivos EPUB, HTML y FB2 se analizan de forma segura eliminando etiquetas
            activas (`&lt;script&gt;`, `&lt;iframe&gt;`) para no ejecutar nunca código embebido.
          </li>
          <li>
            • La aplicación no recopila telemetría, analíticas ni datos personales, y no elimina
            ni modifica tus archivos originales del almacenamiento.
          </li>
        </ul>

        <div className="flex flex-wrap gap-3 pt-2">
          <button
            type="button"
            onClick={handleExportLocalBackup}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-[#E4E1D8] dark:border-[#343430] text-xs font-medium flex items-center gap-2 hover:bg-black/5 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Exportar respaldo JSON local (estadísticas y progreso)</span>
          </button>

          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-medium text-red-700 dark:text-red-400 border border-red-500/30 hover:bg-red-500/10 flex items-center gap-2 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Borrar datos locales</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onClearAllData();
                  setConfirmReset(false);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-red-700 text-white text-xs font-medium cursor-pointer"
              >
                Confirmar borrado total
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[42px] px-3 py-2 rounded-xl text-xs border border-[#E4E1D8] dark:border-[#343430] cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Native Android Project Info */}
      <section className="rounded-2xl bg-[#EFECE3] dark:bg-[#1E1E1C] border border-[#E4E1D8] dark:border-[#2C2C29] p-5 sm:p-6 space-y-2">
        <div className="flex items-center gap-2.5">
          <Smartphone className="w-5 h-5 text-[#5C6B55] dark:text-[#8CA382]" />
          <h2 className="text-base font-semibold">Código fuente Android nativo incluido</h2>
        </div>
        <p className="text-xs sm:text-sm text-[#8A8A8A] dark:text-[#9B988F] leading-relaxed">
          En el directorio <span className="font-mono-tabular">/android-project</span> del
          repositorio se encuentra el proyecto completo en Kotlin, Jetpack Compose, Material 3,
          Room, DataStore, Storage Access Framework, pruebas unitarias y flujo de compilación con
          GitHub Actions (APK y AAB) listo para abrir en Android Studio.
        </p>
      </section>
    </div>
  );
};
