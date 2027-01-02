'use client';

import { useRef, useState } from 'react';
import type { EditorImage } from '@/lib/blog-editor-actions';
import { btn, rowAct } from '../kit';
import { ImageDialog, type PickedImage } from './image-dialog';
import { errorText, sendImage } from './images';

/** Several pictures in order, as one form field: one hidden input for each. */
export function GalleryField({
  name,
  initial,
  max,
  title,
}: {
  name: string;
  initial: EditorImage[];
  max: number;
  title: string;
}) {
  const [images, setImages] = useState(initial);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const box = useRef<HTMLDivElement>(null);

  function change(next: EditorImage[]) {
    setImages(next);
    // Tells the form there is something to save.
    box.current?.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const add = (image: EditorImage) => {
    if (images.some((i) => i.id === image.id)) return setError('That picture is already here.');
    change([...images, image]);
  };
  const move = (from: number, to: number) => {
    const next = [...images];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item!);
    change(next);
  };

  async function picked(p: PickedImage) {
    setOpen(false);
    setError('');
    if ('image' in p) return add(p.image);
    setBusy(true);
    await sendImage(p.file).then(add, (e) => setError(errorText(e)));
    setBusy(false);
  }

  return (
    <div ref={box} className="flex flex-col gap-3">
      {images.length ? (
        <ol className="m-0 grid list-none grid-cols-2 gap-3 p-0 md:grid-cols-3">
          {images.map((image, i) => (
            <li key={image.id} className="flex min-w-0 flex-col gap-1.5">
              <input type="hidden" name={name} value={image.id} />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.url}
                alt={image.alt}
                className="aspect-[16/10] w-full rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] object-cover object-top"
              />
              <span className="flex flex-wrap gap-1">
                <button
                  type="button"
                  aria-label={`Move picture ${i + 1} earlier`}
                  disabled={i === 0}
                  onClick={() => move(i, i - 1)}
                  className={`${rowAct.base} disabled:opacity-40`}
                >
                  ←
                </button>
                <button
                  type="button"
                  aria-label={`Move picture ${i + 1} later`}
                  disabled={i === images.length - 1}
                  onClick={() => move(i, i + 1)}
                  className={`${rowAct.base} disabled:opacity-40`}
                >
                  →
                </button>
                <button
                  type="button"
                  aria-label={`Remove picture ${i + 1}`}
                  onClick={() => change(images.filter((x) => x.id !== image.id))}
                  className={rowAct.bad}
                >
                  Remove
                </button>
              </span>
            </li>
          ))}
        </ol>
      ) : null}
      {images.length < max ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => setOpen(true)}
          className={`${btn.secondary} self-start`}
        >
          {busy ? 'Uploading…' : 'Add a picture'}
        </button>
      ) : (
        <span className="text-[12.5px] text-[#64748B]">At most {max} pictures.</span>
      )}
      {error ? (
        <p role="alert" className="m-0 text-[13px] font-semibold text-[#B91C1C]">
          {error}
        </p>
      ) : null}
      {open ? <ImageDialog title={title} onDone={picked} onCancel={() => setOpen(false)} /> : null}
    </div>
  );
}
