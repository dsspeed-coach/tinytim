// Note names, tune matching and pitch detection. No page code in here.
(function (root) {
  const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
  const LETTERS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

  // MIDI note 60 is middle C, called C4 here.
  const noteName = (midi) => NAMES[midi % 12] + (Math.floor(midi / 12) - 1);

  function parseTune(text) {
    const tune = text.trim().split(/[\s,]+/).filter(Boolean).map((word) => {
      const m = /^([A-Ga-g])([#b]?)(\d?)$/.exec(word);
      if (!m) throw new Error(`"${word}" is not a note. Use names like C, F#, Bb or C4.`);
      const pitch = LETTERS[m[1].toUpperCase()] + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0);
      return m[3] === ""
        ? { pitchClass: (pitch + 12) % 12 }
        : { midi: pitch + 12 * (Number(m[3]) + 1) };
    });
    if (tune.length < 4) throw new Error("The tune needs at least 4 notes.");
    return tune;
  }

  const matches = (want, midi) =>
    want.midi === undefined ? want.pitchClass === midi % 12 : want.midi === midi;

  // Tracks how much of the tune the most recent notes complete. A wrong note
  // breaks the run, but may itself count as the start of a new attempt.
  // With anyKey, only the steps between notes matter, not the starting note.
  function createMatcher(tune, anyKey = false) {
    const pitch = (want) => want.midi ?? want.pitchClass;
    const fits = (notes) => notes.every((note, i) => anyKey
      ? (note - notes[0] - pitch(tune[i]) + pitch(tune[0])) % 12 === 0
      : matches(tune[i], note));
    let played = [];
    const progress = () => {
      let n = Math.min(played.length, tune.length);
      while (n > 0 && !fits(played.slice(-n))) n--;
      return n;
    };
    return {
      play(midi) { played.push(midi); return progress(); },
      undo() { played.pop(); return progress(); },
      last: () => played.at(-1),
      reset() { played = []; },
    };
  }

  // Frequency of a single note in the samples, or null (McLeod pitch method).
  function detectPitch(buf, sampleRate) {
    const maxLag = Math.min(Math.floor(sampleRate / 60), buf.length >> 1);
    const minLag = Math.floor(sampleRate / 2200);
    const size = buf.length - maxLag;
    const score = new Float32Array(maxLag + 1);
    for (let lag = 0; lag <= maxLag; lag++) {
      let product = 0, energy = 0;
      for (let i = 0; i < size; i++) {
        const a = buf[i], b = buf[i + lag];
        product += a * b;
        energy += a * a + b * b;
      }
      score[lag] = energy ? (2 * product) / energy : 0;
    }
    let start = 1;
    while (start < maxLag && score[start] > 0) start++;
    const peaks = [];
    for (let i = Math.max(start, minLag); i < maxLag; i++) {
      if (score[i] > 0 && score[i] > score[i - 1] && score[i] >= score[i + 1]) peaks.push(i);
    }
    const best = Math.max(0, ...peaks.map((i) => score[i]));
    if (best < 0.85) return null;
    const i = peaks.find((p) => score[p] >= best * 0.93);
    const l = score[i - 1], c = score[i], r = score[i + 1];
    const curve = l - 2 * c + r;
    return sampleRate / (i + (curve ? (0.5 * (l - r)) / curve : 0));
  }

  // Turns a stream of audio snapshots into separate "note played" events.
  function createListener(onNote) {
    let candidate = null, streak = 0, current = null, floor = Infinity;
    return function hear(buf, sampleRate) {
      const level = Math.sqrt(buf.reduce((sum, x) => sum + x * x, 0) / buf.length);
      if (level < 0.008) {
        candidate = current = null;
        streak = 0;
        floor = Infinity;
        return;
      }
      floor = Math.min(floor, level);
      if (level > floor * 1.8) { // Sudden rise in volume: a key was struck again.
        current = null;
        streak = 0;
        floor = level;
      }
      const freq = detectPitch(buf, sampleRate);
      const midi = freq && Math.round(69 + 12 * Math.log2(freq / 440));
      streak = midi && midi === candidate ? streak + 1 : 1;
      candidate = midi;
      if (midi && streak >= 3 && midi !== current) {
        current = midi;
        floor = level;
        onNote(midi);
      }
    };
  }

  const api = { noteName, parseTune, createMatcher, detectPitch, createListener };
  if (typeof module !== "undefined") module.exports = api;
  else root.TinyTim = api;
})(globalThis);
