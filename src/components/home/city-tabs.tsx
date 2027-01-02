'use client';

import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';

export type CityTile = { key: string; market: string; node: ReactNode };

/**
 * Market tabs over one grid of city tiles. Each city is in the server HTML
 * once: a tab only hides the tiles of the other markets, so crawlers and no-JS
 * visitors get every link a single time. Arrow keys, Home and End move between
 * tabs, per the WAI-ARIA tabs pattern.
 */
export function CityTabs({
  label,
  allLabel,
  markets,
  tiles,
}: {
  label: string;
  /** The tab that shows every market; left out when there is only one. */
  allLabel: string;
  markets: { key: string; label: string }[];
  tiles: CityTile[];
}) {
  const id = useId();
  const [active, setActive] = useState(0);
  const tabs = markets.length > 1 ? [{ key: '', label: allLabel }, ...markets] : [];
  const market = tabs[active]?.key ?? '';

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    const last = tabs.length - 1;
    const next = {
      ArrowRight: active === last ? 0 : active + 1,
      ArrowLeft: active === 0 ? last : active - 1,
      Home: 0,
      End: last,
    }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    setActive(next);
    document.getElementById(`${id}-tab-${next}`)?.focus();
  }

  return (
    <>
      {tabs.length ? (
        <div role="tablist" aria-label={label} className="mb-8 flex flex-wrap gap-2">
          {tabs.map((t, i) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`${id}-tab-${i}`}
              aria-selected={active === i}
              aria-controls={`${id}-panel`}
              tabIndex={active === i ? 0 : -1}
              onClick={() => setActive(i)}
              onKeyDown={onKeyDown}
              className={`font-label-md text-label-md focus-visible:outline-primary-container rounded-full px-5 py-2 font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 ${
                active === i
                  ? 'bg-primary-container text-on-primary shadow-md'
                  : 'text-on-surface hover:bg-brand-50 bg-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      ) : null}
      <div
        id={`${id}-panel`}
        role={tabs.length ? 'tabpanel' : undefined}
        aria-labelledby={tabs.length ? `${id}-tab-${active}` : undefined}
        className="grid grid-cols-2 gap-3 sm:gap-6 md:grid-cols-3 lg:grid-cols-5"
      >
        {tiles.map((t) => (
          <div key={t.key} hidden={market !== '' && t.market !== market}>
            {t.node}
          </div>
        ))}
      </div>
    </>
  );
}
