import Link from 'next/link';
import { requireRole } from '@/lib/auth';
import { getListingFormOptions } from '@/lib/listing-options';
import { getOgOptions } from '@/lib/admin-media-options';
import { BackLink, PreviewNotice } from '@/components/admin/kit';
import { ListingEditor } from '@/components/admin/listing-editor';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Add listing' };

export default async function NewListing() {
  await requireRole('moderator');
  const [options, ogOptions] = await Promise.all([getListingFormOptions(), getOgOptions()]);

  return (
    <>
      <div className="flex flex-col gap-2.5">
        <BackLink href="/admin/listings">All listings</BackLink>
        <h1 className="font-display m-0 text-2xl font-bold text-[#062347]">Add listing</h1>
        <div className="text-[13px] text-[#64748B]">
          Fields marked * are required for an approved or pending listing. A draft needs only the
          name.
        </div>
      </div>
      {options.cities.length === 0 ? (
        <PreviewNotice>
          Add at least one city under <Link href="/admin/locations">Locations</Link> first — every
          listing belongs to a city.
        </PreviewNotice>
      ) : (
        <ListingEditor id={crypto.randomUUID()} options={options} ogOptions={ogOptions} />
      )}
    </>
  );
}
