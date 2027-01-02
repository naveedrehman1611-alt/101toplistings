'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { SaveResult } from '@/lib/listing-actions';
import { checkListingForm, type FieldErrors, type SiteReviewStep } from '@/lib/listing-rules';
import type { ListingFormOptions } from '@/lib/listing-options';
import type { Photos } from './photos';

export type Saved = Extract<SaveResult, { ok: true }>;
type Duplicate = NonNullable<Extract<SaveResult, { ok: false }>['duplicate']>;

/**
 * Sends a listing form: check it here, save it, send its images, and for a new
 * listing save once more to set its real status (its images can only be
 * attached once it exists). The form stays filled in whatever goes wrong, and
 * a second press while one is running does nothing.
 */
export function useListingSave({
  id,
  exists,
  action,
  photos,
  categories,
  root,
  editPath,
}: {
  id: string;
  exists: boolean;
  action: (fd: FormData) => Promise<SaveResult>;
  photos: Photos;
  categories: ListingFormOptions['categories'];
  /** The element holding the fields, to scroll to the first one with a message. */
  root: RefObject<HTMLElement | null>;
  /** Where the listing can be edited once it exists. */
  editPath: string;
}) {
  const [stored, setStored] = useState(exists);
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [jump, setJump] = useState(0);
  const [duplicate, setDuplicate] = useState<Duplicate | null>(null);
  // Said once, it holds for every later save of this form.
  const branch = useRef(false);
  const running = useRef(false);

  // After the messages are on the page: go to the first, in reading order.
  useEffect(() => {
    if (!jump || !root.current) return;
    const field = [...root.current.querySelectorAll<HTMLElement>('[data-field]')].find(
      (el) => el.dataset.field && document.getElementById(`f-${el.dataset.field}-error`),
    );
    if (!field) return;
    field.scrollIntoView({ block: 'center' });
    field
      .querySelector<HTMLElement>('input:not([type=hidden]), select, textarea, button')
      ?.focus({ preventScroll: true });
  }, [jump, root]);

  function fail(text: string, fields: FieldErrors = {}) {
    setErrors(fields);
    setMessage(text);
    setJump((n) => n + 1);
    return null;
  }

  /** Forgets the message under a field once the person changes it. */
  const clearError = useCallback((target: EventTarget) => {
    const name = (target as Element).closest?.('[data-field]')?.getAttribute('data-field');
    if (name) setErrors(({ [name]: gone, ...rest }) => (gone ? rest : { ...rest }));
  }, []);

  async function save(
    form: HTMLFormElement,
    {
      intent,
      complete,
      terms,
      siteReview,
      anotherBranch,
    }: {
      intent: 'draft' | 'submit';
      complete: boolean;
      terms: boolean;
      siteReview?: SiteReviewStep | null;
      /** The owner said this is not the listing they already have. */
      anotherBranch?: boolean;
    },
  ): Promise<Saved | null> {
    if (running.current) return null;
    if (anotherBranch) branch.current = true;
    const data = () => {
      const fd = new FormData(form);
      fd.set('id', id);
      fd.set('intent', intent);
      if (branch.current) fd.set('another_branch', 'on');
      return fd;
    };
    const problems = {
      ...checkListingForm(data(), {
        complete,
        terms,
        siteReview,
        openCategories: categories.filter((c) => !c.children.length).map((c) => c.id),
      }),
      ...(complete ? photos.errors() : {}),
    };
    const n = Object.keys(problems).length;
    if (n) {
      return fail(
        n === 1 ? 'Please fix 1 field below.' : `Please fix the ${n} fields marked below.`,
        problems,
      );
    }
    if (photos.resizing)
      return fail('Your pictures are still being prepared. Try again in a moment.');

    running.current = true;
    setErrors({});
    setMessage(null);
    setDuplicate(null);
    const refused = (r: Extract<SaveResult, { ok: false }>) => {
      if (!r.duplicate) return fail(r.error, r.fields);
      setDuplicate(r.duplicate);
      return null;
    };
    const send = async (): Promise<SaveResult> => {
      try {
        return await action(data());
      } catch {
        return {
          ok: false,
          error:
            'The connection was lost, so this may not be saved. Everything is still here: check your internet and press the button again.',
        };
      }
    };
    try {
      setBusy('Saving…');
      let isStored = stored;
      let result: SaveResult | null = null;
      if (!isStored) {
        result = await send();
        if (!result.ok) return refused(result);
        isStored = true;
        setStored(true);
        // From here a reload opens the saved draft instead of an empty form.
        window.history.replaceState(null, '', editPath);
      }
      const sent = await photos.sync(id, (i, total) =>
        setBusy(`Uploading picture ${i} of ${total}…`),
      );
      if (!sent) {
        return fail(
          'Some pictures could not be uploaded. The rest is saved: use “Try again” on them, or remove them, then press the button once more.',
        );
      }
      // A new draft is already stored as it is; everything else is saved now.
      if (!result?.ok || intent !== 'draft') {
        setBusy('Finishing…');
        result = await send();
        if (!result.ok) return refused(result);
      }
      return result;
    } finally {
      running.current = false;
      setBusy(null);
    }
  }

  return { save, busy, errors, message, duplicate, clearError, listingId: stored ? id : null };
}
