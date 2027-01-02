'use client';

import dynamic from 'next/dynamic';

// The fonts' stylesheet is fetched only by a page that was given fonts of its
// own; imported directly it would be part of every page of the website.
export const PageFontsBox = dynamic(() => import('./font-box'));
