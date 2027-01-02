'use client';

import { useState } from 'react';
import { Icon } from '@/components/icon';
import { SITE_REVIEW_MAX } from '@/lib/listing-rules';
import { Field, FormCard, inputCls, useFieldProps } from './ui';

const WORDS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

/** A review of this website, given once when a person sends their first listing. */
export function SiteReviewFields({ number, required }: { number: number; required: boolean }) {
  const [rating, setRating] = useState(0);
  const [over, setOver] = useState(0);
  const shown = over || rating;
  const stars = useFieldProps('site_rating', 'f-site_rating');
  const words = useFieldProps('site_review', 'f-site_review');

  return (
    <FormCard
      number={number}
      title="Rate our website"
      description="How was your experience with us? We read every review."
    >
      <Field
        name="site_rating"
        label={required ? 'Your rating' : 'Your rating (optional)'}
        required={required}
        full
        group
      >
        <div className="flex items-center gap-3">
          <div className="flex" onMouseLeave={() => setOver(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <label
                key={n}
                onMouseEnter={() => setOver(n)}
                className="has-focus-visible:ring-primary-container cursor-pointer rounded-md p-1 has-focus-visible:ring-2"
              >
                <input
                  type="radio"
                  name="site_rating"
                  value={n}
                  checked={rating === n}
                  onChange={() => setRating(n)}
                  className="sr-only"
                  {...stars}
                />
                <span className="sr-only">
                  {n} {n === 1 ? 'star' : 'stars'}
                </span>
                <Icon
                  name="star_filled"
                  size={32}
                  className={n <= shown ? 'text-hero-star' : 'text-[#d9dee7]'}
                />
              </label>
            ))}
          </div>
          <span aria-hidden className="text-sm text-[var(--text-muted)]">
            {WORDS[shown]}
          </span>
          {rating && !required ? (
            <button
              type="button"
              onClick={() => setRating(0)}
              className="text-brand-700 rounded text-sm underline"
            >
              Clear
            </button>
          ) : null}
        </div>
      </Field>
      <Field name="site_review" label="Your review (optional)" full>
        <textarea
          id="f-site_review"
          name="site_review"
          rows={3}
          maxLength={SITE_REVIEW_MAX}
          placeholder="Tell us in a few words"
          className={`${inputCls} h-auto py-2`}
          {...words}
        />
      </Field>
    </FormCard>
  );
}
