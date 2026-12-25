'use client';

import { useState, useTransition } from 'react';
import { DataTable, type TableRow } from './data-table';
import { Dialog, useDialog } from './dialog';
import { FormField, btn, inputCls, rowAct, selectCls } from './kit';
import { toast } from './toaster';

export type CatalogItem = { id: string; name: string; group: string; count: number; slug: string };

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/**
 * Areas and Amenities: real rows from the database. With `actions` (Amenities)
 * Add, Rename and Delete are saved. Without them (Areas) they only change this
 * screen for now, and every such change says so in its toast.
 */
export function CatalogPreview({
  noun,
  nameLabel,
  groupLabel,
  groups,
  items: initial,
  countNoun,
  actions,
}: {
  noun: string;
  nameLabel: string;
  /** Column and select label for the grouping, such as City; omit for none. */
  groupLabel?: string;
  groups: string[];
  items: CatalogItem[];
  /** What the count counts, singular, such as "listing". */
  countNoun: string;
  /** Server actions reading `id` and `name`; they reload the page with the outcome. */
  actions?: {
    save: (fd: FormData) => Promise<void>;
    remove: (fd: FormData) => Promise<void>;
  };
}) {
  const countLabel = (n: number) => `${n} ${countNoun}${n === 1 ? '' : 's'}`;
  const [local, setItems] = useState(initial);
  const items = actions ? initial : local;
  const [pending, start] = useTransition();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<CatalogItem | null>(null);
  const [name, setName] = useState('');
  const [group, setGroup] = useState(groups[0] ?? '');
  const { ask, node } = useDialog();

  const many = noun === 'amenity' ? 'amenities' : `${noun}s`;

  const close = () => {
    setAdding(false);
    setEditing(null);
    setName('');
  };

  const save = () => {
    const n = name.trim();
    if (actions) {
      const fd = new FormData();
      if (editing) fd.set('id', editing.id);
      fd.set('name', n);
      start(() => actions.save(fd));
    } else {
      setItems([{ id: `new-${Date.now()}`, name: n, group, count: 0, slug: slugify(n) }, ...items]);
      toast(`${n} added (preview — not saved)`);
    }
    close();
  };

  /** What deleting these does to the listings that use them. */
  const warning = (ids: string[]) => {
    if (!actions) return 'Preview only: nothing is deleted yet.';
    const used = items.filter((i) => ids.includes(i.id) && i.count);
    if (!used.length) return 'No listing uses it. This can’t be undone.';
    return `In use: ${used.map((i) => `${i.name} (${countLabel(i.count)})`).join(', ')}. It disappears from those listings too. This can’t be undone.`;
  };

  const remove = (ids: string[]) => {
    if (actions) {
      const fd = new FormData();
      for (const id of ids) fd.append('id', id);
      start(() => actions.remove(fd));
      return;
    }
    const before = items;
    setItems(items.filter((i) => !ids.includes(i.id)));
    toast(
      `${ids.length > 1 ? `${ids.length} ${noun}s` : `1 ${noun}`} removed (preview — not saved)`,
      {
        undo: () => setItems(before),
      },
    );
  };

  const rows: TableRow[] = items.map((x) => ({
    id: x.id,
    filter: x.group,
    search: `${x.name} ${x.group} ${x.slug}`,
    sort: { name: x.name, group: x.group, count: x.count, slug: x.slug },
    cells: [
      <div key="n" className="max-w-full truncate font-semibold">
        {x.name}
      </div>,
      ...(groupLabel
        ? [
            <div key="g" className="max-w-full truncate">
              {x.group || '—'}
            </div>,
          ]
        : []),
      <div key="c">{countLabel(x.count)}</div>,
      <code
        key="s"
        className="max-w-full truncate rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[12.5px]"
      >
        {x.slug}
      </code>,
    ],
    actions: (
      <>
        {actions ? (
          <button
            type="button"
            disabled={pending}
            className={rowAct.base}
            onClick={() => {
              setEditing(x);
              setName(x.name);
            }}
          >
            Rename
          </button>
        ) : null}
        <button
          type="button"
          disabled={pending}
          className={rowAct.bad}
          onClick={() =>
            ask({
              title: `Delete ${x.name}?`,
              body: warning([x.id]),
              ok: 'Delete',
              danger: true,
              onOk: () => remove([x.id]),
            })
          }
        >
          Delete
        </button>
      </>
    ),
  }));

  return (
    <>
      <div className="-mt-1 flex justify-end">
        <button type="button" className={btn.primary} onClick={() => setAdding(true)}>
          Add {noun}
        </button>
      </div>
      <DataTable
        columns={[
          { key: 'name', label: nameLabel, width: 'minmax(200px,1.4fr)' },
          ...(groupLabel ? [{ key: 'group', label: groupLabel }] : []),
          { key: 'count', label: 'Used by', width: '130px' },
          { key: 'slug', label: 'Slug', width: 'minmax(200px,1.4fr)' },
        ]}
        rows={rows}
        filters={
          groups.length
            ? [{ value: 'all', label: 'All' }, ...groups.map((g) => ({ value: g, label: g }))]
            : undefined
        }
        searchPlaceholder={`Search ${many}…`}
        actionsWidth={actions ? '170px' : '120px'}
        emptyText={`No ${many} yet.`}
        bulk={[
          {
            label: 'Delete',
            tone: 'bad',
            run: (ids) =>
              ask({
                title: `Delete ${ids.length} ${many}?`,
                body: warning(ids),
                ok: 'Delete',
                danger: true,
                onOk: () => remove(ids),
              }),
          },
        ]}
      />
      {node}
      {adding || editing ? (
        <Dialog
          title={editing ? `Rename ${editing.name}` : `Add ${noun}`}
          body={
            actions ? undefined : 'Preview only: the new row appears here but is not saved yet.'
          }
          onCancel={close}
          footer={
            <>
              <button type="button" className={btn.secondary} onClick={close}>
                Cancel
              </button>
              <button type="button" className={btn.primary} disabled={!name.trim()} onClick={save}>
                {editing ? 'Save' : `Add ${noun}`}
              </button>
            </>
          }
        >
          <FormField label={nameLabel} htmlFor="cat-name" required>
            <input
              id="cat-name"
              autoFocus
              maxLength={80}
              value={name}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && name.trim()) save();
              }}
              onChange={(e) => setName(e.target.value)}
              className={inputCls}
            />
          </FormField>
          {groupLabel && groups.length ? (
            <FormField label={groupLabel} htmlFor="cat-group">
              <select
                id="cat-group"
                value={group}
                onChange={(e) => setGroup(e.target.value)}
                className={selectCls}
              >
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </FormField>
          ) : null}
        </Dialog>
      ) : null}
    </>
  );
}
