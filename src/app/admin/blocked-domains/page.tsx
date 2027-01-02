import { createClient } from '@/lib/supabase-server';
import { requireRole } from '@/lib/auth';
import { addBlockedDomain, removeBlockedDomain } from '@/lib/blocked-domain-actions';
import {
  CellText,
  ErrorNotice,
  FormField,
  PageHeader,
  ago,
  btn,
  card,
  inputCls,
  rowAct,
} from '@/components/admin/kit';
import { DataTable, type TableRow } from '@/components/admin/data-table';
import { ConfirmButton } from '@/components/admin/dialog';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Blocked domains' };

type Row = { domain: string; note: string | null; created_at: string };

export default async function AdminBlockedDomains() {
  await requireRole('moderator');
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('blocked_email_domains')
    .select('domain, note, created_at')
    .order('created_at', { ascending: false });
  const blocked = (data ?? []) as Row[];
  const uses = await Promise.all(
    blocked.map(async ({ domain }) => {
      const { count } = await supabase
        .from('listings')
        .select('id', { count: 'exact', head: true })
        .or(`email.ilike.*@${domain},email.ilike.*@*.${domain}`);
      return count ?? 0;
    }),
  );

  const rows: TableRow[] = blocked.map((b, i) => ({
    id: b.domain,
    search: `${b.domain} ${b.note ?? ''}`,
    sort: { domain: b.domain, uses: uses[i], date: b.created_at },
    cells: [
      <CellText key="d" bold>
        {b.domain}
      </CellText>,
      <CellText key="n">{b.note ?? '—'}</CellText>,
      <CellText key="u">{uses[i]}</CellText>,
      <CellText key="t">{ago(b.created_at)}</CellText>,
    ],
    actions: (
      <form action={removeBlockedDomain}>
        <input type="hidden" name="domain" value={b.domain} />
        <ConfirmButton
          className={rowAct.bad}
          title={`Allow ${b.domain} again?`}
          body="New accounts can be opened, and listings submitted, with an email address at this domain again."
          ok="Remove"
          danger
        >
          Remove
        </ConfirmButton>
      </form>
    ),
  }));

  return (
    <>
      <PageHeader
        title="Blocked domains"
        description="No account can be opened and no listing submitted with an email address at these domains or their subdomains. Accounts and listings that already exist stay as they are."
      />
      {error ? (
        <ErrorNotice>
          Could not load the list: {error.message}. Has migration 0035 been applied?
        </ErrorNotice>
      ) : null}
      <form
        action={addBlockedDomain}
        className={`${card} grid items-end gap-4 px-5 py-4 sm:grid-cols-[1fr_1fr_auto]`}
      >
        <FormField label="Domain" htmlFor="domain" required>
          <input
            id="domain"
            name="domain"
            required
            maxLength={320}
            autoCapitalize="none"
            spellCheck={false}
            placeholder="example.com"
            className={inputCls}
          />
        </FormField>
        <FormField label="Note" htmlFor="note">
          <input
            id="note"
            name="note"
            maxLength={200}
            placeholder="Why it is blocked (optional)"
            className={inputCls}
          />
        </FormField>
        <button type="submit" className={btn.primary}>
          Block domain
        </button>
      </form>
      <DataTable
        columns={[
          { key: 'domain', label: 'Domain', width: 'minmax(180px,1.4fr)' },
          { key: 'note', label: 'Note', width: 'minmax(160px,1.6fr)' },
          { key: 'uses', label: 'Listings', width: '100px' },
          { key: 'date', label: 'Blocked', width: '110px' },
        ]}
        rows={rows}
        searchPlaceholder="Search domain or note…"
        actionsWidth="110px"
        emptyText="No domain is blocked."
      />
    </>
  );
}
