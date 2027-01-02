import { PolicyPage, policyMetadata } from '@/components/legal-page';

export const revalidate = 3600;

export const generateMetadata = () => policyMetadata('refund_policy');

export default function Page() {
  return <PolicyPage id="refund_policy" />;
}
