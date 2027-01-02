'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export const WIDTH = { desktop: 1280, phone: 390 } as const;
export type Device = keyof typeof WIDTH;

export const MARKS = `
  [data-part] { cursor: pointer; }
  [data-part]:hover { outline: 2px dashed #1884e7; outline-offset: 4px; }
  [data-part="title"]:hover, [data-part="hero"]:hover { outline-offset: -4px; }
`;

/**
 * The page as it is being written, in a window of its own width, so that a
 * phone shows what a phone shows. It is drawn straight into the frame, without
 * asking the server; a click on a part opens the fields it comes from.
 */
export function LivePreview({
  device,
  onPart,
  children,
}: {
  device: Device;
  onPart: (part: string) => void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [body, setBody] = useState<HTMLElement | null>(null);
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

  const start = useCallback((frame: HTMLIFrameElement | null) => {
    if (!frame) return;
    let sheets: MutationObserver | null = null;
    const load = () => {
      const doc = frame.contentDocument;
      if (!doc?.body) return;
      sheets?.disconnect();
      // The site's own styles and fonts, as this page has them.
      const copy = (n: Node) => {
        if (
          n instanceof HTMLStyleElement ||
          (n instanceof HTMLLinkElement && n.rel === 'stylesheet')
        ) {
          doc.head.append(n.cloneNode(true));
        }
      };
      doc.head.replaceChildren();
      document.head.childNodes.forEach(copy);
      const own = doc.createElement('style');
      own.textContent = MARKS;
      doc.head.append(own);
      sheets = new MutationObserver((list) => list.forEach((m) => m.addedNodes.forEach(copy)));
      sheets.observe(document.head, { childList: true });
      doc.documentElement.className = document.documentElement.className;
      doc.body.className = document.body.className;
      doc.addEventListener(
        'click',
        (e) => {
          const el = e.target as Element;
          // A question still opens; nothing else in the preview does anything itself.
          if (!el.closest('summary')) e.preventDefault();
          e.stopPropagation();
          const part = el.closest('[data-part]')?.getAttribute('data-part');
          if (part) opened.current(part);
        },
        true,
      );
      doc.addEventListener('submit', (e) => e.preventDefault(), true);
      setBody(doc.body);
    };
    frame.addEventListener('load', load);
    if (frame.contentDocument?.readyState === 'complete') load();
    return () => {
      frame.removeEventListener('load', load);
      sheets?.disconnect();
    };
  }, []);

  const width = WIDTH[device];
  const scale = Math.min(1, size.w / width) || 1;
  return (
    <div ref={box} className="relative min-h-0 flex-1 overflow-hidden bg-[#E2E8F0]">
      <iframe
        ref={start}
        title="Preview of the page"
        srcDoc="<!doctype html><html lang='en'><head></head><body></body></html>"
        style={{
          width,
          height: size.h / scale,
          transform: `scale(${scale})`,
          left: Math.max(0, (size.w - width * scale) / 2),
        }}
        className="absolute top-0 origin-top-left border-0 bg-white"
      />
      {body ? createPortal(children, body) : null}
    </div>
  );
}
