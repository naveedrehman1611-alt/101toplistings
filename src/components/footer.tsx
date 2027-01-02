import Link from 'next/link';
import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/icon';
import { NewsletterForm } from '@/components/newsletter-form';
import { SiteLogo } from '@/components/site-logo';
import { BackToTopLink } from '@/components/back-to-top';
import { CookieSettingsButton } from '@/components/cookie-banner';
import { TrustpilotWidget } from '@/components/trustpilot-widget';
import { pageAddress } from '@/lib/footer-links';
import { whatsappHref } from '@/lib/whatsapp';
import type { SiteContent } from '@/lib/content/pages/global';

export type FooterContent = Pick<
  SiteContent,
  | 'footer'
  | 'footer_quick_links'
  | 'footer_core_services'
  | 'footer_ai_services'
  | 'footer_extra'
  | 'profiles'
  | 'cookies'
>;

type FooterLink = { label: string; href: string; external?: boolean; highlight?: boolean };

/**
 * The link columns, in order; each is a section the admin can hide. A page that
 * two columns link to is shown once: a service column keeps it before Quick Links.
 */
function columns(
  content: FooterContent,
  whatsapp: string,
  hide: string[],
): { title: string; links: FooterLink[] }[] {
  const c = content;
  const seen = new Set(hide);
  const links = (column: {
    visible: boolean;
    links: { link: { label: string; href: string } }[];
  }): FooterLink[] =>
    column.visible
      ? column.links
          .map((i) => i.link)
          .filter((l) => {
            if (!l.label || !l.href) return false;
            const page = pageAddress(l.href);
            return seen.has(page) ? false : !!seen.add(page);
          })
      : [];
  const core = { title: c.footer_core_services.heading, links: links(c.footer_core_services) };
  const ai = { title: c.footer_ai_services.heading, links: links(c.footer_ai_services) };
  const extra = { title: c.footer_extra.heading, links: links(c.footer_extra) };
  const quick = { title: c.footer_quick_links.heading, links: links(c.footer_quick_links) };
  const chat = c.footer_quick_links.whatsapp_label;
  // The contact lines already have it, unless their label is blank.
  if (c.footer_quick_links.visible && chat && !c.footer.whatsapp_label) {
    quick.links.push({ label: chat, href: whatsapp, external: true, highlight: true });
  }
  return [quick, core, ai, extra].filter((column) => column.links.length > 0);
}

export type FooterSocial = {
  network: 'facebook' | 'instagram' | 'linkedin' | 'x' | 'youtube';
  href: string;
};

const SOCIAL_LABELS: Record<FooterSocial['network'], string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  linkedin: 'LinkedIn',
  x: 'X (Twitter)',
  youtube: 'YouTube',
};

function SocialGlyph({ network }: { network: FooterSocial['network'] }) {
  const common = { viewBox: '0 0 24 24', width: 18, height: 18, 'aria-hidden': true } as const;
  switch (network) {
    case 'facebook':
      return (
        <svg {...common} fill="currentColor">
          <path d="M14 8h3V4h-3c-2.76 0-5 2.24-5 5v2H7v4h2v9h4v-9h3l1-4h-4V9c0-.55.45-1 1-1Z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg {...common} fill="none" stroke="currentColor" strokeWidth={2}>
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="0.6" fill="currentColor" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg {...common} fill="currentColor">
          <path d="M6.94 5a2 2 0 1 1-4-.002 2 2 0 0 1 4 .002ZM7 8.48H3V21h4V8.48Zm6.32 0H9.34V21h3.94v-6.57c0-3.66 4.77-4 4.77 0V21H22v-7.93c0-6.17-7.06-5.94-8.72-2.91l.04-1.68Z" />
        </svg>
      );
    case 'x':
      return (
        <svg {...common} fill="currentColor">
          <path d="M18.9 2H22l-7.6 8.7L23 22h-6.8l-5.3-6.9L4.8 22H1.7l8.1-9.3L1 2h7l4.8 6.3L18.9 2Zm-1.2 18h1.9L7.4 3.9H5.4L17.7 20Z" />
        </svg>
      );
    case 'youtube':
      return (
        <svg {...common} fill="currentColor">
          <path d="M23 7.2a3 3 0 0 0-2.1-2.1C19 4.6 12 4.6 12 4.6s-7 0-8.9.5A3 3 0 0 0 1 7.2 31 31 0 0 0 .5 12a31 31 0 0 0 .5 4.8 3 3 0 0 0 2.1 2.1c1.9.5 8.9.5 8.9.5s7 0 8.9-.5a3 3 0 0 0 2.1-2.1 31 31 0 0 0 .5-4.8 31 31 0 0 0-.5-4.8ZM9.8 15.1V8.9l5.8 3.1-5.8 3.1Z" />
        </svg>
      );
  }
}

