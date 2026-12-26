import { createClient } from '@/lib/supabase-server';
import { requireRole, roleAtLeast } from '@/lib/auth';
import { mediaUrl } from '@/lib/media';
import { sectionFor } from '@/lib/content/registry';
import { defaultSection, readStoredSection } from '@/lib/content/schema';
import { saveContent } from '@/lib/content-actions';
import { saveSettingsForm } from '@/lib/admin-actions';
import { ContentEditor } from '@/components/admin/content-editor';
import type { MediaOption } from '@/components/admin/media-select';
import { ErrorNotice, PageHeader, Section, btn, card } from '@/components/admin/kit';
import { FormShell } from '@/components/admin/form-shell';
import { SettingField } from '@/components/admin/setting-field';
import { SideList } from '@/components/admin/side-list';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Footer' };

/** The settings the footer shows, in its own order. */
const DETAILS = {
  'About and copyright': ['footer.about', 'footer.trust_line', 'footer.copyright'],
  Contact: ['contact.phone', 'contact.whatsapp', 'contact.email', 'contact.address'],
  'Social links': [
    'social.facebook',
    'social.instagram',
    'social.x',
    'social.linkedin',
    'social.youtube',
  ],
};

const PARTS = [
  { id: 'footer', label: 'Logo and small text' },
  { id: 'footer_quick_links', label: 'Column 1' },
  { id: 'footer_core_services', label: 'Column 2' },
  { id: 'footer_ai_services', label: 'Column 3' },
  { id: 'footer_extra', label: 'Column 4 (extra)' },
];

export default async function AdminFooter({
  searchParams,
}: {
  searchParams: Promise<{ part?: string }>;
}) {
  const user = await requireRole('editor');
  // Contact details and social links are settings, which only an admin changes.
  const details = roleAtLeast(user.role, 'admin');
  const wanted = (await searchParams).part;
  const part = PARTS.find((p) => p.id === wanted) ?? (details ? null : PARTS[0]!);

  const supabase = await createClient();
  const items = [
    ...(details ? [{ href: '/admin/footer', label: 'Text and contact', on: part === null }] : []),
    ...PARTS.map((p) => ({
      href: `/admin/footer?part=${p.id}`,
      label: p.label,
      on: part?.id === p.id,
    })),
  ];

  return (
    <>
      <PageHeader
        title="Footer"
        description="Everything in the navy block at the bottom of every page. A line left blank is not shown."
      >
        <a
          href="/#footer"
          target="_blank"
          rel="noopener noreferrer"
          className={`${btn.secondary} hover:no-underline`}
        >
          View site ↗
        </a>
      </PageHeader>
      <div className="grid items-start gap-5 lg:grid-cols-[210px_minmax(0,1fr)]">
        <SideList label="Parts of the footer" groups={[['Footer', items]]} />
        {part ? <Columns part={part} db={supabase} /> : <Details db={supabase} />}
      </div>
    </>
  );
}

type Db = Awaited<ReturnType<typeof createClient>>;

async function Details({ db }: { db: Db }) {
  const { data, error } = await db
    .from('settings')
    .select('key, value')
    .in('key', Object.values(DETAILS).flat());
  if (error) return <ErrorNotice>Could not load the settings: {error.message}</ErrorNotice>;
  const values = new Map(
    ((data ?? []) as { key: string; value: unknown }[]).map((r) => [r.key, r]),
  );
  return (
    <FormShell
      action={saveSettingsForm.bind(null, '/admin/footer')}
      panels={[
        {
          id: 'details',
          label: 'Text and contact',
          content: Object.entries(DETAILS).map(([title, keys]) => (
            <Section key={title} title={title}>
              {keys.map((key) => {
                const row = values.get(key);
                return row ? <SettingField key={key} row={row} /> : null;
              })}
            </Section>
          )),
        },
      ]}
    />
  );
}

async function Columns({ part, db }: { part: (typeof PARTS)[number]; db: Db }) {
  const spec = sectionFor('site', part.id)!;
  const [{ data: row, error }, { data: media }] = await Promise.all([
    db
      .from('site_content')
      .select('data, is_enabled, updated_at')
      .eq('key', `site.${part.id}`)
      .maybeSingle(),
    db.from('media').select('id, path, alt').order('created_at', { ascending: false }).limit(500),
  ]);
  if (error) return <ErrorNotice>Could not load this part: {error.message}</ErrorNotice>;
  const options: MediaOption[] = (
    (media ?? []) as { id: string; path: string; alt: string | null }[]
  ).map((m) => ({ id: m.id, url: mediaUrl(m.path), alt: m.alt }));
  return (
    <div className={`${card} px-5 pt-5 pb-5`}>
      <h2 className="font-display m-0 text-lg font-bold text-[#062347]">{part.label}</h2>
      {spec.description ? (
        <p className="mt-1 mb-0 text-[13px] text-[#64748B]">{spec.description}</p>
      ) : null}
      <ContentEditor
        key={`${part.id}-${row?.updated_at ?? 'default'}`}
        fields={spec.fields}
        initial={readStoredSection(spec, row?.data)}
        defaults={defaultSection(spec)}
        hideable={spec.hideable !== false}
        visible={row?.is_enabled ?? true}
        media={options}
        action={saveContent.bind(null, 'site', part.id)}
        back={`/admin/footer?part=${part.id}`}
      />
    </div>
  );
}
