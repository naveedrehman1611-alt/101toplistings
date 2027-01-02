'use client';

const NAME = 'focus-keyword';
/** For the head of a preview; the live page never has it. */
export const MARK_STYLE = `::highlight(${NAME}) { background: #fde68a; color: #1e293b; }`;

/** What one run of text is: bold words and links stand inside it. */
const BLOCK = 'p,li,h1,h2,h3,h4,h5,h6,td,th,dt,dd,summary,figcaption,blockquote,button,div,section';

/**
 * Colours every place a pattern stands in the parts of a page, in a preview. The
 * browser paints it over the text, so the page itself stays as it is. It follows
 * the page while that changes; the answer takes the colour off again.
 */
export function markWords(frame: HTMLIFrameElement, words: RegExp): () => void {
  const win = frame.contentWindow as (Window & typeof globalThis) | null;
  const doc = frame.contentDocument;
  const all = win?.CSS?.highlights;
  if (!win || !doc?.body || !all) return () => {};

  // What the count leaves out stays plain too, so that the two agree.
  const isButton = (a: Element | null) => a && win.getComputedStyle(a).display === 'inline-flex';
  const draw = () => {
    const runs = new Map<Element, Text[]>();
    const walker = doc.createTreeWalker(doc.body, win.NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const at = n.parentElement;
      const block = at?.closest('[data-part]') && at.closest(BLOCK);
      if (!at || !block || at.closest('nav,button') || isButton(at.closest('a'))) continue;
      const run = runs.get(block);
      if (run) run.push(n as Text);
      else runs.set(block, [n as Text]);
    }
    const ranges: Range[] = [];
    for (const nodes of runs.values()) {
      const text = nodes.map((n) => n.data).join('');
      const at = (i: number): [Text, number] => {
        for (const n of nodes) {
          if (i <= n.length) return [n, i];
          i -= n.length;
        }
        return [nodes[nodes.length - 1], nodes[nodes.length - 1].length];
      };
      for (const m of text.matchAll(words)) {
        const range = doc.createRange();
        range.setStart(...at(m.index));
        range.setEnd(...at(m.index + m[0].length));
        ranges.push(range);
      }
    }
    all.set(NAME, new win.Highlight(...ranges));
  };

  draw();
  let timer = 0;
  const seen = new win.MutationObserver(() => {
    win.clearTimeout(timer);
    timer = win.setTimeout(draw, 150);
  });
  seen.observe(doc.body, { subtree: true, childList: true, characterData: true });
  return () => {
    seen.disconnect();
    win.clearTimeout(timer);
    all.delete(NAME);
  };
}
