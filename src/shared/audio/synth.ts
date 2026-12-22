// Lightweight Web Audio synth for playing notes/sequences with a soft
// envelope. A single shared AudioContext is created lazily on first use
// (after a user gesture, per browser autoplay policies).
import { semitoneToFrequency } from "@/shared/music/theory";

let ctx: AudioContext | null = null;

function getContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

export function isAudioSupported(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(
    window.AudioContext ||
      (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext,
  );
}

// Delay between scheduling a sound and hearing it (large on Bluetooth).
// Timing drills add it to expected tap times.
export function outputLatencyMs(): number {
  const audio = getContext();
  if (!audio) return 0;
  return ((audio.outputLatency || 0) + (audio.baseLatency || 0)) * 1000;
}

// Schedule a single tone at the given absolute AudioContext time.
function scheduleTone(
  audio: AudioContext,
  frequency: number,
  startAt: number,
  duration: number,
  output: AudioNode = audio.destination,
) {
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = "triangle";
  osc.frequency.value = frequency;

  const attack = 0.01;
  const release = 0.08;
  const peak = 0.18;
  gain.gain.setValueAtTime(0, startAt);
  gain.gain.linearRampToValueAtTime(peak, startAt + attack);
  gain.gain.setValueAtTime(
    peak,
    Math.max(startAt + attack, startAt + duration - release),
  );
  gain.gain.linearRampToValueAtTime(0, startAt + duration);

  osc.connect(gain).connect(output);
  osc.start(startAt);
  osc.stop(startAt + duration + 0.02);
}

// Output of the sequence being played, so it can be cut short.
let sequenceOutput: GainNode | null = null;

export function stopSequence() {
  sequenceOutput?.gain.setTargetAtTime(
    0,
    sequenceOutput.context.currentTime,
    0.015, // short fade: an instant cut would click
  );
  sequenceOutput = null;
}

// Play one note immediately.
export function playFrequency(frequency: number, duration = 0.6) {
  const audio = getContext();
  if (!audio) return;
  stopSequence();
  scheduleTone(audio, frequency, audio.currentTime, duration);
}

// Short metronome click; accented beats are higher/louder.
export function playClick(accent = false) {
  const audio = getContext();
  if (!audio) return;
  scheduleTone(audio, accent ? 1600 : 1100, audio.currentTime, 0.05);
}

export interface Tone {
  frequency: number;
  at: number; // seconds from the start
  duration: number;
}

// Play tones at given times, replacing any sequence still playing.
export function playTones(tones: Tone[]): void {
  const audio = getContext();
  if (!audio) return;
  stopSequence();
  const output = audio.createGain();
  output.connect(audio.destination);
  sequenceOutput = output;
  const start = audio.currentTime + 0.05;
  for (const { frequency, at, duration } of tones)
    scheduleTone(audio, frequency, start + at, duration, output);
}

// Play frequencies one after the other at the given tempo (notes per second).
// A list inside the list is a chord.
export function playSequence(
  frequencies: (number | number[])[],
  notesPerSecond = 2.5,
): void {
  const step = 1 / notesPerSecond;
  playTones(
    frequencies.flatMap((notes, i) =>
      [notes].flat().map((frequency) => ({
        frequency,
        at: i * step,
        duration: step * 0.9,
      })),
    ),
  );
}

// Play a melodic interval: two tones from an absolute root semitone (C4 = 0).
// Single definition shared by the ear-training and review drills so they stay
// acoustically identical.
export function playInterval(rootSemitone: number, semitones: number): void {
  playSequence(
    [rootSemitone, rootSemitone + semitones].map(semitoneToFrequency),
    2,
  );
}

// Clicks until the returned function is called. They are placed on the audio
// clock a little ahead, as page timers are too irregular to keep time.
// `settings` is read at each beat, so they can change on the way.
export function startMetronome(
  settings: () => { bpm: number; beats: number },
  onBeat: (beat: number) => void,
): () => void {
  const audio = getContext();
  if (!audio) return () => {};
  stopSequence();
  const output = audio.createGain();
  output.connect(audio.destination);
  let next = audio.currentTime + 0.1;
  let beat = 0;
  let stopped = false;
  const schedule = () => {
    // After a call or a sleep, the sound may not come back by itself.
    if (!document.hidden && audio.state !== "running") audio.resume().catch(() => {});
    // After a pause, go on from now.
    if (next < audio.currentTime) next = audio.currentTime + 0.05;
    // Timers only run once a second in a hidden page.
    const until = audio.currentTime + (document.hidden ? 1.5 : 0.2);
    while (next < until) {
      const { bpm, beats } = settings();
      const current = beat < beats ? beat : 0;
      scheduleTone(audio, current === 0 ? 1600 : 1100, next, 0.05, output);
      window.setTimeout(
        () => !stopped && onBeat(current),
        (next - audio.currentTime) * 1000 + outputLatencyMs(),
      );
      next += 60 / bpm;
      beat = current + 1;
    }
  };
  schedule();
  const timer = window.setInterval(schedule, 50);
  document.addEventListener("visibilitychange", schedule);
  return () => {
    stopped = true;
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", schedule);
    output.disconnect();
  };
}
