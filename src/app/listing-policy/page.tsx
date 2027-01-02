import { PolicyPage, policyMetadata } from '@/components/legal-page';

export const revalidate = 3600;

export const generateMetadata = () => policyMetadata('listing_policy');

export default function Page() {
  return <PolicyPage id="listing_policy" />;
}
