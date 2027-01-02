import { getImageProps } from 'next/image';

export const HERO_PLACES = ['none', 'behind', 'right', 'above'] as const;
export type HeroPlace = (typeof HERO_PLACES)[number];

export type HeroPicture = { src: string; alt: string; width: number; height: number };

/** The picture at the top of a page, as set in Admin → Pages. */
export type Hero = {
  place: Exclude<HeroPlace, 'none'>;
  image: HeroPicture;
  /** Another picture for phones; they load only this one. */
  phone: HeroPicture | null;
  /** The part that stays in view when the picture is cut, in percent. */
  x: number;
  y: number;
  /** How dark the layer over a picture behind the title is, 0 to 90. */
  dark: number;
};

const SIZES: Record<Hero['place'], string> = {
  behind: '100vw',
  above: '100vw',
  right: '(min-width: 1024px) 560px, 100vw',
};

/**
 * The hero picture in its place. It is the first thing on the page, so it loads
 * at once; no server-only imports, because the admin's preview draws it too.
 */
export function HeroPhoto({ hero, className }: { hero: Hero; className: string }) {
  const at = (p: HeroPicture) =>
    getImageProps({
      src: p.src,
      width: p.width,
      height: p.height,
      alt: hero.image.alt,
      sizes: SIZES[hero.place],
      loading: 'eager',
      fetchPriority: 'high',
    }).props;
  const main = at(hero.image);
  return (
    <picture>
      {hero.phone ? (
        <source media="(max-width: 639px)" srcSet={at(hero.phone).srcSet} sizes="100vw" />
      ) : null}
      {/* getImageProps gives this <img> the sizes and address next/image would. */}
      <img
        {...main}
        alt={hero.image.alt}
        className={className}
        style={{ objectPosition: `${hero.x}% ${hero.y}%` }}
      />
    </picture>
  );
}
