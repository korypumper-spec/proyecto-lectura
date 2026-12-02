import React, { useState } from 'react';
import type { BookFormat } from '../types/reader';

interface BookCoverProps {
  title: string;
  author: string;
  format: BookFormat;
  coverDataUrl?: string;
  className?: string;
}

const CLOTH_PALETTES = [
  { bg: '#4E5D48', text: '#F6F3EB', accent: '#C8D3BE' },
  { bg: '#5B4D42', text: '#F6F3EB', accent: '#D8CABD' },
  { bg: '#3E4B56', text: '#F4F3EF', accent: '#BAC8D4' },
  { bg: '#684846', text: '#F7F3EE', accent: '#DEC1BE' },
  { bg: '#4C4A43', text: '#F6F3EB', accent: '#CFCBC0' },
  { bg: '#3C544B', text: '#F5F4EE', accent: '#B8D0C6' },
];

function hashTitle(title: string): number {
  let hash = 0;
  for (let i = 0; i < title.length; i += 1) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export const BookCover: React.FC<BookCoverProps> = ({
  title,
  author,
  format,
  coverDataUrl,
  className = '',
}) => {
  const [imgError, setImgError] = useState(false);
  const palette = CLOTH_PALETTES[hashTitle(title) % CLOTH_PALETTES.length];

  if (coverDataUrl && !imgError) {
    return (
      <div
        className={`relative overflow-hidden rounded-lg bg-[#E4E1D8] dark:bg-[#2A2A27] shadow-sm border border-black/10 dark:border-white/10 ${className}`}
      >
        <img
          src={coverDataUrl}
          alt={`Portada de ${title}`}
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
        {/* Subtle left book spine crease */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-2.5 bg-gradient-to-r from-black/25 via-black/5 to-transparent"
        />
      </div>
    );
  }

  return (
    <div
      style={{ backgroundColor: palette.bg, color: palette.text }}
      className={`relative overflow-hidden rounded-lg shadow-sm border border-black/15 flex flex-col justify-between p-3.5 select-none ${className}`}
    >
      {/* Book spine binding shadow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/30 via-black/10 to-transparent border-r border-white/10"
      />
      <div className="pl-2 flex items-center justify-between text-[10px] tracking-wider uppercase opacity-75 font-mono-tabular">
        <span>{format}</span>
      </div>

      <div className="pl-2 my-auto py-2">
        <p className="font-serif-reader font-semibold text-sm leading-snug line-clamp-4 break-words">
          {title}
        </p>
      </div>

      <div
        style={{ borderColor: `${palette.accent}40` }}
        className="pl-2 pt-2 border-t text-[11px] opacity-85 truncate"
      >
        {author}
      </div>
    </div>
  );
};
