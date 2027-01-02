'use client';

import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { IMAGE_ACCEPT } from '@/lib/image-shrink';
import { listBlogImages, type EditorImage } from '@/lib/blog-editor-actions';
import { Dialog } from '../dialog';
import { btn, inputCls } from '../kit';
import { cropImage, errorText, type CropBox } from './images';

/** A new file still to be stored, or a picture already in the library. */
export type PickedImage = { file: File } | { image: EditorImage };

const WHOLE: CropBox = { x: 0, y: 0, w: 1, h: 1 };
const SHAPES = [
  { label: 'Whole picture', ratio: null },
  { label: 'Wide 16:9', ratio: 16 / 9 },
  { label: 'Share 1.91:1', ratio: 1.91 },
  { label: '4:3', ratio: 4 / 3 },
  { label: 'Square', ratio: 1 },
];

/**
 * Chooses a picture: a new file, cropped on the way in if wanted, or one from
 * the media library. With `crop` it opens straight on cropping that picture.
 */
export function ImageDialog({
  title,
  crop,
  shape,
  onDone,
  onCancel,
}: {
  title: string;
  crop?: { url: string; name: string };
  /** The shape cropping starts from, such as 1.91 for a share image. */
  shape?: number;
  onDone: (picked: PickedImage) => void;
  onCancel: () => void;
}) {
  const [tab, setTab] = useState<'upload' | 'library'>('upload');
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [box, setBox] = useState<CropBox>(WHOLE);
  const [ratio, setRatio] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const img = useRef<HTMLImageElement>(null);

  // Drawn from a blob so the canvas may be read back, whatever server it came from.
  const cropUrl = crop?.url;
  useEffect(() => {
    if (!cropUrl) return;
    let made = '';
    let gone = false;
    fetch(cropUrl)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error())))
      .then((b) => {
        if (gone) return;
        made = URL.createObjectURL(b);
        setUrl(made);
      })
      .catch(() => setError('That picture could not be loaded. Try again.'));
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [cropUrl]);

  function choose(f: File | undefined) {
    if (!f) return;
    if (!IMAGE_ACCEPT.split(',').includes(f.type)) {
      setError('Only JPEG, PNG, WebP, GIF or AVIF images can be used.');
      return;
    }
    setError('');
    setFile(f);
    setUrl(URL.createObjectURL(f));
  }

  function fit(r: number | null) {
    setRatio(r);
    const el = img.current;
    if (!r || !el) {
      setBox(WHOLE);
      return;
    }
    const own = el.naturalWidth / el.naturalHeight;
    const w = Math.min(1, r / own);
    const h = Math.min(1, own / r);
    setBox({ x: (1 - w) / 2, y: (1 - h) / 2, w, h });
  }

  async function use() {
    const whole = box.w > 0.999 && box.h > 0.999;
    try {
      if (file && whole) onDone({ file });
      else if (img.current) {
        onDone({ file: await cropImage(img.current, box, file?.name ?? crop?.name ?? 'image') });
      }
    } catch (e) {
      setError(errorText(e));
    }
  }

  const cropping = Boolean(url);
  return (
    <Dialog
      title={title}
      width={720}
      onCancel={onCancel}
      footer={
        <>
          <button type="button" className={btn.secondary} onClick={onCancel}>
            Cancel
          </button>
          {cropping ? (
            <button
              type="button"
              className={btn.primary}
              disabled={Boolean(crop) && box.w > 0.999 && box.h > 0.999}
              onClick={use}
            >
              {crop ? 'Crop' : 'Use this picture'}
            </button>
          ) : null}
        </>
      }
    >
      {cropping && url ? (
        <>
          <div className="flex flex-wrap gap-2">
            {SHAPES.map((s) => (
              <button
                key={s.label}
                type="button"
                aria-pressed={ratio === s.ratio}
                onClick={() => fit(s.ratio)}
                className="cursor-pointer rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[13px] aria-pressed:border-[#0C8226] aria-pressed:bg-[#E7F5EA] aria-pressed:font-semibold"
              >
                {s.label}
              </button>
            ))}
          </div>
          <CropArea
            url={url}
            box={box}
            ratio={ratio}
            onChange={setBox}
            imgRef={img}
            onReady={() => {
              if (shape && !crop) fit(shape);
            }}
            onBroken={() => {
              setError('That file is not a readable image.');
              setUrl(null);
              setFile(null);
            }}
          />
          <p className="text-[12.5px] text-[#64748B]">
            Drag the frame to move it, or its corners to change its size.
          </p>
        </>
      ) : crop ? (
        <p className="text-sm">{error ? '' : 'Loading the picture…'}</p>
      ) : (
        <>
          <div role="tablist" className="flex gap-2">
            {(['upload', 'library'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                onClick={() => setTab(t)}
                className="cursor-pointer rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-[13px] aria-selected:border-[#0C8226] aria-selected:bg-[#E7F5EA] aria-selected:font-semibold"
              >
                {t === 'upload' ? 'New picture' : 'Media library'}
              </button>
            ))}
          </div>
          {tab === 'upload' ? (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                choose(e.dataTransfer.files[0]);
              }}
              className={`grid cursor-pointer place-items-center rounded-lg border-2 border-dashed px-4 py-12 text-center text-sm focus-within:border-[#1884E7] ${
                over ? 'border-[#0C8226] bg-[#E7F5EA]' : 'border-[#CBD5E1]'
              }`}
            >
              <b className="font-semibold">Choose a picture or drop it here</b>
              <span className="mt-1 text-[12.5px] text-[#64748B]">
                JPEG, PNG, WebP, GIF or AVIF, up to 15 MB. It is made smaller for you.
              </span>
              <input
                type="file"
                accept={IMAGE_ACCEPT}
                className="sr-only"
                onChange={(e) => choose(e.target.files?.[0])}
              />
            </label>
          ) : (
            <Library onPick={(image) => onDone({ image })} />
          )}
        </>
      )}
      {error ? (
        <p role="alert" className="text-[13px] font-semibold text-[#B91C1C]">
          {error}
        </p>
      ) : null}
    </Dialog>
  );
}

