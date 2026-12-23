import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface GothicAssetButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'obsidian' | 'crimson';
  children: ReactNode;
}

/**
 * Universal Gothic Game Button backed by the custom trimmed PNG frames
 * (`/ui/btn-obsidian.png` and `/ui/btn-crimson.png`).
 */
export function GothicAssetButton({
  variant = 'obsidian',
  className = '',
  style,
  children,
  ...rest
}: GothicAssetButtonProps) {
  const bgUrl = variant === 'crimson' ? '/ui/btn-crimson.png' : '/ui/btn-obsidian.png';
  return (
    <button
      {...rest}
      style={{
        backgroundImage: `url('${bgUrl}')`,
        backgroundSize: '100% 100%',
        backgroundRepeat: 'no-repeat',
        backgroundPosition: 'center',
        ...style,
      }}
      className={`relative inline-flex items-center justify-center gap-2 font-display font-bold uppercase tracking-[0.16em] text-[#FFFDF7] drop-shadow-[0_6px_18px_rgba(0,0,0,0.65)] transition duration-150 hover:brightness-115 active:scale-[0.985] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer select-none ${className}`}
    >
      {children}
    </button>
  );
}
