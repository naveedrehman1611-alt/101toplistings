'use server';

import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { createClient } from './supabase-server';
import { requireUser } from './auth';
import { after } from 'next/server';
import { FormError, errorMessage, isBot, text, uuid } from './form-data';
import { BRAND_COLOR, adminEmails, emailLayout, escapeHtml, sendEmail } from './notify';
import { orderMessage, priceText } from './order';
import { getSettings, settingText } from './queries';
import { REPORT_REASONS } from './report-reasons';
import { servicePage } from './service-pages';
import { getServicePrices } from './service-pricing';
import { SITE_URL } from './supabase';

/** What a form action answers when it stays on the page. */
export type FormState = { error?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Contact form, and the audit form on /seo-audit. Anyone may submit (RLS:
 * form_submissions_insert); a trigger limits how often one address can write.
 */
export async function submitContact(_prev: FormState, fd: FormData): Promise<FormState> {
  try {
    const name = text(fd, 'name', 120);
    const email = text(fd, 'email', 200);
    const message = text(fd, 'message', 5000);
    if (!name || !email || !message) throw new FormError('Please fill in every field.');
    if (!EMAIL.test(email)) throw new FormError('That email address does not look right.');
    const subject = text(fd, 'subject', 200);
    const isSpam = isBot(fd);

    const supabase = await createClient();
    const { error } = await supabase.from('form_submissions').insert({
      form_type: 'contact',
      payload: { name, email, message, subject },
      is_spam: isSpam,
      status: isSpam ? 'spam' : 'new',
    });
    if (error) throw error;
    if (!isSpam) notifyMessage({ subject: subject ?? 'Contact form', name, email, message });
  } catch (e) {
    return { error: errorMessage(e) };
  }
  // ?form=audit tells the "sent" page which form produced the lead (GA4 generate_lead).
  redirect(text(fd, 'source', 20) === 'audit' ? '/contact?sent=1&form=audit' : '/contact?sent=1');
}

export type OrderState =
  | { status: 'idle' }
  | { status: 'error'; message: string }
  | { status: 'sent'; email: string; name: string; note: string };

/**
 * A request from an order page, sent by email. The package, its price and the
 * price of every extra are read here from Service prices, never from the
 * browser, so an old open page cannot order at an old price: the client is told
 * when it changed. Nothing is charged; we answer with the final price.
 */
export async function submitOrder(_prev: OrderState, fd: FormData): Promise<OrderState> {
  try {
    const email = text(fd, 'email', 200);
    if (!email || !EMAIL.test(email)) {
      throw new FormError('Please write your email like name@example.com.');
    }
    const service = servicePage(text(fd, 'service', 80) ?? '');
    const prices = service ? await getServicePrices(service.slug) : null;
    if (!service || !prices) {
      throw new FormError(
        'The prices for this service are not online any more. Please send us your request by WhatsApp or from the contact page.',
      );
    }
    const plan = text(fd, 'plan', 80);
    const card = plan ? prices.cards.find((c) => c.slug === plan) : null;
    if (plan && !card) {
      throw new FormError(
        'This package is not offered any more. Please choose another one, or message us on WhatsApp.',
      );
    }
    const need = text(fd, 'need', 1500);
    if (!card && !need) {
      throw new FormError('Please write the problem in one line, so we can help.');
    }

    const list = (key: string) =>
      fd
        .getAll(key)
        .filter((v): v is string => typeof v === 'string')
        .slice(0, 40)
        .map((v) => v.trim().slice(0, 300))
        .filter(Boolean);
    const wanted = new Set(list('point'));
    const name = text(fd, 'name', 120) ?? '';
    const settings = await getSettings();
    const message = orderMessage({
      brand: settingText(settings, 'brand.name', 'RankYouSite') || 'RankYouSite',
      service: service.name,
      card: card ?? null,
      skipped: card ? list('shown').filter((p) => !wanted.has(p)) : [],
      extras: list('extra').map(
        (n) => prices.extras.find((e) => e.name === n) ?? { name: n, price: '' },
      ),
      need: need ?? '',
      business: text(fd, 'business', 200) ?? '',
      name,
    });
    const seen = text(fd, 'seen', 100);
    const now = card ? priceText(card) : '';
    const changed = Boolean(card && seen && seen !== now);
    const subject = card ? `Order: ${card.name}` : `Order help: ${service.name}`;
    const isSpam = isBot(fd);

    const supabase = await createClient();
    const { error } = await supabase.from('form_submissions').insert({
      form_type: 'contact',
      payload: {
        name: name || null,
        email,
        subject,
        message: changed ? `${message}\n\n(The page they had open said ${seen}.)` : message,
        order: { service: service.slug, plan: card?.slug ?? null, price: now || null },
      },
      is_spam: isSpam,
      status: isSpam ? 'spam' : 'new',
    });
    if (error) throw error;
    if (!isSpam) notifyMessage({ subject, name: name || null, email, message });
    return {
      status: 'sent',
      email,
      name,
      note: changed ? `The price of ${card!.name} has just changed. It is now ${now}.` : '',
    };
  } catch (e) {
    return { status: 'error', message: errorMessage(e) };
  }
}

/**
 * Copies a message to our own inbox, once the answer is on its way to the
 * visitor. It is already saved in Admin → Inbox, so a failed email loses nothing.
 */
function notifyMessage(m: {
  subject: string;
  name: string | null;
  email: string;
  message: string;
}) {
  after(async () => {
    const to = adminEmails();
    if (to.length === 0) {
      console.warn('[notify] ADMIN_NOTIFY_EMAIL is not set; skipped the message copy.');
      return;
    }
    const settings = await getSettings().catch(() => ({}));
    const brand = settingText(settings, 'brand.name', 'RankYouSite') || 'RankYouSite';
    const from = [m.name, m.email].filter(Boolean).join(' · ');
    await sendEmail(brand, {
      to,
      // One line only: a line break has no place in a subject.
      subject: `${m.subject} (${m.name || m.email})`.replace(/\s+/g, ' '),
      replyTo: m.email,
      text: `${m.message}\n\nFrom: ${from}\nReply to this email to answer them.\nAll messages: ${SITE_URL}/admin/inbox`,
      html: emailLayout(
        brand,
        escapeHtml(m.subject),
        `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;white-space:pre-line">${escapeHtml(m.message)}</p>
<p style="margin:0 0 8px;font-size:14px;color:#5b6b66">From: <b>${escapeHtml(from)}</b><br>Reply to this email to answer them.</p>
<p style="margin:0;font-size:14px"><a href="${SITE_URL}/admin/inbox" style="color:${BRAND_COLOR}">Open the admin inbox</a></p>`,
      ),
    });
  });
}

/**
 * A signed-in user claims a listing as theirs. RLS (claims_own_insert) only
 * accepts status 'new' for the caller's own id; the unique (listing, claimant)
 * key stops duplicate claims. Staff approve it in /admin/claims, which is what
 * actually hands over ownership.
 */
export async function submitClaim(fd: FormData) {
  const slug = (text(fd, 'slug', 120) ?? '').replace(/[^a-z0-9-]/g, '');
  const page = `/listing/${slug}/claim`;
  const user = await requireUser(page);

  let dest = `${page}?sent=1`;
  try {
    const listingId = uuid(fd, 'listing_id');
    if (!listingId) throw new FormError('Listing not found.');
    const role = text(fd, 'role', 80);
    const phone = text(fd, 'phone', 40);
    const details = text(fd, 'message', 2000);
    if (!role) throw new FormError('Tell us your role at the business.');
    if (!phone) throw new FormError('Add a phone number we can reach you on.');
    const evidence = text(fd, 'evidence_url', 500);
    if (evidence && !/^https?:\/\//i.test(evidence)) {
      throw new FormError('The proof link must start with http:// or https://.');
    }

    const supabase = await createClient();
    const { error } = await supabase.from('claims').insert({
      listing_id: listingId,
      claimant_id: user.id,
      // No dedicated columns for these; staff read them together in admin.
      message: [`Role: ${role}`, `Phone: ${phone}`, details].filter(Boolean).join('\n'),
      evidence_url: evidence,
      status: 'new',
    });
    if (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new FormError('You have already claimed this business. We will be in touch.');
      }
      throw error;
    }
  } catch (e) {
    dest = `${page}?error=${encodeURIComponent(errorMessage(e))}`;
  }
  revalidatePath('/admin/claims');
  redirect(dest);
}

