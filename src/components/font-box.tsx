'use client';

import type { ReactNode } from 'react';
import { fontVars } from '@/components/page-design';
import type { PageDesign } from '@/lib/custom-page';

export default function FontBox({
  fonts,
  children,
}: {
  fonts: PageDesign['fonts'];
  children: ReactNode;
}) {
  return <div style={fontVars(fonts)}>{children}</div>;
}
