import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { InlineMarkdown } from '@/components/markdown';
import { PageParts, SiteHero, openSitePage } from '@/components/site-page';
import { POLICIES, getPolicy, type Policy, type PolicyId } from '@/lib/policies';
import { seoMetadata } from '@/lib/seo';

/** Search title and description of one policy page; Admin → SEO can override them. */
export function policyMetadata(id: PolicyId): Promise<Metadata> {
  const { path, title, description } = POLICIES.find((p) => p.id === id)!;
  return seoMetadata(path, {
    title,
    description,
    openGraph: { title, description },
    twitter: { card: 'summary_large_image', title },
  });
}

/** Shared layout for every policy page. One hidden in the admin is a 404. */
export async function PolicyPage({ id }: { id: PolicyId }) {
  const route = POLICIES.find((p) => p.id === id)!.path;
  await openSitePage(route);
  const policy = await getPolicy(id);
  if (!policy) notFound();
  const trail = [{ label: 'Home', href: '/' }, { label: policy.title }];
  return (
    <PageParts
      route={route}
      hero={
        <SiteHero
          route={route}
          trail={trail}
          eyebrow={policy.eyebrow}
          heading={policy.title}
          subheading={policy.intro}
        >
          {policy.updated ? <p className="text-sm text-white/70">{policy.updated}</p> : null}
        </SiteHero>
      }
      parts={{
        policy: (
          <div className="container-page py-10 md:py-12">
            <div className="max-w-2xl">
              <PolicyClauses sections={policy.sections} />
            </div>
          </div>
        ),
      }}
    />
  );
}

function PolicyClauses({ sections }: { sections: Policy['sections'] }) {
  return sections.map((s, i) => (
    <section key={i} className="mt-10 first:mt-0">
      <h2 className="font-headline-md text-headline-md">{s.heading}</h2>
      {s.body.map((p, j) => (
        <p key={j} className="mt-4 leading-relaxed text-[var(--text-muted)]">
          <InlineMarkdown text={p} />
        </p>
      ))}
    </section>
  ));
}
