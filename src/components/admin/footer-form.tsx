'use client';

import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { saveFooter } from '@/lib/footer-actions';
import { footerPlaces, pageAddress, type FooterColumn, type RedirectMap } from '@/lib/footer-links';
import { FOOTER_COLUMNS } from '@/lib/footer-parts';
import type { Fields } from '@/lib/content/schema';
import type { PageChoices } from '@/lib/page-choices';
import { LinkHelp, SectionFields, type Values } from './content-editor';
import { FormShell } from './form-shell';
import { Section, SwitchField, btn } from './kit';
import type { MediaOption } from './media-select';
import { toast } from './toaster';

export type FooterSection = {
  id: string;
  title: string;
  description: string;
  fields: Fields;
  values: Values;
  defaults: Values;
  hideable: boolean;
  visible: boolean;
};

const LOST =
  'The footer could not be saved. Check your internet and try again; your changes are still here.';

/** Everything in the footer with one Save, and a warning when a page is put in twice. */
export function FooterForm({
  settings,
  sections,
  policies,
  redirects,
  choices,
  media,
}: {
  /** The fields of the settings table; null for an editor, who cannot change them. */
  settings: ReactNode;
  sections: FooterSection[];
  /** The row of policy links, which counts as a column. */
  policies: FooterColumn;
  redirects: RedirectMap;
  choices: PageChoices;
  media: MediaOption[];
}) {
  const router = useRouter();
  const start = () =>
    Object.fromEntries(sections.map((s) => [s.id, { values: s.values, visible: s.visible }]));
  const [state, setState] = useState<Record<string, { values: Values; visible: boolean }>>(start);
  const [resets, setResets] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);

  // Buttons that move or delete a link fire no input event of their own.
  const touched = () =>
    root.current?.querySelector('form')?.dispatchEvent(new Event('input', { bubbles: true }));
  const change = (id: string, next: Partial<{ values: Values; visible: boolean }>) => {
    setState((prev) => ({ ...prev, [id]: { ...prev[id]!, ...next } }));
    setMessage(null);
    touched();
  };

  const help = useMemo(() => {
    const columns: FooterColumn[] = [
      ...FOOTER_COLUMNS.flatMap((id) => {
        const s = state[id];
        if (!s) return [];
        return {
          id,
          heading: String(s.values.heading ?? ''),
          visible: s.visible,
          links: (s.values.links as { link: { label: string; href: string } }[]).map((l) => l.link),
        };
      }),
      policies,
    ];
    const places = footerPlaces(columns, redirects);
    const problems: Record<string, string> = {};
    for (const found of places.values()) {
      if (found.length < 2) continue;
      for (const p of found) {
        const other = found.find((o) => o !== p)!;
        if (p.column.id === policies.id) continue;
        problems[`${p.column.id}-links-${p.index}-link`] =
          other.column.id === p.column.id
            ? 'This page is in this column twice.'
            : `Already in ${other.column.heading || 'another column'}.`;
      }
    }
    return {
      choices,
      problems,
      taken: (href: string) =>
        places.get(pageAddress(href, redirects))?.[0]?.column.heading ?? null,
    };
  }, [state, policies, redirects, choices]);

  async function submit(form: HTMLFormElement): Promise<boolean> {
    if (!form.reportValidity()) return false;
    setBusy('Saving…');
    setMessage(null);
    // Only what was changed is sent, so nobody else's work in the rest is undone.
    const changed = sections.filter((s) => {
      const now = state[s.id]!;
      return now.visible !== s.visible || JSON.stringify(now.values) !== JSON.stringify(s.values);
    });
    const res = await saveFooter(
      JSON.stringify({
        settings: Object.fromEntries(
          [...form.elements]
            .filter(
              (el): el is HTMLInputElement | HTMLTextAreaElement =>
                (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) &&
                el.name.startsWith('s:') &&
                el.value !== el.defaultValue,
            )
            .map((el) => [el.name.slice(2), el.value]),
        ),
        sections: Object.fromEntries(
          changed.map((s) => [s.id, { data: state[s.id]!.values, visible: state[s.id]!.visible }]),
        ),
      }),
    ).catch(() => ({ ok: false, error: LOST }) as const);
    setBusy(null);
    if (!res.ok) {
      setMessage(res.error);
      return false;
    }
    toast(res.message);
    router.refresh();
    return true;
  }

  const part = (id: string) => {
    const s = sections.find((x) => x.id === id);
    const now = state[id];
    if (!s || !now) return null;
    return (
      <Section
        key={id}
        title={String(now.values.heading || s.title)}
        description={s.description}
        bodyClassName="flex flex-col gap-5 px-5 pt-[18px] pb-5"
        aside={
          <button
            type="button"
            className={btn.secondary}
            onClick={() => {
              change(id, { values: s.defaults });
              setResets((n) => n + 1);
            }}
          >
            Fill in the original
          </button>
        }
      >
        {s.hideable ? (
          <SwitchField
            label="Show it on the website"
            checked={now.visible}
            onChange={(visible) => change(id, { visible })}
          />
        ) : null}
        <SectionFields
          idPrefix={id}
          fields={s.fields}
          values={now.values}
          media={media}
          mountKey={String(resets)}
          onChange={(key, value) => change(id, { values: { ...now.values, [key]: value } })}
        />
      </Section>
    );
  };

  return (
    <div ref={root}>
      <LinkHelp value={help}>
        <FormShell
          onSubmit={submit}
          onDiscard={() => {
            setState(start());
            setResets((n) => n + 1);
            setMessage(null);
          }}
          busy={busy}
          message={message}
          panels={[
            ...(settings
              ? [{ id: 'details', label: 'Contact and social links', content: settings }]
              : []),
            { id: 'columns', label: 'Columns of links', content: FOOTER_COLUMNS.map(part) },
            { id: 'texts', label: 'Logo and small texts', content: part('footer') },
            { id: 'profiles', label: 'Our other profiles', content: part('profiles') },
          ]}
        />
      </LinkHelp>
    </div>
  );
}
