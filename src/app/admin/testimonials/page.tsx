import Link from 'next/link';
import { createClient } from '@/lib/supabase-server';
import { requireRole } from '@/lib/auth';
import {
  deleteTestimonial,
  moveTestimonial,
  saveTestimonial,
  toggleTestimonial,
} from '@/lib/testimonial-actions';
import type { EditorImage } from '@/lib/blog-editor-actions';
import { mediaUrl } from '@/lib/media';
import {
  CellText,
  ErrorNotice,
  FormField,
  PageHeader,
  SwitchField,
  SwitchSubmit,
  btn,
  inputCls,
  rowAct,
  selectCls,
  stars,
  textareaCls,
} from '@/components/admin/kit';
import { DataTable, type TableRow } from '@/components/admin/data-table';
import { ConfirmButton, ModalForm } from '@/components/admin/dialog';
import { ImageField } from '@/components/admin/blog-editor/image-field';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Testimonials' };

type Media = (Omit<EditorImage, 'url' | 'alt'> & { alt: string | null }) | null;
type Row = {
  id: string;
  person_name: string;
  quote: string;
  rating: number;
  company_name: string | null;
  company_url: string | null;
  company_does: string | null;
  is_published: boolean;
  photo: Media;
  logo: Media;
};

const image = (m: Media | undefined): EditorImage | null =>
  m ? { ...m, alt: m.alt ?? '', url: mediaUrl(m.path) } : null;

function Fields({ t }: { t?: Row }) {
  const k = t?.id ?? 'new';
  return (
    <>
      {t ? <input type="hidden" name="id" value={t.id} /> : null}
      <FormField
        label="Review"
        htmlFor={`tq-${k}`}
        required
        help="The customer’s own words. Publish only what a real customer said."
      >
        <textarea
          id={`tq-${k}`}
          name="quote"
          required
          rows={4}
          maxLength={1000}
          defaultValue={t?.quote}
          className={textareaCls}
        />
      </FormField>
      <FormField label="Name" htmlFor={`tn-${k}`} required>
        <input
          id={`tn-${k}`}
          name="person_name"
          required
          maxLength={120}
          defaultValue={t?.person_name}
          className={inputCls}
        />
      </FormField>
      <FormField label="Stars" htmlFor={`tr-${k}`} required>
        <select id={`tr-${k}`} name="rating" defaultValue={t?.rating ?? 5} className={selectCls}>
          {[5, 4, 3, 2, 1].map((n) => (
            <option key={n} value={n}>
              {n} {n === 1 ? 'star' : 'stars'}
            </option>
          ))}
        </select>
      </FormField>
      <FormField label="Website or business name" htmlFor={`tc-${k}`}>
        <input
          id={`tc-${k}`}
          name="company_name"
          maxLength={120}
          defaultValue={t?.company_name ?? ''}
          className={inputCls}
        />
      </FormField>
      <FormField label="Website address" htmlFor={`tu-${k}`} help="The name links to it.">
        <input
          id={`tu-${k}`}
          name="company_url"
          inputMode="url"
          maxLength={500}
          defaultValue={t?.company_url ?? ''}
          placeholder="https://"
          className={inputCls}
        />
      </FormField>
      <FormField
        label="What it does"
        htmlFor={`td-${k}`}
        help="In a few words, such as “Online shoe store”."
      >
        <input
          id={`td-${k}`}
          name="company_does"
          maxLength={160}
          defaultValue={t?.company_does ?? ''}
          className={inputCls}
        />
      </FormField>
      <FormField label="Person’s photo">
        <ImageField
          name="photo_id"
          initial={image(t?.photo)}
          title="Person’s photo"
          empty="Choose a photo"
          shape={1}
          round
        />
      </FormField>
      <FormField
        label="Business logo"
        help="Used in place of a photo; with a photo it sits beside the website’s name."
      >
        <ImageField
          name="logo_id"
          initial={image(t?.logo)}
          title="Business logo"
          empty="Choose a logo"
        />
      </FormField>
      <SwitchField
        name="is_published"
        label="Show on the home page"
        defaultChecked={t?.is_published ?? true}
      />
    </>
  );
}

