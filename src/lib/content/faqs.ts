/**
 * Where the site's questions and answers are kept: every list field whose items
 * have a question and an answer. Found from the specs, so a new page's FAQs
 * appear in Admin → FAQs without being named here.
 *
 * Safe to import from client and server code.
 */

import { CONTENT_PAGES } from './registry';
import type { PageSpec } from './schema';

export type FaqPlace = {
  /** site_content key, "<page>.<section>". */
  key: string;
  page: string;
  section: string;
  field: string;
  label: string;
  group: string;
  path: string;
  /** The section holds more than its questions, so only the list is edited. */
  partial: boolean;
};

export const FAQ_PLACES: FaqPlace[] = Object.entries(
  CONTENT_PAGES as Record<string, PageSpec>,
).flatMap(([page, spec]) =>
  Object.entries(spec.sections).flatMap(([section, s]) =>
    Object.entries(s.fields).flatMap(([field, f]) => {
      if (f.kind !== 'list') return [];
      const isFaq =
        ('question' in f.item && 'answer' in f.item) || ('q' in f.item && 'a' in f.item);
      if (!isFaq) return [];
      const partial = Object.keys(s.fields).length > 4;
      return [
        {
          key: `${page}.${section}`,
          page,
          section,
          field,
          // Each service is a section of one page, so there its own label says which.
          label: partial ? s.label : spec.label,
          group: partial ? spec.label : 'Pages',
          path: partial ? (s.description?.match(/^\/[\w/-]+/)?.[0] ?? spec.path) : spec.path,
          partial,
        },
      ];
    }),
  ),
);
