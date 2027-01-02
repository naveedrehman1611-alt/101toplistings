'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { check } from './action-flow';
import { writeAudit } from './audit';
import { FormError } from './form-data';
import { findMentions, type Mention } from './interlinks';
import { asEditor, type Result } from './page-action';
import { okPair, type OkPair } from './page-seo';
import { readPages, readRules } from './seo-index';
import { RULES_KEY, parseRules } from './seo-rules';
import { tableTag } from './supabase';

/** What the SEO, Keywords and Interlinks tabs ask of the server. asEditor checks the role. */

const word = (v: unknown, max = 200) =>
  String(v ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .slice(0, max);

/** Places in the texts of other pages whose words could lead to this page. */
export async function findPlaces(
  id: string,
  path: string,
  phrases: string[],
): Promise<Result<{ places: Mention[] }>> {
  return asEditor(async (db) => {
    const list = (Array.isArray(phrases) ? phrases : []).slice(0, 30).map((p) => word(p));
    const places = findMentions(
      { id: word(id), path: word(path, 500) },
      list.filter(Boolean),
      await readPages(db),
    );
    return { places: places.slice(0, 40) };
  });
}

/**
 * Two pages that may share a keyword, said by a person. It holds as long as both
 * keep the keywords it was said of.
 */
export async function keywordsFine(
  page: { id: string; keyword: string },
  other: { id: string; keyword: string },
  fine: boolean,
): Promise<Result<{ pair: OkPair }>> {
  return asEditor(async (db, user) => {
    const [x, y] = [page, other].map((p) => ({ id: word(p?.id), keyword: word(p?.keyword, 120) }));
    if (!x.id || !y.id || x.id === y.id || !x.keyword || !y.keyword) {
      throw new FormError('Choose two pages with a keyword.');
    }
    const pair = okPair(x, y);
    if (fine) {
      check(
        await db.from('keyword_ok').upsert({
          page_a: pair.a,
          page_b: pair.b,
          keyword: pair.keyword,
          created_by: user.id,
          created_at: new Date().toISOString(),
        }),
      );
    } else {
      check(await db.from('keyword_ok').delete().eq('page_a', pair.a).eq('page_b', pair.b));
    }
    await writeAudit(
      user.id,
      fine ? 'create' : 'delete',
      'keyword_ok',
      null,
      fine ? null : pair,
      fine ? pair : null,
    );
    return { pair };
  });
}

/** The limits and the notes every page is checked against. */
export async function saveSeoRules(input: unknown): Promise<Result<{ message: string }>> {
  return asEditor(async (db, user) => {
    if (!user.admin) throw new FormError('Only an admin can change the SEO rules.');
    const [before, after] = [await readRules(db), parseRules(input)];
    check(
      await db.from('settings').upsert({
        key: RULES_KEY,
        value: after,
        group: 'seo',
        updated_by: user.id,
        updated_at: new Date().toISOString(),
      }),
    );
    await writeAudit(user.id, 'update', 'setting', null, before, after);
    updateTag(tableTag('settings'));
    revalidatePath('/admin/pages');
    return { message: 'SEO rules saved. Every page is checked against them now.' };
  });
}
