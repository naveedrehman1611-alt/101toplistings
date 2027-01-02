import { PolicyPage, policyMetadata } from '@/components/legal-page';

export const revalidate = 3600;

export const generateMetadata = () => policyMetadata('terms');

export default function Page() {
  return <PolicyPage id="terms" />;
}
