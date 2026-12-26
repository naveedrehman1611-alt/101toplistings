import Link from 'next/link';
import { createClient } from '@/lib/supabase-server';
import { requireRole } from '@/lib/auth';
import { mediaUrl } from '@/lib/media';
import { sectionFor } from '@/lib/content/registry';
import { FAQ_PLACES } from '@/lib/content/faqs';
import { defaultSection, readStoredSection } from '@/lib/content/schema';
import { saveContent } from '@/lib/content-actions';
import { ContentEditor } from '@/components/admin/content-editor';
import type { MediaOption } from '@/components/admin/media-select';
import { ErrorNotice, PageHeader, btn, card } from '@/components/admin/kit';
import { SideList } from '@/components/admin/side-list';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'FAQs' };

export default async function AdminFaqs({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await requireRole('editor');
  const wanted = (await searchParams).page;
  const place = FAQ_PLACES.find((p) => p.key === wanted) ?? FAQ_PLACES[0]!;

  const supabase = await createClient();
  const [{ data: stored, error }, { data: media }] = await Promise.all([
    supabase
      .from('site_content')
      .select('key, data, is_enabled, updated_at')
      .in(
        'key',
        FAQ_PLACES.map((p) => p.key),
      ),
    supabase
      .from('media')
      .select('id, path, alt')
      .order('created_at', { ascending: false })
      .limit(500),
  ]);
  const byKey = new Map(
    (
      (stored ?? []) as { key: string; data: unknown; is_enabled: boolean; updated_at: string }[]
    ).map((r) => [r.key, r]),
  );
  const options: MediaOption[] = (
    (media ?? []) as { id: string; path: string; alt: string | null }[]
  ).map((m) => ({ id: m.id, url: mediaUrl(m.path), alt: m.alt }));

  const groups = new Map<string, { href: string; label: string; note: string; on: boolean }[]>();
  for (const p of FAQ_PLACES) {
    const row = byKey.get(p.key);
    const values = readStoredSection(sectionFor(p.page, p.section)!, row?.data);
    const n = (values[p.field] as unknown[]).length;
    if (!groups.has(p.group)) groups.set(p.group, []);
    groups.get(p.group)!.push({
      href: `/admin/faqs?page=${p.key}`,
      label: p.label,
      note: row && !row.is_enabled ? 'Hidden' : String(n),
      on: p.key === place.key,
    });
  }

  const spec = sectionFor(place.page, place.section)!;
  const row = byKey.get(place.key);
  const fields = place.partial ? { [place.field]: spec.fields[place.field]! } : spec.fields;
  const part = { ...spec, fields };

  return (
    <>
      <PageHeader
        title="FAQs"
        description="The questions and answers of every page, in one place. A question without an answer is not shown. FAQs inside a blog post are part of the article: edit them in Blog."
      />
      {error ? (
        <ErrorNotice>Could not load the saved questions: {error.message}</ErrorNotice>
      ) : null}
      <div className="grid items-start gap-5 lg:grid-cols-[250px_minmax(0,1fr)]">
        <SideList label="Pages with questions" groups={[...groups.entries()]} />
        {/* No editor over a failed read: saving would replace what is stored. */}
        {error ? null : (
          <div className={`${card} px-5 pt-5 pb-5`}>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display m-0 text-lg font-bold text-[#062347]">{place.label}</h2>
              <Link
                href={place.path}
                target="_blank"
                className={`${btn.secondary} ml-auto hover:no-underline`}
              >
                View page ↗
              </Link>
            </div>
            <ContentEditor
              // A fresh editor per page and after each save.
              key={`${place.key}-${row?.updated_at ?? 'default'}`}
              fields={fields}
              initial={readStoredSection(part, row?.data)}
              defaults={defaultSection(part)}
              hideable={!place.partial && spec.hideable !== false}
              visible={row?.is_enabled ?? true}
              media={options}
              action={saveContent.bind(null, place.page, place.section)}
              back={`/admin/faqs?page=${place.key}`}
              only={place.partial}
            />
          </div>
        )}
      </div>
    </>
  );
}
