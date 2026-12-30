'use client';

import { useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { saveListingAsStaff } from '@/lib/listing-actions';
import { STAFF_MAX_GALLERY } from '@/lib/listing-image-limits';
import type { ListingFormOptions, ListingToEdit } from '@/lib/listing-options';
import { usePhotos } from '@/components/listing-form/photos';
import { ListingSections } from '@/components/listing-form/sections';
import { ErrorsContext, Field } from '@/components/listing-form/ui';
import { useListingSave } from '@/components/listing-form/use-save';
import { socialLinks } from '@/components/listing/place';
import { FormShell } from './form-shell';
import { FormField, Section, SwitchField, inputCls, selectCls, textareaCls } from './kit';
import { OgPicker, type OgOption } from './og-picker';

function Input({
  id,
  name,
  defaultValue,
  ...rest
}: {
  id: string;
  name: string;
  defaultValue?: string | number | null;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'defaultValue'>) {
  return (
    <input id={id} name={name} defaultValue={defaultValue ?? ''} className={inputCls} {...rest} />
  );
}

/**
 * The staff listing form: the same six sections business owners fill in, then
 * Status & SEO, saved together by saveListingAsStaff.
 */
export function ListingEditor(props: {
  id: string;
  value?: ListingToEdit;
  options: ListingFormOptions;
  areas?: { id: string; name: string }[];
  ownerName?: string | null;
  ogOptions: OgOption[];
}) {
  // Discard starts the whole editor again from what is saved, pictures included.
  const [generation, setGeneration] = useState(0);
  return <Editor key={generation} {...props} onDiscard={() => setGeneration((n) => n + 1)} />;
}

/** What a paid plan adds. Switching Featured moves the social links with it. */
function PaidPlan({ listing: l }: { listing?: ListingToEdit['listing'] }) {
  const [featured, setFeatured] = useState(l?.is_featured ?? false);
  const [social, setSocial] = useState(l?.show_social ?? false);
  const links = socialLinks(l?.social_links);
  return (
    <Section title="Paid plan">
      <SwitchField
        name="is_featured"
        label="Featured"
        checked={featured}
        onChange={(on) => {
          setFeatured(on);
          setSocial(on);
        }}
        help="Puts the listing first in its category, city and search results, with a gold badge."
      />
      <FormField
        label="Verified badge"
        htmlFor="l-ver"
        required
        help="Verified shows the teal badge on the listing."
      >
        <select
          id="l-ver"
          name="verification"
          required
          defaultValue={l?.verification ?? 'unverified'}
          className={selectCls}
        >
          {['unverified', 'pending', 'verified', 'rejected'].map((s) => (
            <option key={s} value={s}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </option>
          ))}
        </select>
      </FormField>
      <SwitchField
        name="show_social"
        label="Show social links on the page"
        checked={social}
        onChange={setSocial}
        help="Off: the links stay here for you and are not in the public page at all."
      />
      <div className="text-[13px] text-[#475569] sm:col-span-2">
        {links.length ? (
          <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
            {links.map((s, i) => (
              <li key={i}>
                <a
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="font-semibold text-[#1884E7] hover:underline"
                >
                  {s.label} ↗
                </a>
              </li>
            ))}
          </ul>
        ) : (
          'No social links have been given for this business.'
        )}
      </div>
    </Section>
  );
}

function Editor({
  id,
  value,
  options,
  areas = [],
  ownerName,
  ogOptions,
  onDiscard,
}: React.ComponentProps<typeof ListingEditor> & { onDiscard: () => void }) {
  const router = useRouter();
  const root = useRef<HTMLDivElement>(null);
  const l = value?.listing;
  const photos = usePhotos({
    initial: value?.images ?? [],
    staff: true,
    maxGallery: STAFF_MAX_GALLERY,
  });
  const editPath = `/admin/listings/${id}`;
  const { save, busy, errors, message, clearError, listingId } = useListingSave({
    id,
    exists: !!value,
    action: saveListingAsStaff,
    photos,
    categories: options.categories,
    root,
    editPath,
  });

  async function submit(form: HTMLFormElement): Promise<boolean> {
    // Matches the server: a refused, hidden or draft listing can be saved incomplete.
    const status = new FormData(form).get('status');
    const done = await save(form, {
      intent: 'submit',
      complete: status === 'approved' || status === 'pending',
      terms: false,
    });
    if (!done) return false;
    router.push(`${editPath}?ok=${encodeURIComponent(done.message)}`);
    router.refresh();
    return true;
  }

  const area = (
    <FormField
      label="Area"
      htmlFor="l-area"
      isNew
      help="Preview: the area is shown but not saved from here yet."
    >
      {/* No name: saveListingAsStaff does not write area_id yet. */}
      <select id="l-area" defaultValue={l?.area_id ?? ''} className={selectCls}>
        <option value="">{areas.length ? 'None' : 'No areas in this city yet'}</option>
        {areas.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
    </FormField>
  );

  const statusAndSeo = (
    <>
      <Section title="Status">
        <FormField label="Status" htmlFor="l-status" required>
          <select
            id="l-status"
            name="status"
            required
            defaultValue={l?.status ?? 'approved'}
            className={selectCls}
          >
            {['approved', 'pending', 'draft', 'rejected', 'suspended'].map((s) => (
              <option key={s} value={s}>
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>
        </FormField>
        <Field
          name="rejection_note"
          id="l-reject"
          label="Reason for rejecting"
          full
          hint="Required when the status is Rejected. It is emailed to the owner and shown on their dashboard, and cleared when the listing is approved."
        >
          <textarea
            id="l-reject"
            name="rejection_note"
            rows={2}
            maxLength={1000}
            defaultValue={l?.rejection_note ?? ''}
            placeholder="e.g. Duplicate of an existing listing"
            className={textareaCls}
          />
        </Field>
        {l ? (
          <FormField
            label="Owner account"
            full
            help="Owners manage their listing from /dashboard. Approve a claim to change it."
          >
            <div className="flex h-[38px] items-center rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 text-sm text-[#475569]">
              {ownerName ?? 'No owner'}
            </div>
          </FormField>
        ) : null}
      </Section>
      <PaidPlan listing={l} />
      <Section title="URL & SEO">
        <FormField label="Slug" htmlFor="l-slug" full help="Blank = from the name.">
          <div className="flex items-center overflow-hidden rounded-lg border border-[#E2E8F0] bg-white focus-within:border-[#1884E7]">
            <span className="pl-3 text-sm text-[#94A3B8]">/listing/</span>
            <input
              id="l-slug"
              name="slug"
              defaultValue={l?.slug ?? ''}
              className="h-[38px] min-w-0 flex-1 border-0 bg-transparent px-1 text-sm outline-none"
            />
          </div>
        </FormField>
        <FormField label="SEO title" htmlFor="l-seot" full help="Aim for 60 characters or fewer.">
          <Input id="l-seot" name="seo_title" defaultValue={l?.seo_title} />
        </FormField>
        <FormField
          label="Meta description"
          htmlFor="l-seod"
          full
          help="Aim for 160 characters or fewer."
        >
          <textarea
            id="l-seod"
            name="seo_description"
            rows={3}
            defaultValue={l?.seo_description ?? ''}
            className={textareaCls}
          />
        </FormField>
        <FormField label="Social share image (OG)" full isNew>
          <OgPicker options={ogOptions} />
        </FormField>
      </Section>
    </>
  );

  return (
    <ErrorsContext value={errors}>
      <div ref={root} onInput={(e) => clearError(e.target)}>
        <FormShell
          onSubmit={submit}
          onDiscard={onDiscard}
          busy={busy}
          message={message}
          panels={[
            {
              id: 'listing',
              label: 'Listing',
              content: (
                <>
                  <ListingSections
                    value={value}
                    options={options}
                    photos={photos}
                    listingId={listingId}
                    staff
                    locationExtra={area}
                  />
                  {statusAndSeo}
                </>
              ),
            },
          ]}
          saveLabel={l ? 'Save changes' : 'Add listing'}
          alwaysShowBar={!l}
        />
      </div>
    </ErrorsContext>
  );
}
