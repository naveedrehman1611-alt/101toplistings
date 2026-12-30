/**
 * Where sentences end in editable copy, which is plain text or one line of
 * markdown. Used for meta descriptions and page introductions, so neither is
 * cut in the middle of a sentence or inside a link.
 */

// A full stop after one of these does not end the sentence.
const SHORT_FORMS =
  /(?:^|[\s(["'])(?:St|Mt|Ft|Dr|Mr|Mrs|Ms|Prof|Jr|Sr|Co|Corp|Inc|Ltd|No|vs|approx|etc|e\.g|i\.e|U\.S|U\.K|U\.A\.E|D\.C|[A-Z])\.$/;

/** The index just after each sentence, in order. The end of the text is always the last one. */
export function sentenceEnds(text: string): number[] {
  // The stretches a sentence may not end in: [link text](address).
  const links = [...text.matchAll(/\[[^\]\n]*\]\([^)\s]*\)/g)].map(
    (m) => [m.index, m.index + m[0].length] as const,
  );
  const ends: number[] = [];
  for (const m of text.matchAll(/[.!?…]+["'”’)\]*_]*(?=\s|$)/g)) {
    const end = m.index + m[0].length;
    if (links.some(([a, b]) => m.index >= a && end < b)) continue;
    if (m[0].startsWith('.') && SHORT_FORMS.test(text.slice(0, m.index + 1))) continue;
    // "Open 9 a.m. to 5 p.m. daily": the next sentence starts with a capital, a digit or markup.
    const next = text.slice(end).trimStart();
    if (next && !/^[\p{Lu}\p{N}["'“‘(*_]/u.test(next)) continue;
    ends.push(end);
  }
  const whole = text.trimEnd().length;
  if (whole && ends.at(-1) !== whole) ends.push(whole);
  return ends;
}

/** The first `count` sentences, exactly as written. */
export function firstSentences(text: string, count: number): string {
  const ends = sentenceEnds(text);
  return ends.length ? text.slice(0, ends[Math.min(count, ends.length) - 1]) : '';
}
