import {
  Lora,
  Merriweather,
  Montserrat,
  Open_Sans,
  Playfair_Display,
  Poppins,
  Roboto,
  Source_Sans_3,
} from 'next/font/google';
import type { PageFont } from '@/lib/custom-page';

// The fonts Admin → Pages offers. None is preloaded, and a browser fetches a
// font only when text on the page uses it, so a page costs what it chose.
const poppins = Poppins({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  preload: false,
});
const montserrat = Montserrat({ subsets: ['latin'], display: 'swap', preload: false });
const roboto = Roboto({ subsets: ['latin'], display: 'swap', preload: false });
const openSans = Open_Sans({ subsets: ['latin'], display: 'swap', preload: false });
const lora = Lora({ subsets: ['latin'], display: 'swap', preload: false });
const merriweather = Merriweather({ subsets: ['latin'], display: 'swap', preload: false });
const playfair = Playfair_Display({ subsets: ['latin'], display: 'swap', preload: false });
const sourceSans = Source_Sans_3({ subsets: ['latin'], display: 'swap', preload: false });

/** The font-family value of each font a page can choose. */
export const FONT_FAMILY: Record<PageFont, string> = {
  Poppins: poppins.style.fontFamily,
  Montserrat: montserrat.style.fontFamily,
  Roboto: roboto.style.fontFamily,
  'Open Sans': openSans.style.fontFamily,
  Lora: lora.style.fontFamily,
  Merriweather: merriweather.style.fontFamily,
  'Playfair Display': playfair.style.fontFamily,
  'Source Sans 3': sourceSans.style.fontFamily,
};