/**
 * Anyone (signed in or not) reports a problem with a listing. Stored in the
 * shared form_submissions inbox as form_type 'report', with the same honeypot
 * as the contact form.
 */
export async function submitReport(_prev: FormState, fd: FormData): Promise<FormState> {
  const slug = (text(fd, 'slug', 120) ?? '').replace(/[^a-z0-9-]/g, '');
  try {
    const listingId = uuid(fd, 'listing_id');
    if (!listingId) throw new FormError('Listing not found.');
    const reason = text(fd, 'reason', 40);
    if (!reason || !Object.hasOwn(REPORT_REASONS, reason))
      throw new FormError('Choose what is wrong.');
    const details = text(fd, 'details', 3000);
    if (reason === 'other' && !details) throw new FormError('Please describe the problem.');
    const email = text(fd, 'email', 200);
    if (email && !EMAIL.test(email)) {
      throw new FormError('That email address does not look right.');
    }
    const isSpam = isBot(fd);

    const supabase = await createClient();
    const { error } = await supabase.from('form_submissions').insert({
      form_type: 'report',
      payload: {
        listing_id: listingId,
        listing_slug: slug,
        listing_name: text(fd, 'listing_name', 200),
        reason,
        message: details,
        email,
      },
      is_spam: isSpam,
      status: isSpam ? 'spam' : 'new',
    });
    if (error) throw error;
  } catch (e) {
    return { error: errorMessage(e) };
  }
  redirect(`/listing/${slug}/report?sent=1`);
}
