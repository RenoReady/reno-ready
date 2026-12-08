// Soundtrack for the "Add to home screen" video: calm music (76 BPM, F major)
// plus taps, swooshes, a pop and chimes timed to index.html. Writes audio.wav.
// ANDROID=1: the Android version (android.html): no list-scroll swoosh, writes android-audio.wav.
const ANDROID = !!process.env.ANDROID;
const fs = require("fs");
const SR = 48000, DUR = 26, N = SR * DUR;
const L = new Float32Array(N), R = new Float32Array(N);
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
let seed = 7; const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
const put = (i, l, r) => { if (i >= 0 && i < N) { L[i] += l; R[i] += r; } };

// ── music ───────────────────────────────────────────────
const BPM = 76, BEAT = 60 / BPM, BAR = BEAT * 4;
const CHORDS = [[53, 57, 60, 64], [57, 60, 64, 67], [50, 53, 57, 60], [46, 50, 53, 57]]; // Fmaj7 Am7 Dm7 Bbmaj7
function pad(notes, t0, t1, lvl) {
  notes.forEach((m, k) => {
    const f = mtof(m), pan = k % 2 ? .3 : -.3;
    for (let i = Math.floor(t0 * SR); i < Math.min(N, (t1 + .8) * SR); i++) {
      const t = i / SR - t0, env = Math.min(1, t / .9) * (i / SR > t1 ? Math.max(0, 1 - (i / SR - t1) / .8) : 1);
      const v = lvl * env * (Math.sin(2 * Math.PI * f * t) * .6 + Math.sin(2 * Math.PI * f * 1.003 * t) * .4);
      put(i, v * (1 - pan), v * (1 + pan));
    }
  });
}
function pluck(m, t0, lvl, pan = 0) {
  const f = mtof(m);
  for (let i = Math.floor(t0 * SR); i < Math.min(N, (t0 + 1.6) * SR); i++) {
    const t = i / SR - t0, env = Math.exp(-t * 3.2) * Math.min(1, t / .004);
    const v = lvl * env * (Math.sin(2 * Math.PI * f * t) + .35 * Math.sin(4 * Math.PI * f * t) * Math.exp(-t * 6));
    put(i, v * (1 - pan), v * (1 + pan));
  }
}
function bass(m, t0, len, lvl) {
  const f = mtof(m);
  for (let i = Math.floor(t0 * SR); i < Math.min(N, (t0 + len) * SR); i++) {
    const t = i / SR - t0, env = Math.min(1, t / .02) * Math.exp(-t * 1.2);
    const v = lvl * env * Math.sin(2 * Math.PI * f * t); put(i, v, v);
  }
}
function softKick(t0, lvl) {
  for (let i = Math.floor(t0 * SR); i < Math.min(N, (t0 + .35) * SR); i++) {
    const t = i / SR - t0, f = 50 + 70 * Math.exp(-t * 30), v = lvl * Math.exp(-t * 11) * Math.sin(2 * Math.PI * f * t); put(i, v, v);
  }
}
const ARP = [0, 2, 1, 3, 2, 1, 3, 1];
for (let bar = 0; bar * BAR < DUR; bar++) {
  const t = bar * BAR, ch = CHORDS[bar % 4];
  pad(ch, t, t + BAR, .022);
  bass(ch[0] - 12, t, BAR * .95, .07);
  if (bar >= 1 && t < 23) {                      // the plucks and the soft beat join after the intro and stop for the end card
    for (let e = 0; e < 8; e++) pluck(ch[ARP[e]] + 12, t + e * BEAT / 2, .028, e % 2 ? .25 : -.25);
    softKick(t, .16); softKick(t + 2 * BEAT, .11);
  }
}

// ── sound effects ───────────────────────────────────────
function tap(t0) {          // a short, soft glass tap
  for (let i = Math.floor(t0 * SR); i < Math.min(N, (t0 + .09) * SR); i++) {
    const t = i / SR - t0, env = Math.exp(-t * 70);
    const v = env * (.32 * Math.sin(2 * Math.PI * 2400 * t) + .2 * Math.sin(2 * Math.PI * 1200 * t) + .1 * rnd() * Math.exp(-t * 200));
    put(i, v, v);
  }
}
function swoosh(t0, len, lvl, dir = 1) {   // filtered noise that swells and fades, panning across
  let lp = 0;
  for (let i = Math.floor(t0 * SR); i < Math.min(N, (t0 + len) * SR); i++) {
    const t = (i / SR - t0) / len, env = Math.sin(Math.PI * t) ** 2;
    const a = .02 + .18 * env; lp += a * (rnd() - lp);
    const pan = dir * (t * 2 - 1) * .6, v = lvl * env * lp * 3;
    put(i, v * (1 - pan), v * (1 + pan));
  }
}
function pop(t0) {
  for (let i = Math.floor(t0 * SR); i < Math.min(N, (t0 + .25) * SR); i++) {
    const t = i / SR - t0, f = 380 + 900 * (1 - Math.exp(-t * 40)), v = .28 * Math.exp(-t * 18) * Math.sin(2 * Math.PI * f * t); put(i, v, v);
  }
}
function chime(t0, notes, lvl) {
  notes.forEach((m, k) => {
    const f = mtof(m), s = t0 + k * .14;
    for (let i = Math.floor(s * SR); i < Math.min(N, (s + 2.2) * SR); i++) {
      const t = i / SR - s, env = Math.exp(-t * 2.4) * Math.min(1, t / .003);
      const v = lvl * env * (Math.sin(2 * Math.PI * f * t) + .25 * Math.sin(2 * Math.PI * f * 2.76 * t) * Math.exp(-t * 5));
      put(i, v, v);
    }
  });
}
chime(0.25, [77, 81, 84], .09);           // intro: F A C
[6.6, 12.3, 16.7, 20.4].forEach(tap);      // the four taps
swoosh(6.85, .8, .5, 1);                  // share sheet up
if (!ANDROID) swoosh(9.0, 1.4, .18, -1);  // scrolling the share list (iPhone only)
swoosh(12.95, .75, .45, -1);              // Add to Home Screen page slides in
swoosh(17.2, .9, .4, 1);                  // to the home screen
pop(18.12);                               // icon appears
swoosh(20.55, .6, .45, 1);                // app opens
chime(23.5, [72, 76, 79, 84], .08);        // end card: C E G C

// ── master: fades, gentle limit, write 16-bit WAV ───────
let peak = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR, g = Math.min(1, t / .4) * Math.min(1, (DUR - t) / 1.6);
  L[i] = Math.tanh(L[i] * g * 1.2); R[i] = Math.tanh(R[i] * g * 1.2);
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const norm = .89 / peak, buf = Buffer.alloc(44 + N * 4);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28);
buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(L[i] * norm * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(R[i] * norm * 32767), 46 + i * 4); }
fs.writeFileSync(__dirname + (ANDROID ? "/android-audio.wav" : "/audio.wav"), buf);
console.log("audio.wav written, peak normalised from", peak.toFixed(3));
