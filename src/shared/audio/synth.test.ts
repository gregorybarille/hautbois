// @vitest-environment jsdom
import { expect, test, vi } from "vitest";

const fades: number[] = [];

class FakeAudioContext {
  state = "running";
  currentTime = 0;
  destination = {};
  createOscillator = () => ({
    frequency: {},
    connect: (next: unknown) => next,
    start() {},
    stop() {},
  });
  createGain = () => ({
    context: this,
    gain: {
      setValueAtTime() {},
      linearRampToValueAtTime() {},
      setTargetAtTime: (value: number) => fades.push(value),
    },
    connect: (next: unknown) => next,
  });
}

test("a new sequence or note silences the sequence still playing", async () => {
  vi.stubGlobal("AudioContext", FakeAudioContext);
  const { playFrequency, playSequence } = await import("./synth");
  playSequence([440, 550]);
  expect(fades).toEqual([]);
  playSequence([440, 550]);
  expect(fades).toEqual([0]);
  playFrequency(440);
  expect(fades).toEqual([0, 0]);
  playFrequency(440);
  expect(fades).toEqual([0, 0]);
});
