'use client';

import { useDeferredValue, useMemo } from 'react';
import { contentLinks, contentText, inlineText, walk, type Doc } from '@/lib/blog-content';
import { analyse, tokens } from '@/lib/keyword-density';
import { isInternalHref } from '@/lib/markdown-links';

export type SeoFields = {
  title: string;
  slug: string;
  seoTitle: string;
  seoDescription: string;
  keyword: string;
};

type Check = { tone: 'ok' | 'warn' | 'info'; text: string };

const syllables = (w: string) =>
  Math.max(
    1,
    (
      w
        .toLowerCase()
        .replace(/e$/, '')
        .match(/[aeiouy]+/g) ?? []
    ).length,
  );

/** Flesch reading ease, for English: 60 and up is plain writing. */
function readability(doc: Doc): Check | null {
  // Whole sentences only; a list of names would read as one very long one.
  const text = [...walk(doc)]
    .filter((b) => b.type === 'paragraph')
    .map(inlineText)
    .join('\n');
  const words = text.match(/[A-Za-z][A-Za-z']*/g) ?? [];
  if (words.length < 100) return null;
  const sentences = Math.max(
    1,
    text.split(/[.!?]+(?=\s|$)|\n+/).filter((s) => /\w/.test(s)).length,
  );
  const score = Math.round(
    206.835 -
      1.015 * (words.length / sentences) -
      84.6 * (words.reduce((n, w) => n + syllables(w), 0) / words.length),
  );
  return score >= 60
    ? { tone: 'ok', text: `Readability: easy to read (${score} of 100)` }
    : score >= 40
      ? { tone: 'info', text: `Readability: fairly hard to read (${score} of 100)` }
      : {
          tone: 'warn',
          text: `Readability: hard to read (${score} of 100). Try shorter sentences and words.`,
        };
}

function checks(doc: Doc, f: SeoFields): Check[] {
  const out: Check[] = [
    f.title.trim()
      ? { tone: 'ok', text: 'One H1 on the page: the title' }
      : { tone: 'warn', text: 'The post has no title yet' },
  ];
  const text = contentText(doc);
  const title = f.seoTitle.trim() || f.title.trim();
  const has = (where: string) => {
    const words = ` ${tokens(where.replace(/-/g, ' ')).join(' ')} `;
    return words.includes(` ${tokens(f.keyword).join(' ')} `);
  };
  const report = analyse(text, { title, keyword: f.keyword });
  if (report.keyword) {
    const say = (ok: boolean, yes: string, no: string): Check =>
      ok ? { tone: 'ok', text: yes } : { tone: 'warn', text: no };
    out.push(
      say(has(title), 'Keyword is in the title', 'Keyword is not in the title'),
      say(
        report.keyword.inFirst100,
        'Keyword is in the first 100 words',
        'Keyword is not in the first 100 words',
      ),
      say(
        has(f.slug || f.title),
        'Keyword is in the address',
        'Keyword is not in the address (slug)',
      ),
      say(
        has(f.seoDescription),
        'Keyword is in the meta description',
        'Keyword is not in the meta description',
      ),
      {
        tone: 'info',
        text: `Keyword density: ${report.keyword.density}% (${report.keyword.count} times). For information only.`,
      },
    );
  } else out.push({ tone: 'info', text: 'Write a focus keyword to check it against the post' });

  if (title.length > 60) {
    out.push({
      tone: 'warn',
      text: `SEO title is ${title.length} characters; aim for 60 or fewer`,
    });
  }
  const d = f.seoDescription.trim().length;
  out.push(
    !d
      ? { tone: 'warn', text: 'No meta description; the standfirst is used' }
      : d > 160
        ? { tone: 'warn', text: `Meta description is ${d} characters; aim for 160 or fewer` }
        : { tone: 'ok', text: `Meta description: ${d} characters` },
  );
  const reading = readability(doc);
  if (reading) out.push(reading);

  const links = contentLinks(doc);
  const internal = links.filter(isInternalHref).length;
  out.push({
    tone: internal ? 'ok' : 'warn',
    text: `${internal} internal link${internal === 1 ? '' : 's'}, ${links.length - internal} external`,
  });
  const images = [...walk(doc)].filter((b) => b.type === 'image');
  const bare = images.filter((b) => !String(b.attrs?.alt ?? '').trim()).length;
  if (bare) {
    out.push({
      tone: 'warn',
      text: `${bare} picture${bare === 1 ? ' has' : 's have'} no alt text`,
    });
  } else if (images.length) out.push({ tone: 'ok', text: 'Every picture has alt text' });
  out.push({
    tone: 'info',
    text: `${report.totalWords.toLocaleString('en-US')} words, ${
      [...walk(doc)].filter((b) => b.type === 'heading').length
    } headings`,
  });
  return out;
}

const MARK = {
  ok: { sign: '✓', cls: 'text-[#0C8226]', say: 'Good: ' },
  warn: { sign: '!', cls: 'text-[#B45309]', say: 'To improve: ' },
  info: { sign: '·', cls: 'text-[#64748B]', say: '' },
};

/** Advice while writing. It never stops a save. */
export function SeoChecks({ doc, fields }: { doc: Doc; fields: SeoFields }) {
  const d = useDeferredValue(doc);
  const f = useDeferredValue(fields);
  const list = useMemo(() => checks(d, f), [d, f]);
  return (
    <ul className="m-0 list-none divide-y divide-[#F1F5F9] p-0 text-[13px]" data-seo-checks>
      {list.map((c) => (
        <li key={c.text} className="flex gap-2 py-1.5">
          <b aria-hidden className={`w-3 shrink-0 text-center ${MARK[c.tone].cls}`}>
            {MARK[c.tone].sign}
          </b>
          <span>
            <span className="sr-only">{MARK[c.tone].say}</span>
            {c.text}
          </span>
        </li>
      ))}
    </ul>
  );
}
