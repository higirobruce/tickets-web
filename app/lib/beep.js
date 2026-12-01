/**
 * Short tones for the gate, so staff can scan without watching the screen. One note is an admission,
 * two the same ticket again, a long low one anything refused. Browsers only allow sound after a touch.
 */
let context = null;

export function enableSound() {
  try {
    context ||= new (window.AudioContext || window.webkitAudioContext)();
    context.resume?.();
  } catch {
    context = null;
  }
}

const TONES = { ok: [[880, 0.12]], warn: [[660, 0.1], [660, 0.1]], bad: [[220, 0.4]] };

export function beep(kind) {
  if (!context || context.state === "closed") return;
  let at = context.currentTime;
  for (const [frequency, seconds] of TONES[kind] || TONES.bad) {
    const tone = context.createOscillator();
    const volume = context.createGain();
    tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.2, at);
    volume.gain.exponentialRampToValueAtTime(0.001, at + seconds);
    tone.connect(volume).connect(context.destination);
    tone.start(at);
    tone.stop(at + seconds);
    at += seconds + 0.08;
  }
}
