import { cache } from 'react';
import { reportError, type City } from './queries';
import { supabase } from './supabase';
import { placeTimeZone } from './time-zones';

export type Country = { id: string; slug: string; name: string; iso2: string | null };

export type CountryCities = {
  country: Country;
  cities: PlacedCity[];
};

/** A city with the zone its businesses keep their hours in; null when unknown. */
export type PlacedCity = City & { time_zone: string | null };

type Row = City & {
  regions: { name: string; countries: Country | null } | null;
};

/**
 * Every city grouped under its country (cities -> regions -> countries), for the
 * /locations hub. Countries without cities do not appear; countries and cities
 * are both sorted by name.
 */
export const getCitiesByCountry = cache(async function getCitiesByCountry(): Promise<
  CountryCities[]
> {
  const { data, error } = await supabase
    .from('cities')
    .select(
      'id, slug, name, latitude, longitude, intro_copy, is_featured, regions(name, countries(id, slug, name, iso2))',
    )
    .order('name');
  reportError('cities.byCountry', error);

  const groups = new Map<string, CountryCities>();
  for (const { regions, ...city } of (data ?? []) as unknown as Row[]) {
    const country = regions?.countries;
    if (!country) continue;
    const group = groups.get(country.slug) ?? { country, cities: [] };
    group.cities.push({ ...city, time_zone: placeTimeZone(country.slug, regions.name) });
    groups.set(country.slug, group);
  }
  return [...groups.values()].sort((a, b) => a.country.name.localeCompare(b.country.name));
});

/** The country a city sits in, or null when the city or its country is unknown. */
export async function getCityCountry(cityId: string | null): Promise<Country | null> {
  if (!cityId) return null;
  const groups = await getCitiesByCountry();
  return groups.find((g) => g.cities.some((c) => c.id === cityId))?.country ?? null;
}

/** Country name by city id, for the "City, Country" line on cards. */
export async function getCountryNames(): Promise<Map<string, string>> {
  const groups = await getCitiesByCountry();
  return new Map(groups.flatMap((g) => g.cities.map((c) => [c.id, g.country.name] as const)));
}

/** Time zone by city id; a city whose zone is not known is left out. */
export async function getCityTimeZones(): Promise<Map<string, string>> {
  const groups = await getCitiesByCountry();
  return new Map(
    groups.flatMap((g) =>
      g.cities.flatMap((c) => (c.time_zone ? [[c.id, c.time_zone] as const] : [])),
    ),
  );
}
