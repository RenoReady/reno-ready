/**
 * Clarity custom tags: label each recorded session with how far the visitor got,
 * so recordings can be filtered in Clarity (Filters → Custom tags), e.g.
 * reached = "own photo" but not "got preview".
 *
 *   reached   every step they got to this visit ("used sample", "own photo",
 *             "got preview", "saw sign-in", "asked for a quote"…)
 *   room, photo, style, feedback   the latest value of each
 *
 * Tags are kept in sessionStorage and sent again when Clarity starts, so a step
 * reached before Clarity loaded still lands on the recording. Never throws.
 * Clarity only runs on the live site, so this does nothing anywhere else.
 */

const KEY = "rr_ctags";

interface Tags { reached: string[]; values: Record<string, string> }

function read(): Tags {
  try { return { reached: [], values: {}, ...JSON.parse(sessionStorage.getItem(KEY) ?? "{}") }; }
  catch { return { reached: [], values: {} }; }
}
function write(t: Tags) { try { sessionStorage.setItem(KEY, JSON.stringify(t)); } catch { /* storage blocked */ } }
function send(t: Tags) {
  const c = typeof window !== "undefined" ? window.clarity : undefined;
  if (!c) return;
  try {
    if (t.reached.length) c("set", "reached", t.reached);
    for (const [k, v] of Object.entries(t.values)) c("set", k, v);
  } catch { /* never break the page */ }
}

/** Marks a step reached this visit */
export function clarityReached(step: string): void {
  if (typeof window === "undefined") return;
  const t = read();
  if (!t.reached.includes(step)) { t.reached.push(step); write(t); }
  send(t);
}

/** Sets one value tag (the latest wins), e.g. clarityValue("style", "Warm Minimalist") */
export function clarityValue(key: string, value: string | null | undefined): void {
  if (typeof window === "undefined" || !value) return;
  const t = read();
  t.values[key] = value.slice(0, 80);
  write(t);
  send(t);
}

/** When Clarity starts: who this is (the site's random visitor id, nothing personal) and the tags so far */
export function clarityStart(): void {
  const c = window.clarity;
  if (!c) return;
  const vid = document.cookie.match(/(?:^|;\s*)rr_cid=([^;]+)/)?.[1];
  try { if (vid) c("identify", decodeURIComponent(vid)); } catch { /* ignore */ }
  send(read());
}

/** Which tags a funnel step adds (see track()) */
export function clarityForStep(step: string, data: { room?: string | null; detail?: string | null }): void {
  const d = data.detail ?? "";
  switch (step) {
    case "room":          clarityReached("opened tool"); clarityValue("room", data.room); break;
    case "photo":         clarityReached(d === "sample" ? "used sample" : d === "from phone" ? "photo from phone" : "own photo"); clarityValue("photo", d || "own photo"); break;
    case "effort":        clarityValue("effort", d); break;
    case "style":         clarityReached("chose style"); clarityValue("style", d); break;
    case "generate":      clarityReached(d === "sample example" ? "saw sample result" : "clicked generate"); break;
    case "sample_next":   clarityReached(`sample next: ${d}`); break;
    case "signin_shown":  clarityReached("saw sign-in"); break;
    case "paywall":       clarityReached("saw upgrade offer"); break;
    case "checkout":      clarityReached("started checkout"); break;
    case "feedback":      clarityValue("feedback", d.split(":")[0]); break;
    case "partner_share": clarityReached("shared with partner"); break;
    case "stopped_why":   clarityReached("said why they stopped"); break;
    case "quiz": {
      // "plan: Renovating soon" → tag plan = Renovating soon; "finished questions" / "skipped at…" → reached
      const m = /^(plan|start|budget): (.+)$/.exec(d);
      if (m) clarityValue(m[1], m[2]);
      else clarityReached(d.startsWith("skipped") ? "skipped questions" : d.startsWith("went to an example") ? "went to an example" : "answered questions");
      break;
    }
  }
}
