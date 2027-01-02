'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { PREVIEW_CHANGED } from '@/lib/site-edit';
import { MARKS, WIDTH, type Device } from './live-preview';

/**
 * A page of the website beside its editor. The server draws it, from its own
 * file, so what stands here is what visitors get; `turn` goes up when there is
 * something new to draw. A click on a part opens the fields it comes from.
 */
export function SitePreviewFrame({
  src,
  turn,
  device,
  onPart,
}: {
  src: string;
  turn: number;
  device: Device;
  onPart: (part: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const opened = useRef(onPart);
  useEffect(() => {
    opened.current = onPart;
  });

  useEffect(() => {
    if (!box.current) return;
    const seen = new ResizeObserver(([e]) =>
      setSize({ w: e.contentRect.width, h: e.contentRect.height }),
    );
    seen.observe(box.current);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    if (turn) frame.current?.contentWindow?.postMessage(PREVIEW_CHANGED, window.location.origin);
  }, [turn]);

  const start = useCallback((el: HTMLIFrameElement | null) => {
    frame.current = el;
    if (!el) return;
    const load = () => {
      const [win, doc] = [el.contentWindow, el.contentDocument];
      if (!win || !doc?.head || !doc.location.pathname.startsWith('/page-preview/')) return;
      if (doc.getElementById('part-marks')) return;
      const marks = doc.createElement('style');
      marks.id = 'part-marks';
      marks.textContent = MARKS;
      doc.head.append(marks);
      // On the window, before anything of the page hears of it.
      win.addEventListener(
        'click',
        (e) => {
          const at = e.target as Element;
          const part = at.closest('[data-part]')?.getAttribute('data-part');
          // A question still opens; the header and the footer stay as they are.
          if (part ? !at.closest('summary') : at.closest('a, button')) e.preventDefault();
          e.stopImmediatePropagation();
          if (part) opened.current(part);
        },
        true,
      );
      win.addEventListener(
        'submit',
        (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
        },
        true,
      );
    };
    el.addEventListener('load', load);
    if (el.contentDocument?.readyState === 'complete') load();
    return () => el.removeEventListener('load', load);
  }, []);

  const width = WIDTH[device];
  const scale = Math.min(1, size.w / width) || 1;
  return (
    <div ref={box} className="relative min-h-0 flex-1 overflow-hidden bg-[#E2E8F0]">
      <iframe
        ref={start}
        title="Preview of the page"
        src={src}
        style={{
          width,
          height: size.h / scale,
          transform: `scale(${scale})`,
          left: Math.max(0, (size.w - width * scale) / 2),
        }}
        className="absolute top-0 origin-top-left border-0 bg-white"
      />
    </div>
  );
}
