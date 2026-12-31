import { createClient } from '@/lib/supabase-server';
import { requireRole, roleAtLeast } from '@/lib/auth';
import { mediaUrl } from '@/lib/media';
import { sectionFor } from '@/lib/content/registry';
import { defaultSection, readStoredSection } from '@/lib/content/schema';
import { POLICY_ROW, getRedirectMap } from '@/lib/footer-check';
import { FOOTER_SECTIONS, FOOTER_SETTINGS, FOOTER_SETTING_GROUPS } from '@/lib/footer-parts';
import { getPageChoices } from '@/lib/page-choices';
import { FooterForm } from '@/components/admin/footer-form';
import { ErrorNotice, PageHeader, Section, btn } from '@/components/admin/kit';
import { SettingField, type SettingRow } from '@/components/admin/setting-field';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Footer' };

export default async function AdminFooter() {
  const user = await requireRole('editor');
  // Contact details and social links are settings, which only an admin changes.
  const isAdmin = roleAtLeast(user.role, 'admin');
  const supabase = await createClient();
  const [stored, settings, media, redirects, choices] = await Promise.all([
    supabase
      .from('site_content')
      .select('key, data, is_enabled')
      .in(
        'key',
        FOOTER_SECTIONS.map((id) => `site.${id}`),
      ),
    supabase.from('settings').select('key, value').in('key', FOOTER_SETTINGS),
    supabase
      .from('media')
      .select('id, path, alt')
      .order('created_at', { ascending: false })
      .limit(500),
    getRedirectMap(supabase),
    getPageChoices(supabase),
  ]);
  const error = stored.error ?? settings.error;

  const values = new Map(((settings.data ?? []) as SettingRow[]).map((r) => [r.key, r]));
  const rows = new Map((stored.data ?? []).map((r) => [r.key, r]));
  const sections = FOOTER_SECTIONS.map((id) => {
    const spec = sectionFor('site', id)!;
    const row = rows.get(`site.${id}`);
    return {
      id,
      title: spec.label,
      description: spec.description ?? '',
      fields: spec.fields,
      values: readStoredSection(spec, row?.data),
      defaults: defaultSection(spec),
      hideable: spec.hideable !== false,
      visible: row?.is_enabled ?? true,
    };
  });

  return (
    <>
      <PageHeader
        title="Footer"
        description="Everything in the navy block at the bottom of every page. A line left blank is not shown, and a page can stand in one column only."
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
      {error ? (
        <ErrorNotice>Could not load the footer: {error.message}</ErrorNotice>
      ) : (
        <FooterForm
          sections={sections}
          policies={POLICY_ROW}
          redirects={redirects}
          choices={choices}
          media={(media.data ?? []).map((m) => ({ id: m.id, url: mediaUrl(m.path), alt: m.alt }))}
          settings={
            isAdmin
              ? FOOTER_SETTING_GROUPS.map((g) => (
                  <Section key={g.title} title={g.title} description={g.help}>
                    {g.keys.map((key) => {
                      const row = values.get(key);
                      return row ? <SettingField key={key} row={row} /> : null;
                    })}
                  </Section>
                ))
              : null
          }
        />
      )}
    </>
  );
}
