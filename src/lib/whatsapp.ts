/** The WhatsApp number used until Settings → Contact has one, digits only as wa.me expects. */
export const WHATSAPP_NUMBER = '923077139528';

/** The number in Settings (contact.whatsapp), digits only, else the one above. */
export function whatsappNumber(settings: Record<string, unknown>): string {
  const digits = String(settings['contact.whatsapp'] ?? '').replace(/\D/g, '');
  return digits.length >= 7 ? digits : WHATSAPP_NUMBER;
}

export function whatsappHref(number: string, message?: string): string {
  const base = `https://wa.me/${number}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
