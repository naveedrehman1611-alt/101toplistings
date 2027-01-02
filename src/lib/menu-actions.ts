'use server';

import { createClient } from './supabase-server';
import { requireRole } from './auth';
import { writeAudit } from './audit';
import { check, runAndReturn } from './action-flow';
import { FormError, bool, required, text, uuid } from './form-data';
import { checkLink } from './link-rules';
import { moveInMenu } from './menu-order';
import { keepOriginals } from './site-edit-data';

// Each action re-checks the role itself: a Server Action is a public endpoint,
// so the admin layout's check does not protect it. RLS enforces it a third time.

const PATH = '/admin/menus';

type MenuItemRow = {
  id: string;
  menu_id: string;
  parent_id: string | null;
  label: string;
  url: string;
  sort_order: number;
  is_external: boolean;
  is_visible: boolean;
  page_id: string | null;
};

async function loadItem(supabase: Awaited<ReturnType<typeof createClient>>, id: string) {
  const row = check(
    await supabase.from('menu_items').select('*').eq('id', id).maybeSingle(),
  ) as MenuItemRow | null;
  if (!row) throw new FormError('Menu item not found.');
  return row;
}

export async function saveMenuItem(fd: FormData) {
  const user = await requireRole('editor');
  await runAndReturn(PATH, async () => {
    const supabase = await createClient();
    await keepOriginals(supabase);
    const id = uuid(fd, 'id');
    const label = required(fd, 'label', 'Label', 80);
    const link = checkLink(required(fd, 'url', 'URL', 500), 'URL');
    const isVisible = bool(fd, 'is_visible');

    const before = id ? await loadItem(supabase, id) : null;
    // An edit keeps its menu; the menu_id field only matters for a new item.
    const menuId = before?.menu_id ?? uuid(fd, 'menu_id');
    if (!menuId) throw new FormError('Choose a menu.');
    const menu = check(await supabase.from('menus').select('id').eq('id', menuId).maybeSingle());
    if (!menu) throw new FormError('Menu not found.');

    // Where it stands. The website shows two levels: a link, and the links under it.
    const parentId = uuid(fd, 'parent_id') || null;
    if (parentId && parentId !== before?.parent_id) {
      const parent = await loadItem(supabase, parentId);
      if (parent.menu_id !== menuId || parent.parent_id || parent.id === id) {
        throw new FormError('Choose a main link of the same menu.');
      }
      const { count } = before
        ? await supabase
            .from('menu_items')
            .select('id', { count: 'exact', head: true })
            .eq('parent_id', before.id)
        : { count: 0 };
      if (count) throw new FormError(`${label} has links of its own under it. Move them first.`);
    }

    // The header and footer key their links by URL, so a repeat would collide.
    let dupes = supabase
      .from('menu_items')
      .select('id', { count: 'exact', head: true })
      .eq('menu_id', menuId)
      .eq('url', link.url);
    if (before) dupes = dupes.neq('id', before.id);
    const { count } = await dupes;
    if (count) throw new FormError('That menu already links to this URL.');

    const row = {
      label,
      url: link.url,
      is_external: link.isExternal,
      is_visible: isVisible,
      parent_id: parentId,
    };
    if (before) {
      // The page's own screen sets these; the database keeps them in step with it.
      if (before.page_id && (link.url !== before.url || parentId !== before.parent_id)) {
        throw new FormError(
          `${before.label} is a page made in Pages. Change its address and place on the page’s Menu tab.`,
        );
      }
      const after = check(
        await supabase.from('menu_items').update(row).eq('id', before.id).select('*').maybeSingle(),
      );
      await writeAudit(user.id, 'update', 'menu_item', before.id, before, after);
      return `Saved ${label}.`;
    }

    // New items go to the end of the menu.
    const last = check(
      await supabase
        .from('menu_items')
        .select('sort_order')
        .eq('menu_id', menuId)
        .order('sort_order', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ) as { sort_order: number } | null;
    const after = check(
      await supabase
        .from('menu_items')
        .insert({ ...row, menu_id: menuId, sort_order: (last?.sort_order ?? 0) + 10 })
        .select('*')
        .single(),
    );
    await writeAudit(user.id, 'create', 'menu_item', after.id, null, after);
    return `Added ${label}.`;
  });
}

export async function deleteMenuItem(fd: FormData) {
  const user = await requireRole('editor');
  await runAndReturn(PATH, async () => {
    const supabase = await createClient();
    await keepOriginals(supabase);
    const id = uuid(fd, 'id');
    if (!id) throw new FormError('Nothing selected.');
    const before = await loadItem(supabase, id);
    // parent_id cascades, so deleting a parent would silently take its children.
    const { count } = await supabase
      .from('menu_items')
      .select('id', { count: 'exact', head: true })
      .eq('parent_id', id);
    if (count)
      throw new FormError(`${before.label} has ${count} child link(s). Remove them first.`);
    check(await supabase.from('menu_items').delete().eq('id', id));
    await writeAudit(user.id, 'delete', 'menu_item', id, before, null);
    return `Deleted ${before.label}.`;
  });
}

export async function toggleMenuItem(fd: FormData) {
  const user = await requireRole('editor');
  await runAndReturn(PATH, async () => {
    const supabase = await createClient();
    await keepOriginals(supabase);
    const id = uuid(fd, 'id');
    if (!id) throw new FormError('Nothing selected.');
    const before = await loadItem(supabase, id);
    const after = check(
      await supabase
        .from('menu_items')
        .update({ is_visible: !before.is_visible })
        .eq('id', id)
        .select('*')
        .maybeSingle(),
    );
    await writeAudit(user.id, 'update', 'menu_item', id, before, after);
    return after?.is_visible ? `${before.label} is shown.` : `${before.label} is hidden.`;
  });
}

export async function moveMenuItem(fd: FormData) {
  const user = await requireRole('editor');
  await runAndReturn(PATH, async () => {
    const id = uuid(fd, 'id');
    if (!id) throw new FormError('Nothing selected.');
    const direction = text(fd, 'direction', 10);
    if (direction !== 'up' && direction !== 'down') throw new FormError('Unknown direction.');
    return moveInMenu(await createClient(), user.id, id, direction);
  });
}
