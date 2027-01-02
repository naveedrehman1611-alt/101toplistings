'use server';

import { createClient } from './supabase-server';
import { requireRole } from './auth';
import { writeAudit } from './audit';
import { check, runAndReturn } from './action-flow';
import { FormError, required, text } from './form-data';
import { PUBLIC_MAIL, domainOf } from './email-domain';

// Each action re-checks the role itself: a Server Action is a public endpoint.
// RLS enforces it again.

const BACK = '/admin/blocked-domains';

/** Stops new accounts and listings from using an email address at a domain. */
export async function addBlockedDomain(fd: FormData) {
  const user = await requireRole('moderator');
  await runAndReturn(BACK, async () => {
    const domain = domainOf(required(fd, 'domain', 'Domain', 320));
    if (!domain) throw new FormError('Type a domain such as example.com.');
    if (PUBLIC_MAIL.includes(domain)) {
      throw new FormError(`${domain} is used by real customers, so it cannot be blocked.`);
    }
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('blocked_email_domains')
      .insert({ domain, note: text(fd, 'note', 200), created_by: user.id })
      .select('*')
      .single();
    if (error?.code === '23505') throw new FormError(`${domain} is already blocked.`);
    if (error) throw error;
    await writeAudit(user.id, 'create', 'blocked_email_domain', null, null, data);
    return `${domain} is blocked. New accounts and listings can no longer use it.`;
  });
}

/** Lets new accounts and listings use the domain again. */
export async function removeBlockedDomain(fd: FormData) {
  const user = await requireRole('moderator');
  await runAndReturn(BACK, async () => {
    const domain = required(fd, 'domain', 'Domain', 253);
    const supabase = await createClient();
    const gone = check(
      await supabase
        .from('blocked_email_domains')
        .delete()
        .eq('domain', domain)
        .select('*')
        .maybeSingle(),
    );
    if (!gone) throw new FormError('That domain is no longer in the list.');
    await writeAudit(user.id, 'delete', 'blocked_email_domain', null, gone, null);
    return `${domain} can be used again.`;
  });
}
