'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type FormEvent } from 'react';
import type { FiltersContent } from '@/lib/content/pages/directory';
import { Icon } from '@/components/icon';
import { NearMeButton } from '@/components/near-me-button';
import { categoryTree } from '@/lib/select-groups';
import { fill } from './fill';
import { listingsHref, type ListingsParams } from './href';

type Option = { slug: string; name: string };
type CategoryOption = Option & { id: string; parent_id: string | null };
export type CountryOption = Option & { cities: Option[] };

const FIELD =
  'focus:border-primary-container focus:ring-primary-container/20 mt-1.5 h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm outline-hidden focus:ring-2 disabled:cursor-not-allowed disabled:bg-[var(--surface-2)] disabled:text-[var(--text-muted)]';
const LABEL = 'font-label-md text-label-md text-on-surface font-semibold';
const PANEL = 'directory-filters-panel';
const RATINGS = [4, 3] as const;

/**
 * The filters beside the business directory. It is a plain GET form first: with
 * JavaScript off, "Apply filters" submits it and the page reads the URL. With
 * JavaScript, a choice on a wide screen applies at once, the city menu follows
 * the country, and the URL stays free of empty parameters.
 */
export function DirectoryFilters({
  params,
  categories,
  countries,
  labels: t,
}: {
  params: ListingsParams;
  categories: CategoryOption[];
  countries: CountryOption[];
  labels: FiltersContent;
}) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [open, setOpen] = useState(false);
  const [country, setCountry] = useState(params.country ?? '');
  const cities = countries.find((c) => c.slug === country)?.cities ?? [];
  const active = [
    params.q,
    params.category,
    params.country,
    params.city,
    params.rating,
    params.verified,
  ].filter(Boolean).length;
  const reset = listingsHref({ sort: params.sort, view: params.view });

  function apply(form: HTMLFormElement) {
    const fd = new FormData(form);
    const value = (name: string) => (fd.get(name) as string | null)?.trim() || undefined;
    const rating = Number(value('rating'));
    setOpen(false);
    router.push(
      listingsHref({
        q: value('q'),
        category: value('category'),
        country: value('country'),
        city: value('city'),
        rating: rating === 4 || rating === 3 ? rating : undefined,
        verified: value('verified') === '1',
        // A new filter starts again from the first page; order and view stay.
        sort: params.sort,
        view: params.view,
      }),
      { scroll: false },
    );
  }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    apply(e.currentTarget);
  }

  /** On a phone the box stays open until the button, so several choices are one step. */
  function applyIfWide() {
    if (!window.matchMedia('(min-width: 1024px)').matches) return;
    // After React has put a new country's empty city menu in place.
    requestAnimationFrame(() => formRef.current && apply(formRef.current));
  }

  return (
    <div className="surface-card">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={PANEL}
        onClick={() => setOpen((v) => !v)}
        className="font-title-md text-title-md text-on-surface flex w-full items-center justify-between p-4 lg:hidden"
      >
        <span>
          {t.side_heading}
          {active ? ` (${active})` : ''}
        </span>
        <Icon
          name="expand_more"
          className={`text-secondary transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>
      {/* The box opens with a script; without one it is simply always open. */}
      <noscript>
        <style>{`#${PANEL}{display:block!important}`}</style>
      </noscript>
      <form
        ref={formRef}
        id={PANEL}
        action="/business-directory"
        role="search"
        aria-label={t.side_heading}
        onSubmit={onSubmit}
        className={`space-y-4 p-5 ${open ? 'max-lg:border-t max-lg:border-[var(--border)]' : 'max-lg:hidden'}`}
      >
        <div className={`items-center justify-between lg:flex ${active ? 'flex' : 'hidden'}`}>
          <h2 className="font-title-md text-title-md text-on-surface">{t.side_heading}</h2>
          {active ? (
            <Link
              href={reset}
              scroll={false}
              className="font-label-md text-label-md text-primary-container hover:underline"
            >
              {t.reset}
            </Link>
          ) : null}
        </div>

        <label className="block">
          <span className={LABEL}>{t.keyword_label}</span>
          <input
            type="search"
            name="q"
            maxLength={100}
            defaultValue={params.q}
            placeholder={t.keyword_example}
            className={FIELD}
          />
        </label>

        <label className="block">
          <span className={LABEL}>{t.category_label}</span>
          <select
            name="category"
            defaultValue={params.category ?? ''}
            onChange={applyIfWide}
            className={FIELD}
          >
            <option value="">{t.category_all}</option>
            {/* A parent heads its own group and is its first option: its results
                include the subcategories. */}
            {categoryTree(categories).map(({ root, children }) =>
              children.length ? (
                <optgroup key={root.slug} label={root.name}>
                  <option value={root.slug}>{root.name}</option>
                  {children.map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              ) : (
                <option key={root.slug} value={root.slug}>
                  {root.name}
                </option>
              ),
            )}
          </select>
        </label>

        <label className="block">
          <span className={LABEL}>{t.country_label}</span>
          <select
            name="country"
            value={country}
            onChange={(e) => {
              setCountry(e.target.value);
              applyIfWide();
            }}
            className={FIELD}
          >
            <option value="">{t.country_all}</option>
            {countries.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className={LABEL}>{t.city_label}</span>
          <select
            // A new country starts with no city chosen.
            key={country}
            name="city"
            disabled={!country}
            defaultValue={country === params.country ? (params.city ?? '') : ''}
            onChange={applyIfWide}
            className={FIELD}
          >
            <option value="">{country ? t.city_all : t.city_first}</option>
            {cities.map((c) => (
              <option key={c.slug} value={c.slug}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        <fieldset>
          <legend className={LABEL}>{t.rating_label}</legend>
          <div className="mt-2 space-y-2 text-sm">
            <label className="flex cursor-pointer items-center gap-2">
              <input
                type="radio"
                name="rating"
                value=""
                defaultChecked={!params.rating}
                onChange={applyIfWide}
                className="accent-primary-container size-4"
              />
              {t.rating_any}
            </label>
            {RATINGS.map((n) => (
              <label key={n} className="flex cursor-pointer items-center gap-2">
                <input
                  type="radio"
                  name="rating"
                  value={n}
                  defaultChecked={params.rating === n}
                  onChange={applyIfWide}
                  className="accent-primary-container size-4"
                />
                <span aria-hidden className="text-rating-star tracking-wide">
                  {'★'.repeat(n)}
                  <span className="text-ink-300">{'★'.repeat(5 - n)}</span>
                </span>
                {fill(t.rating_up, { rating: n.toFixed(1) })}
              </label>
            ))}
          </div>
        </fieldset>

        <label className="flex cursor-pointer items-center gap-3 border-t border-[var(--border)] pt-4 text-sm">
          <input
            type="checkbox"
            role="switch"
            name="verified"
            value="1"
            defaultChecked={params.verified}
            onChange={applyIfWide}
            className="peer sr-only"
          />
          <span
            aria-hidden
            className="bg-ink-300 peer-checked:bg-primary-container peer-focus-visible:ring-primary-container relative h-5 w-9 shrink-0 rounded-full transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-offset-2 after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-white after:transition-transform peer-checked:after:translate-x-4"
          />
          <span>{t.verified_only}</span>
        </label>

        {params.sort && params.sort !== 'featured' ? (
          <input type="hidden" name="sort" value={params.sort} />
        ) : null}
        {params.view ? <input type="hidden" name="view" value={params.view} /> : null}

        <button
          type="submit"
          className="bg-primary-container font-label-md text-label-md text-on-primary hover:bg-primary focus-visible:ring-primary-container h-11 w-full rounded-lg px-5 shadow-xs transition focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-hidden"
        >
          {t.apply}
        </button>
        <div className="[&>span]:flex">
          <NearMeButton
            label={t.near_me}
            className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg border border-[var(--border)] px-4 text-sm font-medium whitespace-nowrap hover:bg-[var(--surface-2)] disabled:opacity-60"
            messages={{
              busy: t.near_me_busy,
              unsupported: t.near_me_unsupported,
              blocked: t.near_me_blocked,
              failed: t.near_me_failed,
            }}
          />
        </div>
      </form>
    </div>
  );
}
