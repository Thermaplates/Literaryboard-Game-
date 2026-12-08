import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { MoreHorizontal } from 'lucide-react';

interface CompactGameMenuProps {
  children: ReactNode;
}

export function CompactGameMenu({ children }: CompactGameMenuProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number }>({ top: 44, left: 8 });

  const updatePosition = () => {
    const btn = triggerRef.current;
    if (!btn || typeof window === 'undefined') return;
    const rect = btn.getBoundingClientRect();
    const panelWidth = Math.min(240, window.innerWidth - 16);
    const preferredLeft =
      rect.right < panelWidth + 8 ? rect.left : rect.right - panelWidth;
    const left = Math.max(8, Math.min(preferredLeft, window.innerWidth - panelWidth - 8));
    const top = Math.min(rect.bottom + 4, window.innerHeight - 160);
    setPos({ top, left });
  };

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    const onResize = () => updatePosition();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || panelRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };

    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  return (
    <div className="relative shrink-0">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((isOpen) => !isOpen)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex items-center gap-1 rounded-md border border-[#A6834B]/70 bg-[#1A1717] hover:bg-[#241E1E] px-2 py-1 text-[11px] font-semibold text-[#FDE68A] cursor-pointer"
      >
        <MoreHorizontal className="h-3.5 w-3.5" />
        Menu
      </button>
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            role="menu"
            style={{ top: pos.top, left: pos.left }}
            className="compact-game-menu-panel fixed z-[120] flex max-h-[calc(100dvh-56px)] w-60 flex-col gap-1 overflow-y-auto slim-scroll rounded-xl border border-[#A6834B]/85 bg-[#141313]/[0.98] p-2 shadow-2xl"
            onClick={(event) => {
              if (
                event.target instanceof Element &&
                event.target.closest('[data-keep-menu-open]')
              ) {
                return;
              }
              setOpen(false);
            }}
          >
            {children}
          </div>,
          document.body
        )}
    </div>
  );
}
