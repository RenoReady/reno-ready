/**
 * In-app browsers (Facebook, Instagram, Messenger, TikTok…): people tapping
 * an ad land in the app's built-in browser, where Google refuses to sign
 * anyone in ("Access blocked: disallowed_useragent"). The sign-in pop-up uses
 * this to send them to their real browser first.
 */

export interface InAppBrowser {
  /** the app's name, for the message */
  app: string;
  android: boolean;
}

const APPS: [RegExp, string][] = [
  [/Instagram/i, "Instagram"],
  [/FBAN\/Messenger|MessengerForiOS|Orca-Android/i, "Messenger"],
  [/FBAN|FBAV|FB_IAB|FBIOS|FB4A/i, "Facebook"],
  [/musical_ly|BytedanceWebview|TikTok/i, "TikTok"],
  [/Snapchat/i, "Snapchat"],
  [/LinkedInApp/i, "LinkedIn"],
  [/Pinterest/i, "Pinterest"],
  [/Line\//i, "LINE"],
];

export function inAppBrowser(ua: string): InAppBrowser | null {
  const hit = APPS.find(([re]) => re.test(ua));
  return hit ? { app: hit[1], android: /Android/i.test(ua) } : null;
}

/** Android: a link that opens this page in Chrome (falls back to the page itself) */
export function chromeIntentUrl(href: string): string {
  const u = new URL(href);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(href)};end`;
}
