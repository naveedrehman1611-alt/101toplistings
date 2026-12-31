import type { CSSProperties } from 'react';
import { FONT_FAMILY } from '@/components/page-fonts';
import { contrast, textOn, type PageDesign } from '@/lib/custom-page';

/** A page's own fonts, as the variables the site's classes read. */
export function fontVars(fonts: PageDesign['fonts']): CSSProperties {
  if (!fonts) return {};
  return {
    '--font-display': FONT_FAMILY[fonts.heading],
    '--font-sans': FONT_FAMILY[fonts.text],
    // The body took the site's font before this box could change it.
    '--font-label-md': FONT_FAMILY[fonts.text],
    '--font-body-sm': FONT_FAMILY[fonts.text],
    fontFamily: FONT_FAMILY[fonts.text],
  } as CSSProperties;
}

/** The fonts and colours of a page made in the admin. */
export function designStyle({ fonts, colours }: PageDesign): CSSProperties {
  const vars: Record<string, string> = {};
  if (colours) {
    const { button, top, page } = colours;
    vars['--color-primary-container'] = button;
    vars['--color-on-primary'] = textOn(button);
    vars['--color-primary'] = `color-mix(in oklab, ${button} 82%, black)`;
    vars['--color-hero-navy'] = top;
    vars.backgroundColor = page;
    // Links in the text take the button colour where it can be read.
    if (contrast(button, page) >= 4.5) vars['--color-brand-700'] = button;
    if (textOn(page) === '#ffffff') {
      vars['--text'] = '#f8fafc';
      vars['--text-muted'] = '#d3dbe8';
      vars['--border'] = 'rgb(255 255 255 / 0.22)';
      vars['--surface'] = `color-mix(in oklab, ${page} 88%, white)`;
      vars['--surface-2'] = `color-mix(in oklab, ${page} 82%, white)`;
      if (contrast(button, page) < 4.5) vars['--color-brand-700'] = '#a7e3b4';
    }
  }
  return { ...fontVars(fonts), ...vars } as CSSProperties;
}
