import { useState } from 'react';
import { BookOpen } from 'lucide-react';

interface EditorialImageProps {
  src?: string;
  alt: string;
  aspectClass?: string;
  className?: string;
  fallbackTitle?: string;
}

export function EditorialImage({
  src,
  alt,
  aspectClass = 'aspect-[4/3]',
  className = '',
  fallbackTitle,
}: EditorialImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${aspectClass} ${className} flex flex-col items-center justify-center bg-[#EFECE6] text-[#6B6760] px-6 text-center`}
        role="img"
        aria-label={alt}
      >
        <BookOpen className="w-5 h-5 mb-2 opacity-60" strokeWidth={1.5} />
        <span className="font-serif text-sm tracking-wide text-[#4A4741]">
          {fallbackTitle || alt}
        </span>
      </div>
    );
  }

  return (
    <div className={`${aspectClass} ${className} overflow-hidden bg-[#EFECE6]`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className="w-full h-full object-cover transition-transform duration-500 ease-out"
      />
    </div>
  );
}
