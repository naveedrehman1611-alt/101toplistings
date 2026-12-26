import { shrinkImage } from '@/lib/image-shrink';
import { uploadBlogImage, type EditorImage } from '@/lib/blog-editor-actions';

/** Larger than any phone photo; it is made smaller here before it is sent. */
const PICKED_MAX_MB = 15;

/** Resizes and stores one picture. Throws with a message fit to show. */
export async function sendImage(file: File, alt = ''): Promise<EditorImage> {
  if (file.size > PICKED_MAX_MB * 1024 * 1024) {
    throw new Error(`${file.name} is larger than ${PICKED_MAX_MB} MB. Choose a smaller picture.`);
  }
  const small = await shrinkImage(file, 'photo');
  const fd = new FormData();
  fd.set('file', small);
  fd.set('alt', alt);
  let r: Awaited<ReturnType<typeof uploadBlogImage>>;
  try {
    r = await uploadBlogImage(fd);
  } catch {
    throw new Error('The picture could not be sent. Check your internet and try again.');
  }
  if (!r.ok) throw new Error(r.error);
  return r.image;
}

export const errorText = (e: unknown) =>
  e instanceof Error ? e.message : 'That picture could not be used.';

export type CropBox = { x: number; y: number; w: number; h: number };

/** The part of a picture inside `box` (fractions of its width and height), as a new file. */
export async function cropImage(img: HTMLImageElement, box: CropBox, name: string): Promise<File> {
  const w = Math.max(1, Math.round(box.w * img.naturalWidth));
  const h = Math.max(1, Math.round(box.h * img.naturalHeight));
  const scale = Math.min(1, 2400 / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Your browser could not crop this picture.');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    img,
    Math.round(box.x * img.naturalWidth),
    Math.round(box.y * img.naturalHeight),
    w,
    h,
    0,
    0,
    canvas.width,
    canvas.height,
  );
  // PNG keeps every pixel; the resize step that follows picks the final format.
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('Your browser could not crop this picture.');
  return new File([blob], `${name.replace(/\.[^.]*$/, '') || 'image'}.png`, { type: 'image/png' });
}
