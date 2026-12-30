import 'server-only';
import * as flags from 'country-flag-icons/string/3x2';

/**
 * A country's flag from its two-letter ISO code, drawn on the server so a page
 * carries only the flags it shows. Without a code it shows the first two
 * letters of the name, and with a code that has no flag the code itself.
 * Decorative: the country's name always stands beside it.
 */
export function CountryFlag({
  iso2,
  name,
  className = '',
}: {
  iso2: string | null;
  name: string;
  className?: string;
}) {
  const code = iso2?.trim().toUpperCase() ?? '';
  const svg = Object.hasOwn(flags, code) ? flags[code as keyof typeof flags] : null;
  const box = `block shrink-0 overflow-hidden rounded-[7px] shadow-[0_0_0_1px_rgb(6_35_71/18%),0_2px_6px_rgb(4_23_47/12%)] ${className}`;
  if (svg) {
    return (
      <span
        aria-hidden
        className={`${box} [&>svg]:block [&>svg]:size-full`}
        // The package's own artwork, never anything a visitor or admin typed.
        dangerouslySetInnerHTML={{ __html: svg }}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={`${box} bg-surface-container font-display text-on-surface grid place-items-center text-sm font-bold uppercase`}
    >
      {code || name.trim().slice(0, 2)}
    </span>
  );
}
