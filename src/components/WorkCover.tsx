import { useState } from 'react';
import { CoverDesign, CoverMotif, Genre } from '../types';

interface WorkCoverProps {
  title: string;
  genre: Genre;
  issueNumber?: number;
  coverImage?: string;
  coverDesign?: CoverDesign;
  aspectClass?: string;
  className?: string;
  compact?: boolean;
}

function MotifArtwork({ motif, accent }: { motif: CoverMotif; accent: string }) {
  if (motif === 'none') return null;

  switch (motif) {
    case 'rain':
      return (
        <svg viewBox="0 0 320 180" className="absolute inset-0 w-full h-full opacity-[0.14] pointer-events-none" aria-hidden="true">
          {[42, 86, 134, 184, 236, 274].map((x, idx) => (
            <line
              key={x}
              x1={x}
              y1={(idx % 3) * 16 + 14}
              x2={x - 12}
              y2={(idx % 3) * 16 + 80}
              stroke={accent}
              strokeWidth="0.9"
              strokeDasharray={idx % 2 === 0 ? '3 6' : undefined}
            />
          ))}
        </svg>
      );
    case 'waves':
      return (
        <svg viewBox="0 0 320 180" className="absolute inset-0 w-full h-full opacity-[0.14] pointer-events-none" aria-hidden="true">
          {[122, 136, 150].map((y, idx) => (
            <path
              key={y}
              d={`M 18 ${y} Q 95 ${y - 7 + idx * 2}, 160 ${y} T 302 ${y}`}
              fill="none"
              stroke={accent}
              strokeWidth="0.85"
            />
          ))}
        </svg>
      );
    case 'hills':
      return (
        <svg viewBox="0 0 320 180" className="absolute inset-0 w-full h-full opacity-[0.13] pointer-events-none" aria-hidden="true">
          <path d="M 16 154 Q 90 104, 175 134 T 304 120 L 304 166 L 16 166 Z" fill={accent} fillOpacity="0.16" />
          <path d="M 16 160 Q 120 124, 224 148 T 304 138" fill="none" stroke={accent} strokeWidth="0.9" />
        </svg>
      );
    case 'moon':
      return (
        <svg viewBox="0 0 320 180" className="absolute inset-0 w-full h-full opacity-[0.16] pointer-events-none" aria-hidden="true">
          <circle cx="256" cy="46" r="20" fill="none" stroke={accent} strokeWidth="0.85" />
          <circle cx="262" cy="43" r="14" fill={accent} fillOpacity="0.09" />
        </svg>
      );
    case 'arch':
      return (
        <svg viewBox="0 0 320 180" className="absolute inset-0 w-full h-full opacity-[0.13] pointer-events-none" aria-hidden="true">
          <path d="M 116 166 L 116 74 A 44 44 0 0 1 204 74 L 204 166" fill="none" stroke={accent} strokeWidth="0.9" />
        </svg>
      );
    case 'leaf':
      return (
        <svg viewBox="0 0 320 180" className="absolute inset-0 w-full h-full opacity-[0.15] pointer-events-none" aria-hidden="true">
          <path d="M 252 160 C 248 112, 264 70, 290 38" fill="none" stroke={accent} strokeWidth="0.9" />
          <path d="M 258 114 C 238 104, 230 90, 238 80 C 248 86, 257 96, 258 114 Z" fill="none" stroke={accent} strokeWidth="0.8" />
        </svg>
      );
    case 'lines':
    default:
      return null;
  }
}

export function WorkCover({
  title,
  genre,
  issueNumber,
  coverImage,
  coverDesign,
  aspectClass = 'aspect-[16/10]',
  className = '',
  compact = false,
}: WorkCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);

  if (coverImage && !imgFailed) {
    return (
      <div className={`${aspectClass} ${className} overflow-hidden bg-[#EDE9E0]`}>
        <img
          src={coverImage}
          alt={title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-700 ease-out"
        />
      </div>
    );
  }

  // Fine-press literary quarterly book plate or pure typographic title-only cover
  const bg = coverDesign?.paletteBg || '#F2EFE8';
  const accent = coverDesign?.paletteAccent || '#1E4D3B';
  const ink = coverDesign?.paletteInk || '#181715';
  const motif: CoverMotif = coverDesign?.mode === 'ai-plate' ? coverDesign.motif : 'none';
  const epigraph = coverDesign?.mode === 'ai-plate' ? coverDesign.epigraph : undefined;

  return (
    <div
      className={`${aspectClass} ${className} relative overflow-hidden flex flex-col justify-between select-none ${
        compact ? 'p-6' : 'p-8 md:p-11'
      }`}
      style={{ backgroundColor: bg, color: ink }}
      role="img"
      aria-label={`《${title}》书封`}
    >
      {/* Fine-press inner hairline frame */}
      <div
        className="absolute inset-3 pointer-events-none border opacity-15"
        style={{ borderColor: ink }}
        aria-hidden="true"
      />

      <MotifArtwork motif={motif} accent={accent} />

      {/* Top quiet colophon */}
      <div className="relative z-10 flex items-center justify-between text-[11px] tracking-[0.14em] opacity-65 font-serif">
        <span style={{ color: accent }}>{genre}</span>
        <span className="font-mono tabular-nums tracking-normal">
          {issueNumber ? `No.${String(issueNumber).padStart(2, '0')}` : '手稿'}
        </span>
      </div>

      {/* Centered Literary Title */}
      <div className="relative z-10 my-auto py-3 text-center max-w-[84%] mx-auto">
        <h3
          className={`font-serif font-medium tracking-[0.04em] leading-snug ${
            compact ? 'text-xl md:text-2xl' : 'text-2xl md:text-[32px]'
          }`}
        >
          {title}
        </h3>
        <div
          className="w-7 h-[1px] mx-auto my-3.5 opacity-35"
          style={{ backgroundColor: accent }}
        />
        {epigraph && (
          <p className="font-serif text-xs opacity-70 leading-[1.85] line-clamp-2 max-w-sm mx-auto">
            {epigraph}
          </p>
        )}
      </div>

      {/* Bottom minimalist imprint */}
      <div className="relative z-10 flex items-center justify-between text-[10px] tracking-[0.16em] opacity-40 font-serif">
        <span>纸间</span>
        <span>{coverDesign?.mode === 'ai-plate' ? 'AI 装帧' : '题签'}</span>
      </div>
    </div>
  );
}
