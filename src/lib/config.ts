/**
 * Reno Ready — central configuration
 *
 * Single source of truth for admin email + lead-notification destination.
 * Used by:
 *   - src/proxy.ts         (gates /admin)
 *   - app/admin/page.tsx   (verifies session email)
 *   - app/actions/contact.ts (Resend destination fallback)
 *
 * The runtime ALWAYS prefers the env var if set; the literal fallback below
 * is only used during local dev / first deploy before env config is in place.
 *
 * ⚠️  REPLACE the hardcoded fallback with your real Gmail before going live.
 */

const ADMIN_EMAIL_FALLBACK = "braidenboone77@gmail.com";

/** Email of the single user permitted to view /admin */
export const ADMIN_EMAIL: string =
  process.env.ADMIN_EMAIL?.trim() || ADMIN_EMAIL_FALLBACK;

/**
 * Braiden's own accounts: the admin, plus any email containing "braidenboone"
 * (his test accounts). Left out of every admin number, report and reminder
 * email. Admin access stays ADMIN_EMAIL only.
 */
export const OWN_EMAIL_MARK = "braidenboone";
export const isOwnEmail = (email: string | null | undefined): boolean => {
  const e = email?.trim().toLowerCase();
  return !!e && (e === ADMIN_EMAIL.toLowerCase() || e.includes(OWN_EMAIL_MARK));
};

/** Where Resend lead-notification emails are delivered (defaults to ADMIN_EMAIL) */
export const LEAD_NOTIFICATION_DESTINATION: string =
  process.env.CONTACT_EMAIL_DESTINATION?.trim() || ADMIN_EMAIL;

/** The contact address shown to customers (Terms, Privacy, Pricing, payment pages) */
export const CONTACT_EMAIL = "braiden@renoready.com.au";

/** Verified Resend sender. Defaults to Resend's onboarding domain if unset. */
export const RESEND_FROM: string =
  process.env.RESEND_FROM_EMAIL?.trim() || "Reno Ready <onboarding@resend.dev>";
