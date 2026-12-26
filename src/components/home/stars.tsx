import { Icon } from '@/components/icon';

const FIVE = [1, 2, 3, 4, 5];

function Row({ size, className, width }: { size: number; className: string; width?: string }) {
  return (
    <span className={`flex ${className}`} style={width ? { width } : undefined}>
      {FIVE.map((i) => (
        <Icon key={i} name="star_filled" size={size} className="shrink-0" />
      ))}
    </span>
  );
}

/** Grey stars with gold ones clipped on top to the real average, so 4.3 fills 86%. */
export function Stars({ average, size = 22 }: { average: number; size?: number }) {
  return (
    <span aria-hidden className="relative inline-flex">
      <Row size={size} className="text-[#d9dee7]" />
      <Row
        size={size}
        className="text-hero-star absolute inset-y-0 left-0 overflow-hidden"
        width={`${(average / 5) * 100}%`}
      />
    </span>
  );
}
