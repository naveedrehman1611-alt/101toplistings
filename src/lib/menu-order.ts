import 'server-only';
import { check } from './action-flow';
import { writeAudit } from './audit';
import { FormError } from './form-data';
import type { createClient } from './supabase-server';

type Db = Awaited<ReturnType<typeof createClient>>;

/**
 * Moves an item one place up or down among its siblings. The whole sibling
 * list is renumbered 10, 20, 30… rather than swapping two values, because
 * seeded or hand-edited rows can share a sort_order, and a swap of equal
 * values would do nothing. Shared by Admin → Menus and the page editor.
 */
export async function moveInMenu(
  supabase: Db,
  userId: string,
  id: string,
  direction: 'up' | 'down',
  /** Step over hidden links, for a screen that does not list them. */
  visible = false,
): Promise<string> {
  const item = check(
    await supabase
      .from('menu_items')
      .select('id, menu_id, parent_id, label')
      .eq('id', id)
      .maybeSingle(),
  ) as { id: string; menu_id: string; parent_id: string | null; label: string } | null;
  if (!item) throw new FormError('Menu item not found.');

  let siblingsQuery = supabase
    .from('menu_items')
    .select('id, sort_order, is_visible')
    .eq('menu_id', item.menu_id);
  siblingsQuery = item.parent_id
    ? siblingsQuery.eq('parent_id', item.parent_id)
    : siblingsQuery.is('parent_id', null);
  const siblings = check(await siblingsQuery.order('sort_order').order('id')) as {
    id: string;
    sort_order: number;
    is_visible: boolean;
  }[];

  const from = siblings.findIndex((s) => s.id === id);
  const step = direction === 'up' ? -1 : 1;
  let to = from + step;
  while (visible && siblings[to] && !siblings[to].is_visible) to += step;
  if (from < 0 || to < 0 || to >= siblings.length) {
    return `${item.label} is already at the ${direction === 'up' ? 'top' : 'bottom'}.`;
  }
  const reordered = siblings.filter((_, i) => i !== from);
  reordered.splice(to, 0, siblings[from]);

  const after = reordered.map((s, i) => ({ id: s.id, sort_order: (i + 1) * 10 }));
  for (const row of after) {
    const old = siblings.find((b) => b.id === row.id);
    if (old?.sort_order === row.sort_order) continue;
    check(
      await supabase.from('menu_items').update({ sort_order: row.sort_order }).eq('id', row.id),
    );
  }
  await writeAudit(userId, 'update', 'menu_item', id, { order: siblings }, { order: after });
  return `Moved ${item.label} ${direction}.`;
}
