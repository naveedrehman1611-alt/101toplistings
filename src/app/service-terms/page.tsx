import { PolicyPage, policyMetadata } from '@/components/legal-page';

export const revalidate = 3600;

export const generateMetadata = () => policyMetadata('service_terms');

export default function Page() {
  return <PolicyPage id="service_terms" />;
}
