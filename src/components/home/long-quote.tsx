'use client';

import { useState } from 'react';
import { paragraphs } from '@/lib/content/schema';

/** Longer than this and the card would stretch every card beside it. */
const LONG = 320;

/** A testimonial's words. A long one opens in place; all of it is in the HTML. */
export function LongQuote({ text, cite }: { text: string; cite?: string }) {
  const long = text.length > LONG || text.split('\n').length > 8;
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-3 flex-1">
      <blockquote
        cite={cite}
        className={`font-body-md text-body-md text-on-surface-variant break-words ${
          long && !open ? 'line-clamp-[8]' : 'space-y-3'
        }`}
      >
        {paragraphs(text).map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </blockquote>
      {long ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="text-brand-700 focus-visible:ring-primary-container mt-2 cursor-pointer rounded text-sm font-semibold hover:underline focus-visible:ring-2 focus-visible:outline-hidden"
        >
          {open ? 'Read less' : 'Read more'}
        </button>
      ) : null}
    </div>
  );
}
