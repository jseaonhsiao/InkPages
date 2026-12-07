import { AVATAR_PRESETS, AvatarPreset } from '../types';

interface AuthorAvatarProps {
  penName: string;
  avatarPreset?: AvatarPreset;
  avatarUrl?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

export function AuthorAvatar({
  penName,
  avatarPreset = 'ink-green',
  avatarUrl,
  size = 'md',
  className = '',
}: AuthorAvatarProps) {
  const preset = AVATAR_PRESETS.find((p) => p.id === avatarPreset) ?? AVATAR_PRESETS[0];
  const sizeClass = {
    xs: 'w-6 h-6 text-xs',
    sm: 'w-8 h-8 text-sm',
    md: 'w-12 h-12 text-xl',
    lg: 'w-14 h-14 text-2xl',
  }[size];

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={penName}
        referrerPolicy="no-referrer"
        className={`${sizeClass} ${className} rounded-sm object-cover border border-[#DCD6CA] shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} ${preset.bgClass} ${preset.textClass} ${preset.borderClass} ${className} rounded-sm border flex items-center justify-center font-serif font-semibold shrink-0 select-none`}
      aria-hidden="true"
    >
      {penName.slice(0, 1) || '纸'}
    </div>
  );
}
