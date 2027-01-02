import 'server-only';

import { Resolver } from 'node:dns/promises';
import { domainToASCII } from 'node:url';
import type { SupabaseClient } from '@supabase/supabase-js';
import { reportError } from './queries';

/** Mail services anyone can have an address at. They can never be blocked. */
export const PUBLIC_MAIL = [
  'gmail.com',
  'googlemail.com',
  'outlook.com',
  'hotmail.com',
  'live.com',
  'msn.com',
  'yahoo.com',
  'ymail.com',
  'icloud.com',
  'me.com',
  'aol.com',
  'proton.me',
  'protonmail.com',
  'zoho.com',
  'gmx.com',
  'mail.com',
];

/** Common slips. Many are registered by others, so DNS alone lets them pass. */
const TYPOS: Record<string, string> = {
  'gmial.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmal.com': 'gmail.com',
  'gamil.com': 'gmail.com',
  'gnail.com': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'hotmial.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'outlok.com': 'outlook.com',
  'outloook.com': 'outlook.com',
  'outlook.con': 'outlook.com',
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'iclod.com': 'icloud.com',
  'icloud.con': 'icloud.com',
};

/** The domain of an address, "@example.com" or "example.com"; '' if it is none. */
export function domainOf(input: string): string {
  const typed = input.trim().toLowerCase();
  const domain = domainToASCII(typed.slice(typed.lastIndexOf('@') + 1)).replace(/\.$/, '');
  return domain.length <= 253 && /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(domain) ? domain : '';
}

const code = (e: unknown) => (e as { code?: string } | null)?.code;

/**
 * Whether mail can reach the domain. A server that does not answer counts as
 * yes: a fault on our side must not turn a real business away.
 */
export async function takesMail(domain: string): Promise<boolean> {
  const dns = new Resolver();
  // The resolver's own timeout grows with every retry; cancelling is exact.
  const limit = setTimeout(() => dns.cancel(), 3000);
  try {
    return await lookUp(dns, domain);
  } finally {
    clearTimeout(limit);
  }
}

async function lookUp(dns: Resolver, domain: string): Promise<boolean> {
  try {
    const mx = await dns.resolveMx(domain);
    // One empty record is how a domain says that it takes no mail (RFC 7505).
    return mx.some((r) => r.exchange && r.exchange !== '.');
  } catch (e) {
    if (code(e) === 'ENOTFOUND') return false;
    if (code(e) !== 'ENODATA') return true;
  }
  // Without MX records mail goes to the domain's own address (RFC 5321).
  const found = await Promise.allSettled([dns.resolve4(domain), dns.resolve6(domain)]);
  return !found.every(
    (r) => r.status === 'rejected' && ['ENODATA', 'ENOTFOUND'].includes(code(r.reason) ?? ''),
  );
}

/** Whether staff blocked the domain, or one it stands under. */
export async function domainBlocked(db: SupabaseClient, domain: string): Promise<boolean> {
  const { data, error } = await db.rpc('email_domain_blocked', { p_domain: domain });
  // PGRST202: migration 0035 has not been applied, so nothing is blocked yet.
  if (error && error.code !== 'PGRST202') reportError('email_domain_blocked', error);
  return data === true;
}

/**
 * What is wrong with the domain of a listing's email address, or null. Only
 * the domain: whether the mailbox exists cannot be known from outside.
 */
export async function checkListingEmail(db: SupabaseClient, email: string): Promise<string | null> {
  const domain = domainOf(email);
  if (!domain) return 'That email address does not look right.';
  const meant = TYPOS[domain];
  if (meant) {
    return `Did you mean ${email.slice(0, email.lastIndexOf('@'))}@${meant}? Check the part after the @.`;
  }

  if (await domainBlocked(db, domain)) {
    return `Listings with an email address at “${domain}” are not accepted. Use another email address.`;
  }

  if (PUBLIC_MAIL.includes(domain) || (await takesMail(domain))) return null;
  return `We could not find an email service at “${domain}”. Check the part after the @.`;
}