const focusRing =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-400';
const textLink = `rounded-sm ${focusRing}`;

function FooterAnchor({
  link,
  className,
  children,
}: {
  link: Pick<FooterLink, 'href' | 'external'>;
  className: string;
  children: ReactNode;
}) {
  if (link.external || !link.href.startsWith('/')) {
    return (
      <a
        href={link.href}
        className={className}
        {...(link.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
      >
        {children}
      </a>
    );
  }
  return (
    <Link href={link.href} className={className}>
      {children}
    </Link>
  );
}

function ContactRow({
  icon,
  href,
  external,
  children,
}: {
  icon: IconName;
  /** Omit for a plain line with nothing to open. */
  href?: string;
  external?: boolean;
  children: ReactNode;
}) {
  const body = (
    <>
      <span className="text-brand-400 grid size-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/5 transition-colors group-hover:border-white/20">
        <Icon name={icon} size={18} />
      </span>
      <span className="min-w-0 break-words">{children}</span>
    </>
  );
  return (
    <li>
      {href ? (
        <FooterAnchor
          link={{ href, external }}
          className={`group flex items-center gap-3 text-[15px] font-medium text-slate-200 transition-colors hover:text-white ${textLink}`}
        >
          {body}
        </FooterAnchor>
      ) : (
        <div className="flex items-center gap-3 text-[15px] font-medium text-slate-200">{body}</div>
      )}
    </li>
  );
}

// Literal class names so Tailwind generates them: the blurb, then the link columns.
const GRID = [
  'lg:grid-cols-1',
  'lg:grid-cols-[2fr_1fr]',
  'lg:grid-cols-[2fr_1fr_1fr]',
  'lg:grid-cols-[2fr_1fr_1fr_1fr]',
  'lg:grid-cols-[1.7fr_1fr_1fr_1fr_1fr]',
];

export function Footer({
  brand,
  about,
  trustLine,
  copyright,
  email,
  phone,
  whatsapp,
  address,
  social,
  trustpilot,
  policies,
  hide = [],
  content,
}: {
  brand: string;
  about: string;
  /** Rating / clients line in the pill under the blurb; blank hides the pill. */
  trustLine: string;
  copyright: string;
  email: string;
  /** This site's own number: shown whole, unlike a listing's. */
  phone: string;
  /** Digits only, for wa.me. */
  whatsapp: string;
  address: string;
  social: FooterSocial[];
  /** Our Trustpilot page; blank hides the button. */
  trustpilot: string;
  /** The policy pages on show. */
  policies: { path: string; label: string }[];
  /** Pages with nothing on them yet, which no column links to. */
  hide?: string[];
  content: FooterContent;
}) {
  const c = content.footer;
  const chat = whatsappHref(whatsapp);
  const cols = columns(content, chat, [...hide, ...policies.map((p) => p.path)]);
  const profiles = content.profiles.visible
    ? content.profiles.items.filter((p) => p.in_footer && p.name && /^https:\/\/\S+$/.test(p.url))
    : [];
  return (
    <footer id="footer" className="bg-navy-950 w-full text-slate-300">
      {c.newsletter ? (
        <div className="mx-auto max-w-7xl px-6 pt-10 lg:px-12">
          <NewsletterForm placeholder={c.newsletter} />
        </div>
      ) : null}
      <div className="mx-auto max-w-7xl px-6 pt-12 pb-10 lg:px-12">
        <div className={`grid grid-cols-1 gap-12 sm:grid-cols-2 lg:gap-10 ${GRID[cols.length]}`}>
          <div className="sm:col-span-2 lg:col-span-1 lg:pr-6">
            <Link href="/" aria-label={`${brand} home`} className={`inline-block ${textLink}`}>
              <SiteLogo image={c.logo} variant="dark" className="h-auto w-full max-w-64" />
            </Link>
            {about ? (
              <p className="mt-6 max-w-md text-[16px] leading-[1.85] text-slate-300">{about}</p>
            ) : null}

            {trustLine ? (
              <p className="mt-8 inline-flex flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl border border-white/10 bg-white/5 px-4 py-3.5 text-[14px] text-slate-300">
                <span aria-hidden className="tracking-[0.1em] text-amber-400">
                  ★★★★★
                </span>
                <span className="font-medium text-slate-100">{trustLine}</span>
              </p>
            ) : null}

            <ul className="mt-8 space-y-3">
              {email ? (
                <ContactRow icon="mail" href={`mailto:${email}`}>
                  {email}
                </ContactRow>
              ) : null}
              {phone ? (
                <ContactRow icon="call" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
                  {phone}
                </ContactRow>
              ) : null}
              {address ? (
                <ContactRow icon="location_on">{address}</ContactRow>
              ) : c.no_address ? (
                <ContactRow icon="public">{c.no_address}</ContactRow>
              ) : null}
              {c.whatsapp_label ? (
                <ContactRow icon="chat" href={chat} external>
                  {c.whatsapp_label}
                </ContactRow>
              ) : null}
            </ul>

            {/* Plain server-rendered <a href> links (crawlable, no JS), on every
                page including the home page. rel="me" marks them as the site's
                own profiles, matching the Organization sameAs in the layout. The
                URLs come from Admin → Settings → Social links; an empty one
                hides its icon, and with none set the list is left out. */}
            {social.length > 0 ? (
              <ul aria-label={`${brand} on social media`} className="mt-8 flex flex-wrap gap-3">
                {social.map((s) => (
                  <li key={s.network}>
                    <a
                      href={s.href}
                      target="_blank"
                      rel="me noopener noreferrer"
                      aria-label={`${brand} on ${SOCIAL_LABELS[s.network]}`}
                      className="hover:border-brand-400 hover:text-brand-400 focus-visible:outline-brand-400 grid size-11 place-items-center rounded-lg border border-white/15 bg-white/5 text-slate-200 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2"
                    >
                      <SocialGlyph network={s.network} />
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}

            {profiles.length > 0 ? (
              <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[15px] font-medium">
                {profiles.map((p) => (
                  <li key={p.url}>
                    <a
                      href={p.url}
                      target="_blank"
                      rel="me noopener noreferrer"
                      className={`text-slate-300 hover:text-white ${textLink}`}
                    >
                      {p.name}
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}

            {trustpilot ? (
              <TrustpilotWidget href={trustpilot} className="mt-6 max-w-64 rounded-lg bg-white" />
            ) : null}
          </div>

          {cols.map((column, i) => (
            <nav key={i} aria-label={column.title || undefined}>
              <h2 className="font-display relative border-b border-white/10 pb-4 text-[15px] font-bold tracking-[0.08em] text-white uppercase">
                {column.title}
                <span
                  aria-hidden
                  className="bg-brand-400 absolute -bottom-px left-0 h-[3px] w-9 rounded-full"
                />
              </h2>
              <ul className="mt-6 space-y-3">
                {column.links.map((link, i) => (
                  <li key={`footer-link-${i}`} className="flex items-baseline gap-2.5">
                    <span
                      aria-hidden
                      className={`size-1.5 shrink-0 -translate-y-0.5 rounded-full ${
                        link.highlight ? 'bg-brand-400' : 'bg-slate-500'
                      }`}
                    />
                    <FooterAnchor
                      link={link}
                      className={`text-[15px] font-medium transition-colors ${textLink} ${
                        link.highlight
                          ? 'text-brand-400 hover:text-brand-300'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {link.label}
                    </FooterAnchor>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <nav aria-label="Policies" className="mt-16 border-t border-white/10 pt-8">
          <ul className="grid grid-cols-2 gap-x-5 gap-y-3 text-[14px] text-slate-300 sm:flex sm:flex-wrap sm:justify-center sm:gap-x-7">
            {policies.map((p) => (
              <li key={p.path}>
                <Link href={p.path} className={`hover:text-white ${textLink}`}>
                  {p.label}
                </Link>
              </li>
            ))}
            {content.cookies.settings_label ? (
              <li>
                <CookieSettingsButton
                  label={content.cookies.settings_label}
                  className={`cursor-pointer text-left hover:text-white ${textLink}`}
                />
              </li>
            ) : null}
          </ul>
        </nav>

        <div className="mt-8 flex flex-col items-center justify-center gap-4 text-center sm:flex-row sm:gap-8">
          <p className="text-[14px] text-slate-400">
            © {new Date().getFullYear()}{' '}
            <span className="font-semibold text-slate-200">{copyright.replace(/\.+$/, '')}</span>.{' '}
            {c.rights}
          </p>
          <BackToTopLink
            label={c.back_to_top}
            className={`shrink-0 rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-[14px] font-semibold text-slate-300 transition-colors hover:border-white/30 hover:text-white ${focusRing}`}
          />
        </div>
      </div>
    </footer>
  );
}
