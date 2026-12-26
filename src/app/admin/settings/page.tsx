import { createClient } from '@/lib/supabase-server';
import { requireRole } from '@/lib/auth';
import { saveSettingsForm } from '@/lib/admin-actions';
import { ASK_KEY } from '@/lib/site-reviews';
import { PageHeader, Section } from '@/components/admin/kit';
import { SettingField, type SettingRow } from '@/components/admin/setting-field';
import { FormShell, type Panel } from '@/components/admin/form-shell';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Settings' };

// Also the order the tabs are shown in; any other group follows these.
const GROUP_LABELS: Record<string, string> = {
  brand: 'Brand',
  header: 'Header',
  footer: 'Footer',
  contact: 'Contact',
  social: 'Social links',
  seo: 'SEO defaults',
  general: 'General',
};

type Row = SettingRow & { group: string | null };

/**
 * A key's own prefix names its group when that is a known one, so
 * footer.copyright (seeded into "general" by 0013) sits with the footer.
 */
function groupOf(row: Row): string {
  const prefix = row.key.split('.')[0]!;
  return prefix in GROUP_LABELS ? prefix : (row.group ?? 'general');
}

function groupRank(group: string): number {
  const i = Object.keys(GROUP_LABELS).indexOf(group);
  return i === -1 ? Number.MAX_SAFE_INTEGER : i;
}

const saveSettings = saveSettingsForm.bind(null, '/admin/settings');

export default async function AdminSettings() {
  await requireRole('admin');
  const supabase = await createClient();

  const [{ data: settings }, { data: media }] = await Promise.all([
    supabase.from('settings').select('key, value, group:group').order('key'),
    supabase
      .from('media')
      .select('id, path, alt')
      .eq('folder', 'library')
      .order('created_at', { ascending: false })
      .limit(200),
  ]);
  const mediaOptions = ((media ?? []) as { id: string; path: string; alt: string | null }[]).map(
    (m) => {
      const file = m.path.split('/').pop() ?? m.path;
      return { id: m.id, label: m.alt?.trim() ? `${m.alt} (${file})` : file };
    },
  );

  const groups = new Map<string, Row[]>();
  for (const row of (settings ?? []) as Row[]) {
    // Its switch is on Admin → Website reviews.
    if (row.key === ASK_KEY) continue;
    const g = groupOf(row);
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(row);
  }
  const ordered = [...groups.entries()].sort(
    ([a], [b]) => groupRank(a) - groupRank(b) || a.localeCompare(b),
  );

  const panels: Panel[] = ordered.map(([group, rows]) => ({
    id: group,
    label: GROUP_LABELS[group] ?? group,
    content: (
      <Section title={GROUP_LABELS[group] ?? group}>
        {rows.map((row) => (
          <SettingField key={row.key} row={row} media={mediaOptions} />
        ))}
      </Section>
    ),
  }));

  return (
    <>
      <PageHeader
        title="Settings"
        description="Brand, header, footer, contact and SEO defaults. These values are what the public site renders, so a change here shows everywhere, including page titles and share cards."
      />
      {panels.length ? (
        <FormShell action={saveSettings} panels={panels} />
      ) : (
        <p className="m-0 text-sm text-[#64748B]">
          No settings rows yet. Run the migrations to create them.
        </p>
      )}
    </>
  );
}
