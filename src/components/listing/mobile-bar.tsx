import { Icon } from '@/components/icon';
import { OUTLINE, PRIMARY } from './styles';

/**
 * Contact and Directions, always at hand on a phone. globals.css lifts the
 * floating buttons above it and hides it while a form field has the keyboard.
 */
export function ListingMobileBar({
  contact,
  directionsLabel,
  directions,
}: {
  contact: string;
  directionsLabel: string;
  directions: string | null;
}) {
  return (
    <div
      data-bottom-bar
      className="bg-surface-card fixed inset-x-0 bottom-0 z-30 flex gap-3 border-t border-[var(--border)] px-4 pt-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))] shadow-[0_-4px_14px_rgba(6,35,71,0.1)] lg:hidden"
    >
      <a href="#contact-author" className={`${PRIMARY} flex-1`}>
        {contact}
      </a>
      {directions ? (
        <a
          href={directions}
          target="_blank"
          rel="noopener noreferrer"
          className={`${OUTLINE} flex-1`}
        >
          <Icon name="near_me" size={18} />
          {directionsLabel}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ) : null}
    </div>
  );
}