function Library({ onPick }: { onPick: (image: EditorImage) => void }) {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  const [images, setImages] = useState<EditorImage[]>([]);
  const [more, setMore] = useState(false);
  const [state, setState] = useState<'loading' | 'ready' | string>('loading');

  useEffect(() => {
    let current = true;
    const t = setTimeout(
      () => {
        listBlogImages(q, page).then(
          (r) => {
            if (!current) return;
            if (!r.ok) return setState(r.error);
            setImages((old) => (page ? [...old, ...r.images] : r.images));
            setMore(r.more);
            setState('ready');
          },
          () => current && setState('The library could not be loaded. Try again.'),
        );
      },
      page ? 0 : 250,
    );
    return () => {
      current = false;
      clearTimeout(t);
    };
  }, [q, page]);

  return (
    <>
      <input
        value={q}
        onChange={(e) => {
          setPage(0);
          setQ(e.target.value);
        }}
        aria-label="Search by alt text"
        placeholder="Search by alt text"
        className={inputCls}
      />
      {images.length ? (
        <div className="grid max-h-[46vh] grid-cols-3 gap-2.5 overflow-y-auto sm:grid-cols-4">
          {images.map((i) => (
            <button
              key={i.id}
              type="button"
              onClick={() => onPick(i)}
              aria-label={i.alt || i.path.split('/').pop()}
              title={i.alt || undefined}
              className="cursor-pointer overflow-hidden rounded-lg border-2 border-[#E2E8F0] bg-[#F1F5F9] p-0 hover:border-[#1884E7] focus-visible:border-[#1884E7]"
            >
              {/* A plain img: thumbnails in the admin need no optimising. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={i.url} alt="" loading="lazy" className="aspect-[4/3] w-full object-cover" />
            </button>
          ))}
        </div>
      ) : (
        <p className="py-6 text-center text-[13px] text-[#64748B]">
          {state === 'loading' ? 'Loading…' : state === 'ready' ? 'No pictures found.' : state}
        </p>
      )}
      {more ? (
        <button type="button" className={btn.secondary} onClick={() => setPage((p) => p + 1)}>
          Show more
        </button>
      ) : null}
    </>
  );
}

const CORNERS = [
  { x: 0, y: 0, cursor: 'nwse-resize' },
  { x: 1, y: 0, cursor: 'nesw-resize' },
  { x: 0, y: 1, cursor: 'nesw-resize' },
  { x: 1, y: 1, cursor: 'nwse-resize' },
];
const MIN = 0.05;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function CropArea({
  url,
  box,
  ratio,
  onChange,
  imgRef,
  onReady,
  onBroken,
}: {
  url: string;
  box: CropBox;
  ratio: number | null;
  onChange: (b: CropBox) => void;
  imgRef: React.RefObject<HTMLImageElement | null>;
  onReady: () => void;
  onBroken: () => void;
}) {
  const area = useRef<HTMLDivElement>(null);
  const drag = useRef<null | { px: number; py: number; from: CropBox; corner: number | null }>(
    null,
  );

  function start(e: PointerEvent, corner: number | null) {
    e.preventDefault();
    e.stopPropagation();
    area.current?.setPointerCapture(e.pointerId);
    drag.current = { px: e.clientX, py: e.clientY, from: box, corner };
  }

  function move(e: PointerEvent) {
    const d = drag.current;
    const rect = area.current?.getBoundingClientRect();
    if (!d || !rect) return;
    const dx = (e.clientX - d.px) / rect.width;
    const dy = (e.clientY - d.py) / rect.height;
    const f = d.from;
    if (d.corner === null) {
      onChange({ ...f, x: clamp(f.x + dx, 0, 1 - f.w), y: clamp(f.y + dy, 0, 1 - f.h) });
      return;
    }
    const c = CORNERS[d.corner];
    // The opposite corner stays where it is.
    const ax = c.x ? f.x : f.x + f.w;
    const ay = c.y ? f.y : f.y + f.h;
    const maxW = c.x ? 1 - ax : ax;
    const maxH = c.y ? 1 - ay : ay;
    let w = clamp(f.w + (c.x ? dx : -dx), MIN, maxW);
    let h = clamp(f.h + (c.y ? dy : -dy), MIN, maxH);
    if (ratio) {
      // Fractions of the picture's own sides, so its shape comes into it.
      const k = rect.width / rect.height / ratio;
      w = Math.min(w, maxH / k);
      h = w * k;
    }
    onChange({ x: c.x ? ax : ax - w, y: c.y ? ay : ay - h, w, h });
  }

  return (
    <div className="grid place-items-center rounded-lg bg-[#F1F5F9] p-3">
      <div
        ref={area}
        onPointerMove={move}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        className="relative touch-none overflow-hidden select-none"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={imgRef}
          src={url}
          alt="The picture to crop"
          draggable={false}
          onLoad={onReady}
          onError={onBroken}
          className="block max-h-[46vh] max-w-full"
        />
        <div
          data-crop-box
          onPointerDown={(e) => start(e, null)}
          style={{
            left: `${box.x * 100}%`,
            top: `${box.y * 100}%`,
            width: `${box.w * 100}%`,
            height: `${box.h * 100}%`,
          }}
          className="absolute cursor-move border-2 border-white shadow-[0_0_0_9999px_rgba(6,35,71,.55)]"
        >
          {CORNERS.map((c, i) => (
            <span
              key={i}
              data-corner={i}
              onPointerDown={(e) => start(e, i)}
              style={{
                left: c.x ? undefined : 0,
                right: c.x ? 0 : undefined,
                top: c.y ? undefined : 0,
                bottom: c.y ? 0 : undefined,
                cursor: c.cursor,
              }}
              className="absolute size-5 border-2 border-[#0C8226] bg-white"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