function Move({ id, direction, disabled }: { id: string; direction: string; disabled: boolean }) {
  return (
    <form action={moveTestimonial}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="direction" value={direction} />
      <button
        type="submit"
        disabled={disabled}
        aria-label={`Move ${direction}`}
        className={`${rowAct.base} disabled:opacity-40`}
      >
        {direction === 'up' ? '↑' : '↓'}
      </button>
    </form>
  );
}

export default async function AdminTestimonials() {
  await requireRole('editor');
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('testimonials')
    .select(
      'id, person_name, quote, rating, company_name, company_url, company_does, is_published, ' +
        'photo:media!testimonials_photo_id_fkey(id, path, alt, width, height), ' +
        'logo:media!testimonials_logo_id_fkey(id, path, alt, width, height)',
    )
    .order('sort_order')
    .order('created_at', { ascending: false });
  const items = (data ?? []) as unknown as Row[];

  const rows: TableRow[] = items.map((t, i) => ({
    id: t.id,
    search: [t.person_name, t.company_name, t.company_does, t.quote].join(' '),
    cells: [
      <CellText key="n" bold sub={t.company_name ?? undefined}>
        {t.person_name}
      </CellText>,
      <CellText key="q" sub={t.company_does ?? undefined}>
        “{t.quote}”
      </CellText>,
      <span key="s" className="tracking-[1px] text-[#F59E0B]" aria-label={`${t.rating} of 5 stars`}>
        {stars(t.rating)}
      </span>,
      <form key="p" action={toggleTestimonial}>
        <input type="hidden" name="id" value={t.id} />
        <input type="hidden" name="show" value={t.is_published ? 'no' : 'yes'} />
        <SwitchSubmit on={t.is_published} label={`Show ${t.person_name} on the home page`} />
      </form>,
    ],
    actions: (
      <>
        <Move id={t.id} direction="up" disabled={i === 0} />
        <Move id={t.id} direction="down" disabled={i === items.length - 1} />
        <ModalForm
          trigger="Edit"
          triggerClassName={rowAct.base}
          title={`Edit ${t.person_name}`}
          action={saveTestimonial}
          ok="Save"
          width={560}
        >
          <Fields t={t} />
        </ModalForm>
        <form action={deleteTestimonial}>
          <input type="hidden" name="id" value={t.id} />
          <ConfirmButton
            className={rowAct.bad}
            title={`Delete the testimonial of ${t.person_name}?`}
            body="This can’t be undone. To take it off the home page for now, switch it off instead."
            ok="Delete"
            danger
          >
            Delete
          </ConfirmButton>
        </form>
      </>
    ),
  }));

  return (
    <>
      <PageHeader
        title="Testimonials"
        description="What companies you have worked with say, shown on the home page above the FAQs and on the About page. Reviews people leave on the site never appear here."
      >
        <Link
          href="/admin/content/home/testimonials"
          className={`${btn.secondary} hover:no-underline`}
        >
          Edit heading
        </Link>
        <ModalForm
          trigger="Add testimonial"
          triggerClassName={btn.primary}
          title="Add testimonial"
          action={saveTestimonial}
          ok="Add"
          width={560}
        >
          <Fields />
        </ModalForm>
      </PageHeader>
      {error ? (
        <ErrorNotice>
          Could not read the testimonials: {error.message}. Has migration 0034 been applied?
        </ErrorNotice>
      ) : null}
      <DataTable
        columns={[
          { key: 'name', label: 'Name', width: 'minmax(150px,1fr)' },
          { key: 'quote', label: 'Review', width: 'minmax(200px,2fr)' },
          { key: 'stars', label: 'Stars', width: '100px' },
          { key: 'shown', label: 'Shown', width: '80px' },
        ]}
        rows={rows}
        searchPlaceholder="Search testimonials…"
        actionsWidth="250px"
        emptyText="No testimonials yet. The section stays off the home page until you add one."
      />
    </>
  );
}
