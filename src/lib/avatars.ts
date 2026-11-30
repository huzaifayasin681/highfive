import { createHash } from "node:crypto";

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

export const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2MB

/** Short deterministic hash for cache-busting `/api/avatar/[id]?v=...`. */
function shortHash(input: string): string {
  return createHash("sha256").update(input).digest("hex").slice(0, 10);
}

/**
 * Extracts a Google Drive file ID from common share/view URLs so we can
 * convert them to a direct thumbnail URL.
 */
export function extractGoogleDriveId(url: string): string | null {
  const fileMatch = url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (fileMatch) return fileMatch[1];
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes("drive.google.com")) {
      return parsed.searchParams.get("id");
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Checks whether an external URL is a known broken host or an HTML webpage
 * viewer link rather than a direct image file.
 * Returns a user-facing reason string if rejected, or `null` if acceptable.
 */
export function getBrokenImageUrlReason(rawUrl: string): string | null {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith("data:image/")) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return "Enter a valid image URL or upload a photo file instead.";
  }

  const host = parsed.hostname.toLowerCase();

  if (host === "cdn.phototourl.com" || host.endsWith(".phototourl.com") || host === "phototourl.com") {
    return "phototourl.com blocks external image loading. Please upload your photo directly using the file picker.";
  }
  if (host === "photos.app.goo.gl" || host === "photos.google.com") {
    return "Google Photos share links are webpages, not direct images. Please upload your photo directly instead.";
  }
  if (host === "ibb.co" || host === "www.ibb.co") {
    return "This is an ImgBB webpage link, not a direct image. Please upload your photo directly instead.";
  }
  if (host === "kommodo.ai" || host === "www.kommodo.ai") {
    return "Kommodo links are webpages, not direct images. Please upload your photo directly instead.";
  }
  if (host === "www.high5tutors.com" || host === "high5tutors.com") {
    if (!parsed.pathname.startsWith("/api/avatar/")) {
      return "Please upload your photo file instead of pasting a website page link.";
    }
  }
  if (host === "drive.google.com") {
    // Allow automatic conversion at display time for existing DB records,
    // but guide users to upload directly when editing their profile.
    return "Google Drive links often require sign-in and fail to load. Please upload your photo directly using the file picker.";
  }

  return null;
}

/**
 * Resolves a teacher's stored `photoUrl` / `user.image` into a browser-safe
 * `<img src>` URL:
 *  - `data:image/...` -> `/api/avatar/{userId}?v={hash}` (avoids bloating SSR HTML)
 *  - Known broken/HTML-page URLs -> skipped (falls back cleanly to initials)
 *  - Public Google Drive share links -> `drive.google.com/thumbnail?id=...`
 *  - Otherwise returns `photoUrl`, then `userImage`, or `""` for initials fallback.
 */
export function resolveAvatarUrl(
  userId: string,
  photoUrl?: string | null,
  userImage?: string | null
): string {
  const candidates = [photoUrl, userImage];

  for (const raw of candidates) {
    const val = raw?.trim();
    if (!val) continue;

    if (val.startsWith("data:image/")) {
      return `/api/avatar/${userId}?v=${shortHash(val)}`;
    }

    // Try converting existing Google Drive file URLs into direct thumbnails.
    const driveId = extractGoogleDriveId(val);
    if (driveId) {
      return `https://drive.google.com/thumbnail?id=${driveId}&sz=w400`;
    }

    // Skip known broken hosts / HTML share pages so browsers don't fire 403/HTML requests.
    if (getBrokenImageUrlReason(val)) {
      continue;
    }

    if (val.startsWith("https://") || val.startsWith("http://") || val.startsWith("/")) {
      return val;
    }
  }

  return "";
}
