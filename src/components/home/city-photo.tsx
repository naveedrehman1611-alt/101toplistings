'use client';

import { useState } from 'react';
import Image from 'next/image';

/**
 * A city tile's photo. It is loaded from another site, so when it cannot be
 * shown it is taken away and the tile's own navy artwork is left, instead of a
 * broken picture with its alt text over the city name.
 *
 * `unoptimized` serves the Commons thumbnail as it is, so its host needs no
 * images.remotePatterns entry and the image optimiser never fetches it. The
 * width and height are the thumbnail's 960px in the tile's 4:5 box; CSS sizes
 * it to cover the tile, and it loads lazily (next/image's default).
 */
export function CityPhoto({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <Image
      // An error before hydration has no handler to run, so it is looked for here.
      ref={(img) => {
        if (img?.complete && img.naturalWidth === 0) setFailed(true);
      }}
      src={src}
      alt={alt}
      width={960}
      height={1200}
      unoptimized
      onError={() => setFailed(true)}
      className="absolute inset-0 size-full object-cover opacity-80 transition-transform duration-700 group-hover:scale-110"
    />
  );
}
