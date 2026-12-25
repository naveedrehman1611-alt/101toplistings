/**
 * Size rules for listing logos and photos, shared by the browser (which shrinks
 * a picked file before it is sent) and the server (which enforces the same caps
 * whatever the browser did). No imports, so both sides can use it.
 *
 * Why these numbers:
 * - Each image travels in a request of its own, so a full set of twelve never
 *   meets the host's limit on the size of one request.
 * - A logo is never shown larger than a few hundred pixels, and a photo never
 *   wider than the 1600px the listing hero and lightbox need, so anything
 *   bigger is bytes stored, and fetched by the image optimiser, for nothing.
 * - Files are re-encoded in the browser at fixed sizes and qualities, so the
 *   same picture always comes out the same size.
 */

/** Largest file a person may pick; it is made smaller before it is sent. */
export const PICKED_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** Hard per-file cap for listing images as they are sent and stored. */
export const LISTING_IMAGE_MAX_BYTES = 1024 * 1024;

/** Longest edge, in pixels, a logo is scaled down to. */
export const LOGO_MAX_EDGE = 512;

/** Longest edge, in pixels, a listing photo is scaled down to. */
export const PHOTO_MAX_EDGE = 1600;

/** Gallery size an owner may keep from the dashboard. */
export const OWNER_MAX_GALLERY = 10;

/** Gallery size staff may build from the admin: room for a good gallery, not a full bucket. */
export const STAFF_MAX_GALLERY = 20;
