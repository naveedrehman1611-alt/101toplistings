import 'server-only';
import { isIconName } from '@/components/icon';
import { FormError, slugify } from '../form-data';
import { checkLink } from '../link-rules';
import type { createClient } from '../supabase-server';
import {
  TEXTAREA_MAX,
  TEXT_MAX,
  isUuid,
  type Field,
  type ScalarField,
  type SectionSpec,
} from './schema';

/*
 * What the forms of Admin → Content and Admin → Footer send, checked field by
 * field against the section's spec before it is stored.
 */

function obj(raw: unknown, label: string): Record<string, unknown> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new FormError(`${label} is malformed. Reload the page and try again.`);
  }
  return raw as Record<string, unknown>;
}

function str(raw: unknown, label: string, max: number): string {
  if (typeof raw !== 'string') throw new FormError(`${label} is malformed.`);
  const v = raw.replace(/\r\n/g, '\n').trim();
  if (v.length > max) throw new FormError(`${label} is too long: at most ${max} characters.`);
  return v;
}

/**
 * The value to store for one field, checked strictly. Unlike the public read
 * (readStoredField), which quietly falls back to defaults, a save refuses bad
 * input with a message, so an editor never thinks something saved that did not.
 */
function cleanScalar(field: ScalarField, raw: unknown, label: string, media: Set<string>): unknown {
  switch (field.kind) {
    case 'text': {
      const v = str(raw, label, field.max ?? TEXT_MAX);
      if (field.required && !v) throw new FormError(`${label} is empty. Write it, then save.`);
      return v;
    }
    case 'textarea':
      return str(raw, label, field.max ?? TEXTAREA_MAX);
    case 'icon': {
      if (!isIconName(raw)) throw new FormError(`${label}: choose an icon from the list.`);
      return raw;
    }
    case 'choice':
      if (!field.options.some((o) => o.value === raw)) {
        throw new FormError(`${label}: choose from the list.`);
      }
      return raw;
    case 'boolean':
      if (typeof raw !== 'boolean') throw new FormError(`${label} is malformed.`);
      return raw;
    case 'link': {
      const o = obj(raw, label);
      const text = str(o.label, `${label} text`, TEXT_MAX);
      const href = str(o.href, `${label} address`, 2000);
      if (href === '') return { label: text, href: '' };
      // checkLink covers paths and http(s); mailto:, tel: and #anchors are allowed on top.
      if (/^(mailto|tel):[^\s\\]+$/i.test(href) || /^#[\w-]*$/.test(href)) {
        return { label: text, href };
      }
      return { label: text, href: checkLink(href, `${label} address`).url };
    }
    case 'image': {
      const o = obj(raw, label);
      const alt = str(o.alt, `${label} alt text`, TEXT_MAX);
      if (o.media_id === null || o.media_id === '') return { media_id: null, alt };
      if (!isUuid(o.media_id)) throw new FormError(`${label}: choose an image from the list.`);
      media.add(o.media_id);
      return { media_id: o.media_id, alt };
    }
  }
}

function cleanField(field: Field, raw: unknown, label: string, media: Set<string>): unknown {
  if (field.kind !== 'list') return cleanScalar(field, raw, label, media);
  if (!Array.isArray(raw)) throw new FormError(`${label} is malformed.`);
  if (raw.length > field.max) {
    throw new FormError(`${label}: at most ${field.max} ${field.noun}s.`);
  }
  const items = raw.map((item, i) => {
    const o = obj(item, `${label} ${i + 1}`);
    const out: Record<string, unknown> = {};
    for (const [key, sub] of Object.entries(field.item)) {
      out[key] = cleanScalar(sub, o[key], `${label} ${i + 1}: ${sub.label}`, media);
    }
    return out;
  });
  for (const [key, sub] of Object.entries(field.item)) {
    if (sub.kind === 'text' && sub.slugOf) fillSlugs(items, key, sub.slugOf);
  }
  return items;
}

/**
 * Turns each item's address part into a slug. Ones that were typed keep their
 * address; blank ones get one from the sibling field, with a number added when
 * another item already has it.
 */
function fillSlugs(items: Record<string, unknown>[], key: string, from: string) {
  // "help" is the order page for someone who has not picked a package.
  const taken = new Set<string>(['help']);
  const claim = (item: Record<string, unknown>, base: string) => {
    let slug = base || 'item';
    for (let n = 2; taken.has(slug); n++) slug = `${base || 'item'}-${n}`;
    taken.add(slug);
    item[key] = slug;
  };
  const typed = items.filter((item) => slugify(String(item[key] ?? '')));
  for (const item of typed) claim(item, slugify(String(item[key])));
  for (const item of items) {
    if (!typed.includes(item)) claim(item, slugify(String(item[from] ?? '')));
  }
}

/** One section as posted by its form, ready to store. `media` collects the images it uses. */
export function cleanSection(
  spec: SectionSpec,
  raw: unknown,
  media: Set<string>,
): Record<string, unknown> {
  const o = obj(raw, 'The form');
  const out: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(spec.fields)) {
    out[key] = cleanField(field, o[key], field.label, media);
  }
  return out;
}

/** Refuses a save that names an image which is no longer in the library. */
export async function checkMedia(
  supabase: Awaited<ReturnType<typeof createClient>>,
  media: Set<string>,
): Promise<void> {
  if (media.size === 0) return;
  const { data, error } = await supabase
    .from('media')
    .select('id')
    .in('id', [...media]);
  if (error) throw error;
  if ((data ?? []).length !== media.size) {
    throw new FormError('An image you chose no longer exists. Choose another one.');
  }
}
