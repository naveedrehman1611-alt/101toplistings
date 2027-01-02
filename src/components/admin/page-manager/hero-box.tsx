'use client';

import type { HeroPlace } from '@/components/hero-image';
import { NO_HERO, type PageHeroSettings } from '@/lib/custom-page';
import { ImageField } from '../blog-editor/image-field';
import { FormField, Section, inputCls, selectCls } from '../kit';
import { Warn, toEditorImage, toPageImage } from './shared';
import { fieldId } from './types';

const PLACES: [HeroPlace, string][] = [
  ['none', 'Not shown'],
  ['behind', 'Behind the title'],
  ['right', 'To the right of the title'],
  ['above', 'Above the title'],
];
const SPOT = ['left', 'centre', 'right'];
const LINE = ['top', 'middle', 'bottom'];
const AT = [0, 50, 100];

/** The large picture at the top of a page. */
export function HeroBox({
  hero,
  onChange,
  track,
}: {
  hero: PageHeroSettings;
  onChange: (h: PageHeroSettings) => void;
  track: (work: Promise<unknown>) => void;
}) {
  const set = (p: Partial<PageHeroSettings>) => onChange({ ...hero, ...p });
  const { image, phone } = hero;
  const shown = image && hero.place !== 'none';
  const least = hero.place === 'right' ? 900 : 1200;
  const warnings = shown
    ? [
        image.width && image.width < least
          ? `This picture is ${image.width} px wide. One of ${least} px or more stays sharp on a large screen.`
          : '',
        hero.place === 'behind' && hero.dark < 45
          ? 'The picture may be too bright behind a white title. Make it darker below.'
          : '',
        hero.alt.trim()
          ? ''
          : 'The description of the picture is empty. Google and screen readers use it.',
      ].filter(Boolean)
    : [];

  return (
    <Section
      title="Hero image"
      description="The large picture at the top of the page. Without one, the title stands on the plain colour."
      bodyClassName="flex flex-col gap-4 px-5 pt-[18px] pb-5"
    >
      <div id={fieldId('hero')} tabIndex={-1} className="outline-none">
        <ImageField
          // A picture brought back by Undo or History shows here at once.
          key={image?.id ?? 'none'}
          name="hero"
          initial={toEditorImage(image)}
          title="Hero image"
          empty="Upload my picture, or choose one from the media library"
          track={track}
          onChange={(i) => {
            const next = toPageImage(i);
            onChange(
              next
                ? {
                    ...hero,
                    image: next,
                    alt: hero.alt || next.alt,
                    place: hero.place === 'none' ? 'behind' : hero.place,
                  }
                : NO_HERO,
            );
          }}
        />
        {image ? (
          <p className="m-0 mt-1.5 text-[12.5px] text-[#64748B]">
            {image.width && image.height ? `${image.width} × ${image.height} px` : ''}
          </p>
        ) : null}
      </div>

      {image ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField label="Where it shows" htmlFor={fieldId('hero-place')}>
              <select
                id={fieldId('hero-place')}
                value={hero.place}
                onChange={(e) => set({ place: e.target.value as HeroPlace })}
                className={selectCls}
              >
                {PLACES.map(([value, name]) => (
                  <option key={value} value={value}>
                    {name}
                  </option>
                ))}
              </select>
            </FormField>
            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-1.5 p-0 text-[13px] font-semibold text-[#062347]">
                Part that must stay in view
              </legend>
              <div className="grid w-[108px] grid-cols-3 gap-1">
                {AT.flatMap((y, r) =>
                  AT.map((x, c) => (
                    <button
                      key={`${x}-${y}`}
                      type="button"
                      aria-label={`${LINE[r]} ${SPOT[c]}`}
                      aria-pressed={hero.x === x && hero.y === y}
                      onClick={() => set({ x, y })}
                      className="h-8 cursor-pointer rounded border border-[#CBD5E1] bg-white aria-pressed:border-[#0C8226] aria-pressed:bg-[#0C8226]"
                    />
                  )),
                )}
              </div>
            </fieldset>
          </div>
          {hero.place === 'behind' ? (
            <FormField
              label="Darkness over the picture"
              htmlFor={fieldId('hero-dark')}
              counter={<span className="text-[#64748B]">{hero.dark}%</span>}
            >
              <input
                id={fieldId('hero-dark')}
                type="range"
                min={0}
                max={90}
                step={5}
                value={hero.dark}
                onChange={(e) => set({ dark: Number(e.target.value) })}
                className="w-full accent-[#0C8226]"
              />
            </FormField>
          ) : null}
          <FormField
            label="What the picture shows (alt text)"
            htmlFor={fieldId('hero-alt')}
            help="One short line, such as: Cooks at work in a restaurant kitchen."
          >
            <input
              id={fieldId('hero-alt')}
              value={hero.alt}
              maxLength={300}
              onChange={(e) => set({ alt: e.target.value })}
              className={inputCls}
            />
          </FormField>
          <details open={Boolean(phone)}>
            <summary className="cursor-pointer text-[13px] font-semibold text-[#1884E7]">
              Another picture for phones (optional)
            </summary>
            <div className="mt-2.5">
              <ImageField
                key={phone?.id ?? 'none'}
                name="hero-phone"
                initial={toEditorImage(phone)}
                title="Picture for phones"
                empty="Choose a picture for phones"
                track={track}
                onChange={(i) => set({ phone: toPageImage(i) })}
              />
            </div>
          </details>
          {warnings.map((w) => (
            <Warn key={w}>{w}</Warn>
          ))}
        </>
      ) : null}
    </Section>
  );
}
