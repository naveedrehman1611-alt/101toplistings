import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { check } from './action-flow';
import { mediaIds, walk, type CardItem, type Doc } from './blog-content';
import { FormError } from './form-data';

/**
 * Checks every picture of an article against the media library, so its address
 * and size come from there and never from the form.
 */
export async function fillImages(supabase: SupabaseClient, doc: Doc) {
  const ids = mediaIds(doc);
  if (!ids.length) return;
  const rows = check(
    await supabase.from('media').select('id, path, width, height').in('id', ids),
  ) as { id: string; path: string; width: number | null; height: number | null }[];
  const byId = new Map(rows.map((r) => [r.id, r]));
  const stored = (id: unknown) => {
    const m = byId.get(String(id));
    if (!m) {
      throw new FormError(
        'An image in the text is no longer in the media library. Remove it or upload it again.',
      );
    }
    return { path: m.path, width: m.width, height: m.height };
  };
  for (const b of walk(doc)) {
    if (b.type === 'image') {
      if (b.attrs?.id) b.attrs = { ...b.attrs, ...stored(b.attrs.id) };
    } else if (b.type === 'cards') {
      const items = ((b.attrs?.items as CardItem[]) ?? []).map((i) =>
        i.image ? { ...i, image: { ...i.image, ...stored(i.image.id) } } : i,
      );
      b.attrs = { ...b.attrs, items };
    }
  }
}
