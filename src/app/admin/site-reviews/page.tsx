import { createClient } from '@/lib/supabase-server';
import { requireRole, roleAtLeast } from '@/lib/auth';
import { ASK_KEY, STARS_KEY, TRUSTPILOT_KEY } from '@/lib/site-reviews';
import {
  moderateSiteReview,
  setSiteReviewStep,
  setTrustpilotLink,
} from '@/lib/site-review-actions';
import {
  CellText,
  ErrorNotice,
  FormField,
  PageHeader,
  Pill,
  SwitchSubmit,
  ago,
  btn,
  card,
  inputCls,
  label,
  rowAct,
  stars,
  toneOf,
} from '@/components/admin/kit';
import { DataTable, type TableRow } from '@/components/admin/data-table';
import { ConfirmButton } from '@/components/admin/dialog';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Website reviews' };

const FILTERS = ['pending', 'approved', 'rejected', 'all'] as const;
type F = (typeof FILTERS)[number];

type Row = {
  id: string;
  rating: number;
  body: string | null;
  author_name: string | null;
  status: string;
  created_at: string;
  listings: { name: string } | null;
};

export default async function AdminSiteReviews({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const user = await requireRole('moderator');
  const sp = await searchParams;
  const status: F = FILTERS.includes(sp.status as F) ? (sp.status as F) : 'pending';
  const back = `/admin/site-reviews?status=${status}`;

  const supabase = await createClient();
  let q = supabase
    .from('site_reviews')
    .select('id, rating, body, author_name, status, created_at, listings(name)')
    .order('created_at', { ascending: false })
    .limit(300);
  if (status !== 'all') q = q.eq('status', status);
  const countOf = async (f: F) => {
    let c = supabase.from('site_reviews').select('*', { count: 'exact', head: true });
    if (f !== 'all') c = c.eq('status', f);
    return (await c).count ?? 0;
  };
  const [{ data, error }, counts, { data: settings }, { data: rating }] = await Promise.all([
    q,
    Promise.all(FILTERS.map(countOf)),
    supabase.from('settings').select('key, value').in('key', [ASK_KEY, STARS_KEY, TRUSTPILOT_KEY]),
    supabase.rpc('site_rating'),
  ]);
  const reviews = (data ?? []) as unknown as Row[];
  const setting = (key: string) => settings?.find((s) => s.key === key)?.value;
  const asks = setting(ASK_KEY) === true;
  const needsStars = setting(STARS_KEY) === true;
  const trustpilot = String(setting(TRUSTPILOT_KEY) ?? '');
  const isAdmin = roleAtLeast(user.role, 'admin');
  const now = (rating as { average: number | null; total: number }[] | null)?.[0];

  const switches = [
    {
      name: 'ask',
      on: asks,
      title: 'Ask for a review in the Add Listing form',
      text: `${asks ? 'On: people are asked once, with their first listing.' : 'Off: the form does not show this step.'} ${
        now && Number(now.total) > 0
          ? `Home page badge: ${Number(now.average).toFixed(1)} from ${now.total} approved.`
          : 'None approved yet, so the home page badge invites the first review.'
      }`,
    },
    {
      name: 'stars',
      on: needsStars,
      title: 'Stars are required',
      text: needsStars
        ? 'On: a first listing cannot be submitted without stars. Words are always optional.'
        : 'Off: people can submit without a review.',
    },
  ];

  const decide = (
    r: Row,
    decision: 'approve' | 'reject' | 'delete',
    text: string,
    confirm?: { title: string; body: string },
  ) => (
    <form action={moderateSiteReview}>
      <input type="hidden" name="id" value={r.id} />
      <input type="hidden" name="decision" value={decision} />
      <input type="hidden" name="back" value={back} />
      {confirm ? (
        <ConfirmButton className={rowAct.bad} {...confirm} ok={text} danger>
          {text}
        </ConfirmButton>
      ) : (
        <button type="submit" className={rowAct.ok}>
          {text}
        </button>
      )}
    </form>
  );

  const rows: TableRow[] = reviews.map((r) => {
    const author = r.author_name ?? 'Visitor';
    const listing = r.listings?.name ?? 'Deleted listing';
    return {
      id: r.id,
      search: [r.body, author, listing].join(' '),
      sort: { rating: r.rating, author, listing, status: r.status, date: r.created_at },
      cells: [
        <span
          key="r"
          className="tracking-[1px] text-[#F59E0B]"
          aria-label={`${r.rating} of 5 stars`}
        >
          {stars(r.rating)}
        </span>,
        <CellText key="t">{r.body ? `“${r.body}”` : '(stars only)'}</CellText>,
        <CellText key="a" bold sub={listing}>
          {author}
        </CellText>,
        <Pill key="s" tone={toneOf(r.status)}>
          {label(r.status)}
        </Pill>,
        <CellText key="d">{ago(r.created_at)}</CellText>,
      ],
      actions: (
        <>
          {r.status !== 'approved' ? decide(r, 'approve', 'Approve') : null}
          {r.status !== 'rejected'
            ? decide(r, 'reject', 'Reject', {
                title: 'Reject this review?',
                body: 'It won’t count in the home page badge.',
              })
            : null}
          {decide(r, 'delete', 'Delete', {
            title: 'Delete this review permanently?',
            body: 'This can’t be undone, and this person will be asked again with their next listing.',
          })}
        </>
      ),
    };
  });

  return (
    <>
      <PageHeader
        title="Website reviews"
        description="What people think of this website, given when they add a listing. Approved ones make the score in the home page badge. They are separate from Testimonials."
      />
      {error ? (
        <ErrorNotice>
          Could not load the reviews: {error.message}. Has migration 0034 been applied?
        </ErrorNotice>
      ) : null}
      <div className={`${card} divide-y divide-[#E2E8F0]`}>
        {switches.map((w) => (
          <div key={w.name} className="flex flex-wrap items-center gap-4 px-5 py-4">
            <div className="min-w-0 flex-1">
              <div className="text-sm font-semibold text-[#062347]">{w.title}</div>
              <div className="text-[13px] text-[#64748B]">{w.text}</div>
            </div>
            {isAdmin ? (
              <form action={setSiteReviewStep}>
                <input type="hidden" name="switch" value={w.name} />
                <input type="hidden" name="on" value={w.on ? 'no' : 'yes'} />
                <SwitchSubmit on={w.on} label={w.title} />
              </form>
            ) : null}
          </div>
        ))}
        {isAdmin ? (
          <form
            action={setTrustpilotLink}
            className="grid items-end gap-4 px-5 py-4 sm:grid-cols-[1fr_auto]"
          >
            <FormField
              label="Trustpilot page"
              htmlFor="url"
              help="Linked from the home page badge and the email sent when a listing is approved. Leave it blank for no link."
            >
              <input
                id="url"
                name="url"
                defaultValue={trustpilot}
                maxLength={300}
                autoCapitalize="none"
                spellCheck={false}
                placeholder="https://www.trustpilot.com/review/example.com"
                className={inputCls}
              />
            </FormField>
            <button type="submit" className={`${btn.primary} sm:mb-[26px]`}>
              Save link
            </button>
          </form>
        ) : null}
      </div>
      <DataTable
        columns={[
          { key: 'rating', label: 'Stars', width: '100px' },
          { key: 'text', label: 'Review', width: 'minmax(220px,2.2fr)' },
          { key: 'author', label: 'From' },
          { key: 'status', label: 'Status', width: '110px' },
          { key: 'date', label: 'Date', width: '100px' },
        ]}
        rows={rows}
        filters={FILTERS.map((f, i) => ({
          value: f,
          label: label(f),
          count: counts[i],
          href: `/admin/site-reviews?status=${f}`,
        }))}
        activeFilter={status}
        searchPlaceholder="Search author, listing, text…"
        actionsWidth="230px"
        emptyText="No reviews here."
      />
    </>
  );
}
