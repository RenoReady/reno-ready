/**
 * Confetti falling from the top of the screen when a result is revealed
 * (their own preview, or a sample's result), to make the moment feel like a win.
 *
 * - Own-photo preview: every time (it's rare and it's the big moment).
 * - Quote request sent: every time.
 * - Sample result: the first one this visit only, so trying styles doesn't rain confetti.
 * - Skipped for people who've asked their device for reduced motion. Never throws.
 */

const COLOURS = ["#D27D5E", "#E9A88E", "#2C3E50", "#F4C95D", "#FFFFFF", "#8FB9A8"];

export async function celebrate(kind: "preview" | "sample" | "sent"): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    if (kind === "sample") {
      if (sessionStorage.getItem("rr_confetti_sample")) return;
      sessionStorage.setItem("rr_confetti_sample", "1");
    }
  } catch { /* storage blocked: celebrate anyway */ }
  try {
    const confetti = (await import("canvas-confetti")).default;
    const fire = (x: number, delay: number) => setTimeout(() => confetti({
      particleCount: 70, angle: 270, spread: 90, startVelocity: 25, gravity: 0.9, ticks: 260, scalar: 0.9,
      origin: { x, y: -0.05 }, colors: COLOURS, zIndex: 400, disableForReducedMotion: true,
    }), delay);
    fire(0.2, 0); fire(0.5, 120); fire(0.8, 240); fire(0.35, 420); fire(0.65, 560);
  } catch { /* confetti is a nice-to-have */ }
}
