/** The anonymous visitor cookie behind the admin journey funnel (set in src/proxy.ts, read in src/lib/funnel.ts) */
export const VISITOR_COOKIE = "rr_vid";
export const VISITOR_MAX_AGE = 60 * 60 * 24 * 365;
/** The same random id, readable by the page, so Clarity recordings can be matched to the admin's preview pages */
export const CLARITY_ID_COOKIE = "rr_cid";
