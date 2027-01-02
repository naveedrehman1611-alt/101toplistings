'use client';

import { useContext, useEffect, useRef, useState, type DragEvent } from 'react';
import { IMAGE_ACCEPT, shrinkImage } from '@/lib/image-shrink';
import { PICKED_IMAGE_MAX_BYTES } from '@/lib/listing-image-limits';
import { removeListingImage, uploadListingImage } from '@/lib/listing-image-actions';
import type { SavedImage } from '@/lib/listing-options';
import type { FieldErrors } from '@/lib/listing-rules';
import { Icon } from '@/components/icon';
import { ErrorsContext, Field, touch } from './ui';

type Kind = SavedImage['kind'];

type Photo = {
  key: string;
  kind: Kind;
  /** The saved row; absent until the image is uploaded. */
  savedId?: string;
  url: string | null;
  file?: File;
  name: string;
  /** "refused" never had a usable file; "failed" has one that did not arrive. */
  state: 'saved' | 'resizing' | 'ready' | 'uploading' | 'failed' | 'refused';
  error?: string;
};

let made = 0;
const nextKey = () => `new-${++made}`;

const LOST = 'The connection was lost. Check your internet and try again.';

/**
 * The logo, cover and gallery of one listing. Files are made smaller here and
 * sent one at a time, each in its own request, once the listing exists: sync()
 * does that between the form's saves. Nothing is removed from the site before
 * the form is saved.
 */
export function usePhotos({
  initial,
  staff,
  maxGallery,
}: {
  initial: SavedImage[];
  staff: boolean;
  maxGallery: number;
}) {
  const [photos, setPhotos] = useState<Photo[]>(() =>
    initial.map((i) => ({
      key: i.id,
      kind: i.kind,
      savedId: i.id,
      url: i.url,
      name: '',
      state: 'saved',
    })),
  );
  const [note, setNote] = useState('');
  const removed = useRef<{ id: string; kind: Kind }[]>([]);
  const blobs = useRef<string[]>([]);
  // sync() runs across several renders, so it reads the latest list from here.
  const latest = useRef(photos);

  useEffect(() => () => blobs.current.forEach((u) => URL.revokeObjectURL(u)), []);

  function update(change: (list: Photo[]) => Photo[]) {
    latest.current = change(latest.current);
    setPhotos(latest.current);
  }
  const patch = (key: string, p: Partial<Photo>) =>
    update((list) => list.map((x) => (x.key === key ? { ...x, ...p } : x)));

  function add(kind: Kind, files: File[]) {
    setNote('');
    const count = latest.current.filter((p) => p.kind === 'gallery').length;
    const room = kind === 'gallery' ? maxGallery - count : 1;
    if (kind === 'gallery' && files.length > room) {
      setNote(`The gallery holds up to ${maxGallery} photos, so the rest were not added.`);
    }
    for (const file of files.slice(0, Math.max(0, room))) {
      const tooBig =
        file.size > PICKED_IMAGE_MAX_BYTES ? 'Larger than 5 MB. Choose a smaller picture.' : '';
      const current = kind !== 'gallery' && latest.current.find((p) => p.kind === kind);
      if (tooBig && current) {
        // The picture already there stays.
        patch(current.key, { error: tooBig });
        continue;
      }
      const key = nextKey();
      const photo: Photo = { key, kind, url: null, name: file.name, state: 'resizing' };
      const refuse = (error: string) => patch(key, { state: 'refused', error });
      if (current) remove(current.key);
      update((list) => [...list, photo]);
      if (tooBig) {
        refuse(tooBig);
        continue;
      }
      shrinkImage(file, kind === 'logo' ? 'logo' : 'photo').then(
        (small) => {
          const url = URL.createObjectURL(small);
          blobs.current.push(url);
          patch(key, { file: small, url, state: 'ready' });
        },
        (e) => refuse(e instanceof Error ? e.message : 'That picture could not be used.'),
      );
    }
  }

  function remove(key: string) {
    const photo = latest.current.find((p) => p.key === key);
    if (photo?.savedId) removed.current.push({ id: photo.savedId, kind: photo.kind });
    setNote('');
    update((list) => list.filter((p) => p.key !== key));
  }

  function request(listingId: string) {
    const fd = new FormData();
    fd.set('listing_id', listingId);
    fd.set('context', staff ? 'admin' : 'owner');
    return fd;
  }

  async function upload(listingId: string, photo: Photo): Promise<boolean> {
    if (!photo.file) return false;
    patch(photo.key, { state: 'uploading', error: undefined });
    const fd = request(listingId);
    fd.set('kind', photo.kind);
    fd.set('file', photo.file);
    const r = await uploadListingImage(fd).catch(() => ({ ok: false as const, error: LOST }));
    if (!r.ok) {
      patch(photo.key, { state: 'failed', error: r.error });
      return false;
    }
    // Replacing a logo or cover keeps its row, so it is no longer one to remove.
    removed.current = removed.current.filter((x) => x.id !== r.id);
    patch(photo.key, { state: 'saved', savedId: r.id, file: undefined });
    return true;
  }

  /** Sends what is new and removes what was taken off. False when something is still to do. */
  async function sync(
    listingId: string,
    progress: (done: number, total: number) => void,
  ): Promise<boolean> {
    let ok = true;
    const waiting = latest.current.filter((p) => p.state === 'ready' || p.state === 'failed');
    for (const x of [...removed.current]) {
      if (x.kind !== 'gallery' && waiting.some((p) => p.kind === x.kind)) continue;
      const fd = request(listingId);
      fd.set('id', x.id);
      const r = await removeListingImage(fd).catch(() => ({ ok: false as const, error: LOST }));
      if (r.ok) removed.current = removed.current.filter((y) => y.id !== x.id);
      else ok = false;
    }
    for (const [i, photo] of waiting.entries()) {
      progress(i + 1, waiting.length);
      if (!(await upload(listingId, photo))) ok = false;
    }
    return ok;
  }

  /** What is missing before a listing can be sent. */
  function errors(): FieldErrors {
    const has = (kind: Kind) =>
      latest.current.some((p) => p.kind === kind && p.state !== 'refused');
    return {
      ...(has('logo') ? {} : { logo: 'Add your logo.' }),
      ...(has('cover') ? {} : { cover: 'Add a cover picture.' }),
    };
  }

  const resizing = photos.some((p) => p.state === 'resizing');
  return { photos, note, maxGallery, add, remove, upload, sync, errors, resizing };
}

