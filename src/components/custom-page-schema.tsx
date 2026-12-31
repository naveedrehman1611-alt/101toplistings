import { JsonLd } from '@/components/json-ld';
import type { FullPage } from '@/lib/custom-pages';
import { customPageSchema } from '@/lib/page-schema';
import type { PageListItem } from '@/lib/page-tree';

export function CustomPageSchema({
  page,
  trail,
  pages,
}: {
  page: FullPage;
  trail: { label: string; href?: string }[];
  pages: PageListItem[];
}) {
  return (
    <>
      {customPageSchema(page, trail, pages).map((data, i) => (
        <JsonLd key={i} data={data} />
      ))}
    </>
  );
}
