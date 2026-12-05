/**
 * Meta (Facebook / Instagram) Pixel events, so Meta can tell which ads lead to
 * people designing, previewing and paying, and show the ads to more people
 * like them. The script is loaded by src/components/layout/MetaPixel.tsx, and
 * only when NEXT_PUBLIC_META_PIXEL_ID is set; until then this does nothing.
 *
 * Standard events used:
 *   ViewContent        opened a room's design tool
 *   CustomizeProduct   added a photo
 *   Lead               got an AI preview
 *   InitiateCheckout   started checkout
 *   Purchase           paid (on return from Stripe)
 */

type Fbq = ((...args: unknown[]) => void) & { queue?: unknown[]; loaded?: boolean; version?: string; callMethod?: (...a: unknown[]) => void; push?: unknown };

declare global {
  interface Window { fbq?: Fbq; _fbq?: Fbq }
}

export function pixel(event: string, params?: Record<string, unknown>): void {
  if (typeof window === "undefined" || !window.fbq) return;
  try { window.fbq("track", event, params ?? {}); } catch { /* never break the page */ }
}
