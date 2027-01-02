import { parseContent, type Block, type Doc } from './blog-content';

/**
 * The parts of a page of the website in the order the admin gave them. A part
 * of the code is named by its key; one added in the admin carries its own
 * blocks. Pure, so the page, the preview and the editor read it in one way.
 */
export type LayoutItem = {
  key: string;
  hidden: boolean;
  /** Hidden and put away in the editor's list of removed parts. */
  removed?: boolean;
  content: Doc | null;
};

/** Added parts are told apart from the page's own by this start of their key. */
export const ADDED = 'new-';
export const isAdded = (key: string) => key.startsWith(ADDED);

const MAX_PARTS = 80;

export function parseLayout(value: unknown): LayoutItem[] | null {
  const list =
    value && typeof value === 'object' && !Array.isArray(value)
      ? (value as { parts?: unknown }).parts
      : value;
  if (!Array.isArray(list)) return null;
  const seen = new Set<string>();
  const out = list.slice(0, MAX_PARTS).flatMap((raw): LayoutItem[] => {
    const p = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
    const key = typeof p.key === 'string' ? p.key.slice(0, 80) : '';
    if (!/^[a-z0-9][a-z0-9_-]*$/i.test(key) || seen.has(key)) return [];
    seen.add(key);
    const content = isAdded(key) ? parseContent(p.content) : null;
    if (content && !content.content.length) return [];
    return [
      { key, hidden: p.hidden === true, ...(p.removed === true ? { removed: true } : {}), content },
    ];
  });
  return out.length ? out : null;
}

/** As it is kept in the database: only what differs from the page's own parts is long. */
export const storedLayout = (items: LayoutItem[]) => ({
  parts: items.map((i) => ({
    key: i.key,
    ...(i.hidden ? { hidden: true } : {}),
    ...(i.removed ? { removed: true } : {}),
    ...(i.content ? { content: i.content } : {}),
  })),
});

/**
 * The page's parts in their saved order. Parts the saved order does not know
 * (new in the code since) stand after the part they follow in the code; saved
 * parts the code no longer has are dropped.
 */
export function arrange(keys: readonly string[], layout: LayoutItem[] | null): LayoutItem[] {
  const own = new Set(keys);
  const plain = (key: string): LayoutItem => ({ key, hidden: false, content: null });
  if (!layout) return keys.map(plain);
  const out = layout.filter((i) => i.content || own.has(i.key));
  keys.forEach((key, i) => {
    if (out.some((x) => x.key === key)) return;
    const before = out.findIndex((x) => x.key === keys[i - 1]);
    out.splice(i === 0 ? 0 : before + 1 || out.length, 0, plain(key));
  });
  return out;
}

/** Whether the order and the hidden parts are the page's own, with nothing added. */
export const isOwnOrder = (keys: readonly string[], items: LayoutItem[]) =>
  items.length === keys.length &&
  items.every((i, n) => i.key === keys[n] && !i.hidden && !i.removed && !i.content);

/** Every block of every part added in the admin, as one document. */
export const addedDoc = (items: LayoutItem[] | null): Doc => ({
  type: 'doc',
  content: (items ?? []).flatMap((i): Block[] => (i.content && !i.hidden ? i.content.content : [])),
});
