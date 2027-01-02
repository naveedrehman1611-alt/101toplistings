'use client';

import {
  PAGE_FONTS,
  SITE_COLOURS,
  colourWarnings,
  type PageColours,
  type PageDesign,
  type PageFont,
} from '@/lib/custom-page';
import { FormField, Section, SwitchField, btn, selectCls } from '../kit';
import { Warn } from './shared';
import { fieldId } from './types';

const COLOURS: [keyof PageColours, string][] = [
  ['button', 'Buttons and links'],
  ['top', 'Behind the title'],
  ['page', 'Page background'],
];

/** Fonts, colours and width of this one page; the rest of the website stays as it is. */
export function DesignTab({
  design,
  onChange,
  site = false,
}: {
  design: PageDesign;
  onChange: (d: PageDesign) => void;
  /** A page of the website itself: its backgrounds and its width are its own. */
  site?: boolean;
}) {
  const set = (p: Partial<PageDesign>) => onChange({ ...design, ...p });
  const { fonts, colours } = design;

  return (
    <>
      <Section
        title="Font"
        description="Only this page changes."
        bodyClassName="flex flex-col gap-4 px-5 pt-[18px] pb-5"
      >
        <FormField label="Font of this page" htmlFor={fieldId('fonts')}>
          <select
            id={fieldId('fonts')}
            value={fonts ? 'own' : 'site'}
            onChange={(e) =>
              set({
                fonts: e.target.value === 'own' ? { heading: 'Poppins', text: 'Open Sans' } : null,
              })
            }
            className={selectCls}
          >
            <option value="site">Same as the website</option>
            <option value="own">My own choice</option>
          </select>
        </FormField>
        {fonts ? (
          <div className="grid gap-4 sm:grid-cols-2">
            {(['heading', 'text'] as const).map((k) => (
              <FormField
                key={k}
                label={k === 'heading' ? 'Headings' : 'Text'}
                htmlFor={fieldId(`font-${k}`)}
              >
                <select
                  id={fieldId(`font-${k}`)}
                  value={fonts[k]}
                  onChange={(e) => set({ fonts: { ...fonts, [k]: e.target.value as PageFont } })}
                  className={selectCls}
                >
                  {PAGE_FONTS.map((f) => (
                    <option key={f}>{f}</option>
                  ))}
                </select>
              </FormField>
            ))}
          </div>
        ) : null}
      </Section>

      <Section
        title="Colours"
        description="Only this page changes. Text on a colour turns white or dark by itself, so that it can be read."
        bodyClassName="flex flex-col gap-4 px-5 pt-[18px] pb-5"
      >
        <FormField label="Colours of this page" htmlFor={fieldId('colours')}>
          <select
            id={fieldId('colours')}
            value={colours ? 'own' : 'site'}
            onChange={(e) => set({ colours: e.target.value === 'own' ? SITE_COLOURS : null })}
            className={selectCls}
          >
            <option value="site">Same as the website</option>
            <option value="own">My own choice</option>
          </select>
        </FormField>
        {colours ? (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              {COLOURS.filter(([k]) => !site || k !== 'page').map(([k, name]) => (
                <FormField key={k} label={name} htmlFor={fieldId(`colour-${k}`)}>
                  <span className="flex items-center gap-2">
                    <input
                      id={fieldId(`colour-${k}`)}
                      type="color"
                      value={colours[k]}
                      onChange={(e) => set({ colours: { ...colours, [k]: e.target.value } })}
                      className="h-[38px] w-14 cursor-pointer rounded-lg border border-[#E2E8F0] bg-white p-1"
                    />
                    <code className="text-[12.5px] text-[#64748B]">{colours[k]}</code>
                  </span>
                </FormField>
              ))}
            </div>
            {colourWarnings(colours).map((w) => (
              <Warn key={w}>{w}</Warn>
            ))}
            <button
              type="button"
              className={`${btn.secondary} self-start`}
              onClick={() => set({ colours: SITE_COLOURS })}
            >
              Start again from the website’s colours
            </button>
          </>
        ) : null}
      </Section>

      <Section title="Layout" bodyClassName="flex flex-col gap-4 px-5 pt-[18px] pb-5">
        {site ? null : (
          <FormField label="Page width" htmlFor={fieldId('width')}>
            <select
              id={fieldId('width')}
              value={design.width}
              onChange={(e) => set({ width: e.target.value as PageDesign['width'] })}
              className={selectCls}
            >
              <option value="wide">Wide</option>
              <option value="narrow">Narrow, easier to read</option>
            </select>
          </FormField>
        )}
        <SwitchField
          label="Show breadcrumbs"
          help="The small line above the title: Home › this page."
          checked={design.crumbs}
          onChange={(crumbs) => set({ crumbs })}
        />
        {site ? null : (
          <SwitchField
            label="Show the writer and the update date"
            help="Under the page, with a link to the About page."
            checked={design.byline}
            onChange={(byline) => set({ byline })}
          />
        )}
      </Section>
    </>
  );
}
