import { usePathname } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';

/** Hover intent: moving the cursor from the trigger into the panel crosses a gap. */
const CLOSE_DELAY_MS = 150;

/**
 * A header trigger that opens a panel on hover, click, Enter or the down arrow,
 * and closes on Escape, a press outside, or when focus or the page moves on.
 */
export function useMenu<T extends HTMLElement = HTMLDivElement>() {
  const pathname = usePathname();
  // Open state remembers the path it was opened on, so navigating closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const panelId = useId();
  const root = useRef<T>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // A mouse click right after hover opened the panel keeps it open, not toggles it shut.
  const openedByHover = useRef(false);

  const cancelClose = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const show = () => {
    cancelClose();
    setOpenOn(pathname);
  };
  const hide = () => {
    cancelClose();
    setOpenOn(null);
  };

  useEffect(() => cancelClose, []);

  // Escape closes and hands focus back; a press outside closes.
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpenOn(null);
      trigger.current?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpenOn(null);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  return {
    open,
    show,
    hide,
    panelId,
    rootProps: {
      ref: root,
      onPointerEnter: (event: React.PointerEvent) => {
        if (event.pointerType !== 'mouse') return;
        if (!open) openedByHover.current = true;
        show();
      },
      onPointerLeave: (event: React.PointerEvent) => {
        if (event.pointerType !== 'mouse') return;
        cancelClose();
        closeTimer.current = setTimeout(() => setOpenOn(null), CLOSE_DELAY_MS);
      },
      onBlur: (event: React.FocusEvent) => {
        if (open && !event.currentTarget.contains(event.relatedTarget as Node | null)) hide();
      },
    },
    triggerProps: {
      ref: trigger,
      type: 'button' as const,
      'aria-expanded': open,
      'aria-controls': panelId,
      onClick: () => {
        if (open && openedByHover.current) openedByHover.current = false;
        else if (open) hide();
        else {
          openedByHover.current = false;
          show();
        }
      },
    },
  };
}
