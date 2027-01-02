import { maskPhonesInText } from './phone';

/**
 * Tagline, else the start of the description as plain text. Descriptions can
 * hold markdown or pasted HTML, and a stray "**" or "<br>" in a list of results
 * reads as a bug. No locale APIs, so every runtime cuts the same text.
 */
export function toExcerpt(
  tagline: string | null,
  description: string | null,
  max = 320,
): string | null {
  const source = tagline?.trim() ? tagline : plainText(description ?? '');
  const text = maskPhonesInText(source.replace(/\s+/g, ' ').trim());
  if (!text) return null;
  if (text.length <= max) return text;
  // Cut on a word boundary; a single unbroken run (a long URL) is cut where it is.
  const space = text.lastIndexOf(' ', max);
  return `${text.slice(0, space > 0 ? space : max).replace(/[\s,;:.–—-]+$/, '')}…`;
}

function plainText(markdown: string): string {
  return (
    markdown
      .replace(/!\[[^\]]*\]\((?:[^()]|\([^()]*\))*\)/g, ' ')
      .replace(/\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, '$1')
      // A tag must start with a letter, so "under < 500" survives as text.
      .replace(/<\/?[a-z][^<>]*>/gi, ' ')
      .replace(/^[ \t]*(?:(?:#{1,6}|[-*+]|\d+[.)])[ \t]+|>[ \t]*)+/gm, '')
      // Underscores inside a word (snake_case, info_desk@…) are text, not emphasis.
      .replace(/[*`~]+|(?<![A-Za-z0-9])_+|_+(?![A-Za-z0-9])/g, '')
  );
}
