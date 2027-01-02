'use client';

import type { ReactNode } from 'react';
import { SOCIALS } from '@/lib/listing-rules';
import type { ListingFormOptions, ListingToEdit } from '@/lib/listing-options';
import { PhotoFields, type Photos } from './photos';
import {
  AmenitiesField,
  CategoryPicker,
  CoordinatesFields,
  DescriptionField,
  HoursField,
  LocationPicker,
  ServicesInput,
} from './pickers';
import { FormCard, TextField } from './ui';

const PLACEHOLDER: Record<(typeof SOCIALS)[number]['key'], string> = {
  facebook: 'facebook.com/yourpage',
  instagram: 'instagram.com/yourname',
  linkedin: 'linkedin.com/company/yourname',
  x: 'x.com/yourname',
  youtube: 'youtube.com/@yourname',
  tiktok: 'tiktok.com/@yourname',
};

/** The six sections business owners and staff both fill in. */
export function ListingSections({
  value,
  options,
  photos,
  listingId,
  staff,
  locationExtra,
}: {
  value?: ListingToEdit;
  options: ListingFormOptions;
  photos: Photos;
  listingId: string | null;
  staff: boolean;
  /** Staff-only field at the end of the location section. */
  locationExtra?: ReactNode;
}) {
  const l = value?.listing;
  const links = (Array.isArray(l?.social_links) ? l.social_links : []) as {
    label?: string;
    url?: string;
  }[];
  return (
    <>
      <FormCard number={1} title="Business details">
        <TextField
          name="name"
          label="Business name"
          required
          maxLength={200}
          defaultValue={l?.name}
        />
        <TextField
          name="tagline"
          label="Tagline"
          maxLength={200}
          defaultValue={l?.tagline}
          placeholder="Family-run since 1986"
        />
        <CategoryPicker categories={options.categories} categoryId={l?.category_id} />
        <DescriptionField defaultValue={l?.description} />
      </FormCard>

      <FormCard number={2} title="Location">
        <LocationPicker options={options} listing={l} staff={staff} />
        <TextField
          name="address"
          label="Street address"
          required
          full
          maxLength={300}
          defaultValue={l?.address}
          placeholder="Shop number, building, street"
          autoComplete="street-address"
        />
        <TextField
          name="postal_code"
          label="Postal code"
          maxLength={20}
          defaultValue={l?.postal_code}
          autoComplete="postal-code"
        />
        <TextField
          name="google_maps_url"
          label="Google Maps link"
          maxLength={1000}
          defaultValue={l?.google_maps_url}
          placeholder="https://maps.app.goo.gl/…"
          hint="In Google Maps open your business, press Share and copy the link."
        />
        <CoordinatesFields listing={l} />
        {locationExtra}
      </FormCard>

      <FormCard
        number={3}
        title="Contact"
        description="On your page, phone numbers are shown with their last digits hidden."
      >
        <TextField
          name="phone_primary"
          label="Phone"
          type="tel"
          required
          maxLength={40}
          defaultValue={l?.phone_primary}
          autoComplete="tel"
        />
        <TextField
          name="phone_secondary"
          label="Second phone"
          type="tel"
          maxLength={40}
          defaultValue={l?.phone_secondary}
        />
        <TextField
          name="whatsapp"
          label="WhatsApp"
          type="tel"
          maxLength={40}
          defaultValue={l?.whatsapp}
          placeholder="+92 300 1234567"
          hint="With the country code."
        />
        <TextField
          name="email"
          label="Email"
          type="email"
          required
          maxLength={200}
          defaultValue={l?.email}
          autoComplete="email"
        />
        <TextField
          name="website"
          label="Website"
          required
          full
          inputMode="url"
          maxLength={300}
          defaultValue={l?.website}
          placeholder="example.com"
        />
      </FormCard>

      <FormCard
        number={4}
        title="Logo and photos"
        description="JPEG, PNG, WebP, GIF or AVIF. We make them smaller for you."
      >
        <PhotoFields photos={photos} listingId={listingId} />
      </FormCard>

      <FormCard number={5} title="Hours, services and amenities">
        <HoursField hours={value?.hours ?? []} />
        <ServicesInput defaultValue={l?.services ?? []} />
        <AmenitiesField amenities={options.amenities} chosen={value?.amenities ?? []} />
      </FormCard>

      <FormCard
        number={6}
        title="Social profiles"
        description="Optional. Shown on your page with a Featured plan. We may also use these to contact you about your listing."
      >
        {SOCIALS.map((s) => (
          <TextField
            key={s.key}
            name={`social_${s.key}`}
            label={s.label}
            inputMode="url"
            maxLength={300}
            defaultValue={links.find((x) => x?.label === s.label)?.url}
            placeholder={PLACEHOLDER[s.key]}
          />
        ))}
      </FormCard>
    </>
  );
}
