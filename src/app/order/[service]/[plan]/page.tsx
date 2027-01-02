import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { OrderPage } from '@/components/order/order-page';
import { servicePage } from '@/lib/service-pages';
import { getServicePrices } from '@/lib/service-pricing';

type Props = { params: Promise<{ service: string; plan: string }> };

export const revalidate = 3600;

/** Drawn on the first visit, then kept until its prices change. */
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { service, plan } = await params;
  const page = servicePage(service);
  const card = page
    ? (await getServicePrices(service))?.cards.find((c) => c.slug === plan)
    : undefined;
  return {
    title: card ? `Order ${card.name}, ${card.price}` : 'Order',
    // One page per package with little of its own to say: not for search results.
    robots: { index: false, follow: true },
  };
}

export default async function OrderPlanPage({ params }: Props) {
  const { service, plan } = await params;
  const page = servicePage(service);
  if (!page) notFound();
  const prices = await getServicePrices(service);
  const card = prices?.cards.find((c) => c.slug === plan);
  // A removed package, or prices switched off: its old link goes to the service.
  // Temporary, since the admin can bring either back.
  if (!prices || !card) redirect(page.path);
  return <OrderPage service={page} prices={prices} card={card} />;
}