export type Photos = ReturnType<typeof usePhotos>;

/** The three upload fields. `listingId` is set once the listing exists, so one image can be retried alone. */
export function PhotoFields({
  photos: p,
  listingId,
}: {
  photos: Photos;
  listingId: string | null;
}) {
  const gallery = p.photos.filter((x) => x.kind === 'gallery');
  return (
    <>
      <Field name="logo" label="Logo" required group hint="Square looks best. Up to 5 MB.">
        <Single kind="logo" photos={p} listingId={listingId} />
      </Field>
      <Field
        name="cover"
        label="Cover picture"
        required
        group
        hint="Wide looks best. It fills the top of your page. Up to 5 MB."
      >
        <Single kind="cover" photos={p} listingId={listingId} />
      </Field>
      <Field
        name="gallery"
        label="Gallery"
        full
        group
        hint={`Up to ${p.maxGallery} photos, 5 MB each. ${gallery.length} of ${p.maxGallery} added.`}
      >
        {gallery.length ? (
          <ul className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4 lg:grid-cols-5">
            {gallery.map((x, i) => (
              <li key={x.key} className="min-w-0">
                <Tile photo={x} photos={p} listingId={listingId} label={`photo ${i + 1}`} />
              </li>
            ))}
          </ul>
        ) : null}
        {gallery.length < p.maxGallery ? (
          <Drop kind="gallery" photos={p} text="Add photos" />
        ) : null}
        <p role="status" className="text-error m-0 text-[13px] empty:hidden">
          {p.note}
        </p>
      </Field>
    </>
  );
}

