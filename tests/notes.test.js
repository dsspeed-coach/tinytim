const test = require("node:test");
const assert = require("node:assert");
const { noteName, parseTune, createMatcher, detectPitch, createListener } = require("../notes.js");

const run = (tune, notes) => {
  const m = createMatcher(parseTune(tune));
  return notes.map((n) => m.play(n));
};
const RATE = 48000;
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
// Piano-like tones: overtones plus decay, each note overlapping the previous one.
function piano(notes, gap = 0.5) {
  const out = new Float32Array(Math.ceil((notes.length * gap + 0.5) * RATE));
  notes.forEach((midi, k) => {
    const start = Math.round(k * gap * RATE);
    for (let i = 0; i < 0.55 * RATE && start + i < out.length; i++) {
      const t = i / RATE, w = 2 * Math.PI * hz(midi) * t;
      const release = t > 0.45 ? Math.exp(-(t - 0.45) * 60) : 1;
      out[start + i] += 0.2 * Math.exp(-3 * t) * release *
        (Math.sin(w) + 0.5 * Math.sin(2 * w) + 0.25 * Math.sin(3 * w));
    }
  });
  return out;
}
function listen(samples) {
  const heard = [], hear = createListener((n) => heard.push(n));
  for (let i = 0; i + 4096 <= samples.length; i += 0.04 * RATE) hear(samples.subarray(i, i + 4096), RATE);
  return heard;
}

test("correct notes complete the tune, in any octave", () => {
  assert.deepEqual(run("C B A G", [72, 59, 81, 67]), [1, 2, 3, 4]);
});
test("a wrong note breaks the run", () => {
  assert.deepEqual(run("C B A G", [72, 71, 69, 60, 71, 69, 67]), [1, 2, 3, 1, 2, 3, 4]);
  assert.deepEqual(run("C B A G", [72, 71, 65, 69, 67]), [1, 2, 0, 0, 0]);
});
test("a tune that repeats itself can be found mid-run", () => {
  assert.deepEqual(run("E E E C", [64, 64, 64, 64, 60]), [1, 2, 3, 3, 4]);
});
test("octave numbers, sharps and flats", () => {
  assert.deepEqual(run("C4 F# Bb D", [72, 60, 66, 70, 62]), [0, 1, 2, 3, 4]);
  assert.equal(noteName(60), "C4");
});
test("anyKey accepts the tune from any starting note", () => {
  const last = (notes, anyKey) => {
    const m = createMatcher(parseTune("A A B C"), anyKey);
    return notes.map((n) => m.play(n)).at(-1);
  };
  assert.equal(last([69, 69, 71, 72], true), 4);
  assert.equal(last([57, 57, 59, 60], true), 4);
  assert.equal(last([61, 61, 63, 64], true), 4);
  assert.equal(last([60, 69, 69, 71, 72], true), 4);
  assert.notEqual(last([69, 69, 71, 73], true), 4);
  assert.notEqual(last([61, 61, 63, 64], false), 4);
});
test("undo takes back wrong notes and restores the run", () => {
  const m = createMatcher(parseTune("A A B C"), true);
  [69, 69, 71].forEach((n) => m.play(n));
  assert.equal(m.play(66), 1);
  assert.equal(m.play(61), 1);
  assert.equal(m.undo(), 1);
  assert.equal(m.undo(), 3);
  assert.equal(m.last(), 71);
  assert.equal(m.play(72), 4);
  m.reset();
  assert.equal(m.undo(), 0);
  assert.equal(m.last(), undefined);
});
test("bad tunes are rejected", () => {
  assert.throws(() => parseTune("C D E"), /at least 4/);
  assert.throws(() => parseTune("C D H E"), /"H"/);
});
test("pitch detection across the keyboard", () => {
  for (let midi = 40; midi <= 91; midi++) {
    const f = detectPitch(piano([midi]).subarray(2000, 6096), RATE);
    assert.equal(f && Math.round(69 + 12 * Math.log2(f / 440)), midi);
  }
});
test("microphone hears each note once, including repeats", () => {
  assert.deepEqual(listen(piano([72, 71, 69, 67, 65, 64, 62, 60])), [72, 71, 69, 67, 65, 64, 62, 60]);
  assert.deepEqual(listen(piano([64, 64, 64, 60])), [64, 64, 64, 60]);
  assert.deepEqual(listen(new Float32Array(RATE)), []);
});
