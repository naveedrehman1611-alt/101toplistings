'use client';

import { useRef, useState } from 'react';
import type { EditorImage } from '@/lib/blog-editor-actions';
import { btn } from '../kit';
import { ImageDialog, type PickedImage } from './image-dialog';
import { errorText, sendImage } from './images';

/**
 * One picture as a form field: the hidden input carries the media row's id.
 * `track` hands the upload to a form that must wait for it before saving.
 */
export function ImageField({
  name,
  initial,
  title,
  empty,
  shape,
  round = false,
  onChange,
  track,
}: {
  name: string;
  initial: EditorImage | null;
  title: string;
  /** Said in place of a picture. */
  empty: string;
  shape?: number;
  round?: boolean;
  onChange?: (image: EditorImage | null) => void;
  track?: (upload: Promise<unknown>) => void;
}) {
  const [image, setImage] = useState(initial);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  function set(next: EditorImage | null) {
    setImage(next);
    if (input.current) {
      // Read by the form at once, and tells it there is something to save.
      input.current.value = next?.id ?? '';
      input.current.dispatchEvent(new Event('input', { bubbles: true }));
    }
    onChange?.(next);
  }

  async function picked(p: PickedImage) {
    setOpen(false);
    setError('');
    if ('image' in p) return set(p.image);
    setBusy(true);
    const work = sendImage(p.file).then(set, (e) => setError(errorText(e)));
    track?.(work);
    await work;
    setBusy(false);
  }

  return (
    <div className="flex flex-col gap-2">
      <input ref={input} type="hidden" name={name} value={image?.id ?? ''} readOnly />
      {image && !busy ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image.url}
          alt={image.alt}
          className={
            round
              ? 'size-24 rounded-full object-cover'
              : 'max-h-56 w-full rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] object-contain'
          }
        />
      ) : (
        <button
          type="button"
          disabled={busy}
          onClick={() => setOpen(true)}
          className="cursor-pointer rounded-lg border border-dashed border-[#CBD5E1] bg-white px-4 py-6 text-center text-[13px] text-[#64748B] hover:border-[#1884E7]"
        >
          {busy ? 'Uploading…' : empty}
        </button>
      )}
      {image && !busy ? (
        <div className="flex gap-2">
          <button type="button" className={btn.secondary} onClick={() => setOpen(true)}>
            Replace
          </button>
          <button type="button" className={btn.secondary} onClick={() => set(null)}>
            Remove
          </button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="text-[13px] font-semibold text-[#B91C1C]">
          {error}
        </p>
      ) : null}
      {open ? (
        <ImageDialog title={title} shape={shape} onDone={picked} onCancel={() => setOpen(false)} />
      ) : null}
    </div>
  );
}
