import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { OrderPage } from '@/components/order/order-page';
import { servicePage } from '@/lib/service-pages';
import { getServicePrices } from '@/lib/service-pricing';

type Props = { params: Promise<{ service: string }> };

export const revalidate = 3600;

export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = servicePage((await params).service);
  return {
    title: page ? `Ask about ${page.name}` : 'Ask before you buy',
    robots: { index: false, follow: true },
  };
}

export default async function OrderHelpPage({ params }: Props) {
  const page = servicePage((await params).service);
  if (!page) notFound();
  const prices = await getServicePrices(page.slug);
  if (!prices) redirect(page.path);
  return <OrderPage service={page} prices={prices} />;
}
