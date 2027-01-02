/**
 * Cleans what Word, Google Docs or a web page puts on the clipboard before the
 * editor reads it: structure, bold, italic, underline and links stay; colours,
 * fonts and the other program's own markup go. Scripts never get this far: the
 * document is parsed without running, and the editor has no block for one.
 */
const KEEP_STYLE = ['font-weight', 'font-style', 'text-decoration', 'text-align'];

export function cleanPastedHtml(html: string): string {
  // Copied inside this editor: already ours.
  if (html.includes('data-pm-slice')) return html;
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc
    .querySelectorAll('script, style, meta, link, title, iframe, object, img, svg')
    .forEach((e) => {
      e.remove();
    });
  wordLists(doc);

  doc.body.querySelectorAll<HTMLElement>('*').forEach((el) => {
    // Google Docs wraps everything in <b style="font-weight:normal">.
    if (el.tagName === 'B' && /^(normal|400)$/.test(el.style.fontWeight)) {
      el.replaceWith(...el.childNodes);
      return;
    }
    const kept = KEEP_STYLE.map((p) => [p, el.style.getPropertyValue(p)]).filter(([, v]) => v);
    for (const a of [...el.attributes]) {
      if (!['href', 'colspan', 'rowspan', 'start'].includes(a.name)) el.removeAttribute(a.name);
    }
    for (const [p, v] of kept) el.style.setProperty(p, v);
    // The post title is the page's only h1.
    const level = { H1: 'h2', H5: 'h4', H6: 'h4' }[el.tagName];
    if (level) {
      const h = doc.createElement(level);
      h.append(...el.childNodes);
      el.replaceWith(h);
    }
  });
  // A heading that is also marked bold would carry the mark for nothing.
  doc.querySelectorAll<HTMLElement>('h2 *, h3 *, h4 *').forEach((e) => {
    e.style?.removeProperty('font-weight');
    if (e.tagName === 'B' || e.tagName === 'STRONG') e.replaceWith(...e.childNodes);
  });
  return doc.body.innerHTML;
}

/** Word writes a list as plain paragraphs with a typed bullet; this makes it a list. */
function wordLists(doc: Document) {
  const items = [...doc.querySelectorAll<HTMLElement>('p[class^="MsoListParagraph"]')];
  let list: HTMLElement | null = null;
  let last: Element | null = null;
  for (const p of items) {
    const marker = [...p.querySelectorAll<HTMLElement>('span')].find((s) =>
      /mso-list:\s*Ignore/i.test(s.getAttribute('style') ?? ''),
    );
    const tag = /^\s*(\d+|[a-z])[.)]/i.test(marker?.textContent ?? '') ? 'ol' : 'ul';
    marker?.remove();
    if (!list || p.previousElementSibling !== last || list.tagName.toLowerCase() !== tag) {
      list = doc.createElement(tag);
      p.before(list);
    }
    const li = doc.createElement('li');
    li.append(...p.childNodes);
    list.append(li);
    p.remove();
    last = list;
  }
}