function Single({
  kind,
  photos,
  listingId,
}: {
  kind: 'logo' | 'cover';
  photos: Photos;
  listingId: string | null;
}) {
  const current = photos.photos.find((p) => p.kind === kind);
  return current ? (
    <Tile photo={current} photos={photos} listingId={listingId} label={kind} />
  ) : (
    <Drop kind={kind} photos={photos} text={kind === 'logo' ? 'Add a logo' : 'Add a cover'} />
  );
}

/** Click or drop. The input has no name: files are sent on their own, not with the form. */
function Drop({ kind, photos, text }: { kind: Kind; photos: Photos; text: string }) {
  const [over, setOver] = useState(false);
  const invalid = !!useContext(ErrorsContext)[kind];
  const onDrop = (e: DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    setOver(false);
    const files = [...e.dataTransfer.files];
    if (!files.length) return;
    touch(e.currentTarget);
    photos.add(kind, files);
  };
  return (
    <label
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={`has-focus-visible:ring-primary-container/40 flex cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed px-3 py-6 text-center text-sm has-focus-visible:ring-2 ${
        over
          ? 'border-primary-container bg-brand-50'
          : invalid
            ? 'border-error'
            : 'border-[var(--border)] bg-[var(--surface-2)] hover:border-[var(--text-muted)]'
      }`}
    >
      <Icon name="add_circle" size={24} className="text-primary-container" />
      <span className="font-medium">{text}</span>
      <span className="text-xs text-[var(--text-muted)]">Choose a file or drop it here</span>
      <input
        type="file"
        accept={IMAGE_ACCEPT}
        multiple={kind === 'gallery'}
        aria-label={text}
        className="sr-only"
        onChange={(e) => {
          photos.add(kind, [...(e.currentTarget.files ?? [])]);
          e.currentTarget.value = '';
        }}
      />
    </label>
  );
}

function Tile({
  photo: x,
  photos,
  listingId,
  label,
}: {
  photo: Photo;
  photos: Photos;
  listingId: string | null;
  label: string;
}) {
  const shape =
    x.kind === 'logo'
      ? 'size-28 object-contain'
      : `w-full object-cover ${x.kind === 'cover' ? 'aspect-[5/2]' : 'aspect-[4/3]'}`;
  const busy = x.state === 'uploading' || x.state === 'resizing';
  const status =
    x.state === 'resizing' ? 'Preparing…' : x.state === 'uploading' ? 'Uploading…' : null;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="relative">
        {x.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- a picked file has a blob: URL, which next/image cannot load
          <img
            src={x.url}
            alt={`Your ${label}`}
            className={`rounded-lg border border-[var(--border)] bg-[var(--surface-2)] ${shape} ${busy ? 'opacity-50' : ''}`}
          />
        ) : (
          <div
            className={`flex items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-2 text-center text-xs wrap-anywhere text-[var(--text-muted)] ${shape}`}
          >
            {x.name}
          </div>
        )}
        {status ? (
          <span
            role="status"
            className="absolute inset-x-0 bottom-0 rounded-b-lg bg-black/65 py-1 text-center text-xs font-medium text-white"
          >
            {status}
          </span>
        ) : null}
      </div>
      {x.error ? (
        <p role="alert" className="text-error m-0 text-xs">
          {x.error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs font-medium">
        {x.state === 'failed' ? (
          <button
            type="button"
            className="text-primary-container underline"
            onClick={() => listingId && photos.upload(listingId, x)}
          >
            Try again
          </button>
        ) : null}
        {x.kind !== 'gallery' && !busy ? (
          <label className="text-primary-container has-focus-visible:ring-primary-container/40 cursor-pointer rounded underline has-focus-visible:ring-2">
            Replace
            <input
              type="file"
              accept={IMAGE_ACCEPT}
              className="sr-only"
              aria-label={`Replace the ${label}`}
              onChange={(e) => {
                const files = [...(e.currentTarget.files ?? [])];
                if (files.length) photos.add(x.kind, files);
              }}
            />
          </label>
        ) : null}
        {busy ? null : (
          <button
            type="button"
            aria-label={`Remove ${label}`}
            className="hover:text-error text-[var(--text-muted)] underline"
            onClick={(e) => {
              touch(e.currentTarget);
              photos.remove(x.key);
            }}
          >
            Remove
          </button>
        )}
      </div>
    </div>
  );
}
