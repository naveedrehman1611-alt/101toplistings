'use client';

import { useState, type ReactNode } from 'react';
import {
  DESCRIPTION_MAX,
  DESCRIPTION_MIN,
  MAX_SERVICES,
  OTHER,
  SERVICE_MAX_LENGTH,
  cleanServices,
} from '@/lib/listing-rules';
import type { EditableHour, EditableListing, ListingFormOptions } from '@/lib/listing-options';
import { Field, TextField, inputCls, touch, useFieldProps } from './ui';

type Choice = { id: string; name: string };

function Select({
  name,
  label,
  value,
  onChange,
  choices,
  placeholder,
  disabled,
  other,
  hint,
}: {
  name: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  choices: Choice[];
  placeholder: string;
  disabled?: boolean;
  other?: boolean;
  hint?: ReactNode;
}) {
  const id = `f-${name}`;
  const aria = useFieldProps(name, id, hint);
  return (
    <Field name={name} label={label} required hint={hint}>
      <select
        id={id}
        name={name}
        aria-required
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={inputCls}
        {...aria}
      >
        <option value="">{placeholder}</option>
        {choices.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
        {other ? <option value={OTHER}>Other (not in the list)</option> : null}
      </select>
    </Field>
  );
}

/** Category, then only its own subcategories. */
export function CategoryPicker({
  categories,
  categoryId,
}: {
  categories: ListingFormOptions['categories'];
  categoryId: string | null | undefined;
}) {
  const start = categories.find(
    (c) => c.id === categoryId || c.children.some((x) => x.id === categoryId),
  );
  const [parent, setParent] = useState(start?.id ?? '');
  const [child, setChild] = useState(start && start.id !== categoryId ? (categoryId ?? '') : '');
  const children = categories.find((c) => c.id === parent)?.children ?? [];
  return (
    <>
      <Select
        name="category_parent"
        label="Category"
        value={parent}
        onChange={(v) => {
          setParent(v);
          setChild('');
        }}
        choices={categories}
        placeholder="Choose a category"
      />
      {parent && children.length === 0 ? null : (
        <Select
          name="category_id"
          label="Subcategory"
          value={child}
          onChange={setChild}
          choices={children}
          placeholder={parent ? 'Choose a subcategory' : 'Choose a category first'}
          disabled={!parent}
        />
      )}
    </>
  );
}

/** Textarea with a live count of its characters. */
export function DescriptionField({ defaultValue }: { defaultValue?: string | null }) {
  const [text, setText] = useState(defaultValue ?? '');
  const n = text.trim().length;
  const bad = n > DESCRIPTION_MAX || (n > 0 && n < DESCRIPTION_MIN);
  const hint = `Between ${DESCRIPTION_MIN} and ${DESCRIPTION_MAX} characters. Say what you do, for whom, and what makes you different.`;
  const aria = useFieldProps('description', 'f-description', hint);
  return (
    <Field
      name="description"
      label="Description"
      required
      full
      hint={hint}
      counter={
        <span className={`text-xs tabular-nums ${bad ? 'text-error' : 'text-[var(--text-muted)]'}`}>
          {n} / {DESCRIPTION_MAX}
        </span>
      }
    >
      <textarea
        id="f-description"
        name="description"
        rows={7}
        aria-required
        value={text}
        onChange={(e) => setText(e.target.value)}
        className={`${inputCls} h-auto py-2.5 leading-normal`}
        {...aria}
      />
    </Field>
  );
}

/**
 * Country, then its states, then their cities. "Other" at any level asks for the
 * name instead, and the levels under it have to be typed too, since a list of
 * cities needs a known state. Staff see what a client typed until they choose.
 */
export function LocationPicker({
  options,
  listing,
  staff,
}: {
  options: Pick<ListingFormOptions, 'countries' | 'regions' | 'cities'>;
  listing?: EditableListing;
  staff: boolean;
}) {
  const { countries, regions, cities } = options;
  const [country, setCountry] = useState(() => {
    if (listing?.requested_country) return OTHER;
    const region = cities.find((c) => c.id === listing?.city_id)?.region_id ?? listing?.region_id;
    return regions.find((r) => r.id === region)?.country_id ?? listing?.country_id ?? '';
  });
  const [region, setRegion] = useState(() =>
    listing?.requested_region
      ? OTHER
      : (cities.find((c) => c.id === listing?.city_id)?.region_id ?? listing?.region_id ?? ''),
  );
  const [city, setCity] = useState(listing?.requested_city ? OTHER : (listing?.city_id ?? ''));

  const typedCountry = country === OTHER;
  const typedRegion = typedCountry || region === OTHER;
  const typedCity = typedRegion || city === OTHER;
  const wrote = [listing?.requested_city, listing?.requested_region, listing?.requested_country]
    .filter(Boolean)
    .join(', ');

  return (
    <>
      {staff && wrote ? (
        <p className="m-0 rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:col-span-2">
          The owner typed a place that is not in the list: <strong>{wrote}</strong>. Choose the
          matching city below, or add it under Admin → Locations first. The listing cannot be
          approved without a city from the list.
        </p>
      ) : null}

      <Select
        name="country_id"
        label="Country"
        value={country}
        onChange={(v) => {
          setCountry(v);
          setRegion('');
          setCity('');
        }}
        choices={countries}
        placeholder="Choose a country"
        other
      />
      {typedCountry ? (
        <TextField
          name="requested_country"
          label="Name of the country"
          required
          maxLength={100}
          defaultValue={listing?.requested_country}
        />
      ) : null}

      {typedCountry ? null : (
        <Select
          name="region_id"
          label="State"
          value={region}
          onChange={(v) => {
            setRegion(v);
            setCity('');
          }}
          choices={regions.filter((r) => r.country_id === country)}
          placeholder={country ? 'Choose a state' : 'Choose a country first'}
          disabled={!country}
          other
        />
      )}
      {typedCountry ? <input type="hidden" name="region_id" value={OTHER} /> : null}
      {typedRegion ? (
        <TextField
          name="requested_region"
          label="Name of the state"
          required
          maxLength={100}
          defaultValue={listing?.requested_region}
        />
      ) : null}

      {typedRegion ? (
        <input type="hidden" name="city_id" value={OTHER} />
      ) : (
        <Select
          name="city_id"
          label="City"
          value={city}
          onChange={setCity}
          choices={cities.filter((c) => c.region_id === region)}
          placeholder={region ? 'Choose a city' : 'Choose a state first'}
          disabled={!region}
          other
        />
      )}
      {typedCity ? (
        <TextField
          name="requested_city"
          label="Name of the city"
          required
          maxLength={100}
          defaultValue={listing?.requested_city}
          hint={staff ? undefined : 'Our team adds it to the site when they review your listing.'}
        />
      ) : null}
    </>
  );
}

/** Latitude and longitude with the spot on a map, so a wrong number shows at once. */
export function CoordinatesFields({ listing }: { listing?: EditableListing }) {
  const [lat, setLat] = useState(String(listing?.latitude ?? ''));
  const [lng, setLng] = useState(String(listing?.longitude ?? ''));
  const la = Number(lat);
  const lo = Number(lng);
  const ok = lat.trim() && lng.trim() && Math.abs(la) <= 90 && Math.abs(lo) <= 180;
  const box = ok
    ? [lo - 0.006, la - 0.004, lo + 0.006, la + 0.004].map((n) => n.toFixed(6)).join(',')
    : '';
  return (
    <>
      <TextField
        name="latitude"
        label="Latitude"
        type="number"
        step="any"
        inputMode="decimal"
        value={lat}
        onChange={(e) => setLat(e.target.value)}
        placeholder="24.8607"
      />
      <TextField
        name="longitude"
        label="Longitude"
        type="number"
        step="any"
        inputMode="decimal"
        value={lng}
        onChange={(e) => setLng(e.target.value)}
        placeholder="67.0011"
      />
      <div className="sm:col-span-2">
        {ok ? (
          <iframe
            title="Map preview"
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${box}&layer=mapnik&marker=${la},${lo}`}
            loading="lazy"
            className="aspect-[4/3] w-full rounded-lg border border-[var(--border)] sm:aspect-[5/2]"
          />
        ) : (
          <p className="m-0 rounded-lg border border-dashed border-[var(--border)] bg-[var(--surface-2)] px-4 py-6 text-center text-[13px] text-[var(--text-muted)]">
            Optional: enter the latitude and longitude to see your place on a map. In Google Maps,
            right-click your place to copy them.
          </p>
        )}
      </div>
    </>
  );
}

/** Type a service and press Enter; each becomes a chip that can be removed. */
export function ServicesInput({ defaultValue }: { defaultValue: string[] }) {
  const [items, setItems] = useState(defaultValue);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const full = items.length >= MAX_SERVICES;

  function add(raw: string) {
    const typed = raw.split(',').filter((v) => v.trim());
    setText('');
    if (!typed.length) return;
    const next = cleanServices([...items, ...typed]);
    setNote(
      next.length > MAX_SERVICES
        ? `You can add up to ${MAX_SERVICES} services.`
        : next.length === items.length
          ? 'That service is already in the list.'
          : '',
    );
    setItems(next.slice(0, MAX_SERVICES));
  }

  const hint = `Type one and press Enter, for example “Home delivery”. ${items.length} of ${MAX_SERVICES} added.`;
  const aria = useFieldProps('services', 'f-services', hint);
  return (
    <Field name="services" label="Services" full hint={hint}>
      {items.length ? (
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
          {items.map((s) => (
            <li
              key={s}
              className="bg-brand-50 text-brand-800 flex max-w-full items-center gap-1 rounded-full py-1 pr-1 pl-3 text-[13px] font-medium"
            >
              <span className="min-w-0 wrap-break-word">{s}</span>
              <input type="hidden" name="services" value={s} />
              <button
                type="button"
                aria-label={`Remove ${s}`}
                className="hover:bg-brand-100 flex size-6 shrink-0 items-center justify-center rounded-full"
                onClick={(e) => {
                  touch(e.currentTarget);
                  setItems(items.filter((x) => x !== s));
                  setNote('');
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <input
          id="f-services"
          value={text}
          maxLength={SERVICE_MAX_LENGTH}
          disabled={full}
          placeholder={full ? `${MAX_SERVICES} is the most you can add` : 'Add a service'}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // Enter must never send the whole form from here.
            if (e.key !== 'Enter' && e.key !== ',') return;
            if (e.nativeEvent.isComposing) return;
            e.preventDefault();
            add(text);
          }}
          onBlur={() => add(text)}
          className={inputCls}
          {...aria}
        />
        <button
          type="button"
          disabled={full || !text.trim()}
          onClick={() => add(text)}
          className="h-10 shrink-0 rounded-lg border border-[var(--border)] px-4 text-sm font-medium hover:bg-[var(--surface-2)] disabled:opacity-50"
        >
          Add
        </button>
      </div>
      <p role="status" className="text-error m-0 text-[13px] empty:hidden">
        {note}
      </p>
    </Field>
  );
}

/** One tick per amenity, posted as `amenities`. */
export function AmenitiesField({ amenities, chosen }: { amenities: Choice[]; chosen: string[] }) {
  if (!amenities.length) return null;
  return (
    <Field name="amenities" label="Amenities" full group hint="Tick everything you offer.">
      <div className="flex flex-wrap gap-2">
        {amenities.map((a) => (
          <label
            key={a.id}
            className="has-checked:border-primary-container has-checked:bg-brand-50 has-focus-visible:ring-primary-container/40 flex min-h-9 cursor-pointer items-center gap-2 rounded-full border border-[var(--border)] px-3 text-[13px] font-medium has-focus-visible:ring-2"
          >
            <input
              type="checkbox"
              name="amenities"
              value={a.id}
              defaultChecked={chosen.includes(a.id)}
              className="accent-primary-container size-4"
            />
            {a.name}
          </label>
        ))}
      </div>
    </Field>
  );
}

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// Monday first reads naturally in a form; day_of_week stays 0 = Sunday.
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
type Day = { mode: string; open: string; close: string };

/** The week: open with times, closed, or open all day. A close before the open runs past midnight. */
export function HoursField({ hours }: { hours: EditableHour[] }) {
  const [days, setDays] = useState<Day[]>(() =>
    DAYS.map((_, d) => {
      const h = hours.find((x) => x.day_of_week === d);
      return {
        mode: !h ? '' : h.is_closed ? 'closed' : h.is_24h ? '24h' : 'hours',
        open: h?.opens_at?.slice(0, 5) ?? '',
        close: h?.closes_at?.slice(0, 5) ?? '',
      };
    }),
  );
  const set = (d: number, change: Partial<Day>) =>
    setDays(days.map((x, i) => (i === d ? { ...x, ...change } : x)));

  return (
    <Field
      name="hours"
      label="Opening hours"
      required
      full
      group
      hint="If you close after midnight, just enter that time, for example 22:00 to 02:00."
    >
      <div className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)]">
        {DAY_ORDER.map((d) => {
          const day = days[d];
          return (
            <div
              key={d}
              className="grid grid-cols-2 items-center gap-2 px-3 py-2.5 sm:grid-cols-[7rem_10rem_1fr]"
            >
              <span className="text-sm font-medium">{DAYS[d]}</span>
              <select
                name={`h${d}_mode`}
                aria-label={`${DAYS[d]} hours`}
                value={day.mode}
                onChange={(e) => set(d, { mode: e.target.value })}
                className={inputCls}
              >
                <option value="">Not set</option>
                <option value="hours">Open</option>
                <option value="closed">Closed</option>
                <option value="24h">Open 24 hours</option>
              </select>
              {day.mode === 'hours' ? (
                <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
                  <input
                    type="time"
                    name={`h${d}_open`}
                    aria-label={`${DAYS[d]} opens`}
                    value={day.open}
                    onChange={(e) => set(d, { open: e.target.value })}
                    className={inputCls}
                  />
                  <span className="text-[var(--text-muted)]">to</span>
                  <input
                    type="time"
                    name={`h${d}_close`}
                    aria-label={`${DAYS[d]} closes`}
                    value={day.close}
                    onChange={(e) => set(d, { close: e.target.value })}
                    className={inputCls}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
      <button
        type="button"
        disabled={!days[1].mode}
        onClick={(e) => {
          touch(e.currentTarget);
          setDays(days.map((x, d) => (d >= 2 && d <= 5 ? { ...days[1] } : x)));
        }}
        className="text-primary-container self-start text-left text-sm font-semibold hover:underline disabled:opacity-50"
      >
        Copy Monday to weekdays (Tuesday to Friday)
      </button>
    </Field>
  );
}
