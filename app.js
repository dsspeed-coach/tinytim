const { noteName, parseTune, createMatcher, createListener } = TinyTim;
const $ = (id) => document.getElementById(id);
const status = (text) => { $("status").textContent = text; };

let tune, matcher, progress = 0, solved = false, audio, micOn = false;

try {
  tune = parseTune(TINYTIM_CONFIG.notes);
  matcher = createMatcher(tune, TINYTIM_CONFIG.anyKey);
  $("prompt").textContent = TINYTIM_CONFIG.prompt;
  $("dots").append(...tune.map(() => document.createElement("i")));
  drawKeys();
} catch (err) {
  status("Problem in config.js: " + err.message);
  $("midi").disabled = $("mic").disabled = true;
}

function showProgress(n) {
  [...$("dots").children].forEach((dot, i) => dot.classList.toggle("on", i < n));
  $("dots").setAttribute("aria-label", `${n} of ${tune.length} notes correct`);
  progress = n;
  const last = matcher.last();
  $("last").textContent = last === undefined ? "–" : noteName(last);
  $("undo").disabled = last === undefined;
}

function play(midi) {
  if (solved) return;
  const n = matcher.play(midi);
  if (n <= progress) {
    $("dots").animate(
      [{ transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "none" }],
      { duration: 90, iterations: 2 });
  }
  showProgress(n);
  if (n === tune.length) {
    solved = true;
    $("message").textContent = TINYTIM_CONFIG.message;
    $("play").hidden = true;
    $("reveal").hidden = false;
    $("again").focus();
  }
}

function undo() {
  if (!solved && matcher.last() !== undefined) showProgress(matcher.undo());
}
$("undo").onclick = undo;
document.addEventListener("keydown", (e) => {
  if (e.key === "Backspace") {
    e.preventDefault();
    undo();
  }
});

$("again").onclick = () => {
  solved = false;
  matcher.reset();
  showProgress(0);
  $("reveal").hidden = true;
  $("play").hidden = false;
};

// --- Keyboard connected by USB or Bluetooth ---
$("midi").onclick = async () => {
  if (!navigator.requestMIDIAccess) {
    return status("This browser can't read keyboards directly. Use Chrome or Edge on a computer, or the microphone.");
  }
  try {
    const access = await navigator.requestMIDIAccess();
    const connect = () => {
      const inputs = [...access.inputs.values()].filter((i) => i.state === "connected");
      for (const input of inputs) {
        input.onmidimessage = ({ data: [kind, note, velocity] }) => {
          if ((kind & 0xf0) === 0x90 && velocity > 0) play(note);
        };
      }
      status(inputs.length
        ? "Connected: " + inputs.map((i) => i.name).join(", ")
        : "No keyboard found yet. Plug it in and switch it on.");
    };
    access.onstatechange = connect;
    connect();
  } catch {
    status("Keyboard access was blocked. Allow MIDI for this page in the browser, then try again.");
  }
};

// --- Microphone ---
$("mic").onclick = async () => {
  if (micOn) return;
  if (!navigator.mediaDevices) return status("The microphone needs a secure (https) page.");
  micOn = true;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
    });
    audio ??= new AudioContext();
    await audio.resume();
    const analyser = audio.createAnalyser();
    analyser.fftSize = 4096;
    audio.createMediaStreamSource(stream).connect(analyser);
    const buf = new Float32Array(analyser.fftSize);
    const hear = createListener(play);
    setInterval(() => {
      analyser.getFloatTimeDomainData(buf);
      hear(buf, audio.sampleRate);
    }, 40);
    status("Listening. Play one note at a time.");
  } catch {
    micOn = false;
    status("The microphone isn't available. Allow it for this page in the browser, then try again.");
  }
};

// --- On-screen keys, for trying it without a keyboard ---
function drawKeys() {
  for (let midi = 60; midi <= 72; midi++) {
    const key = document.createElement("button");
    const name = noteName(midi);
    key.className = name.includes("#") ? "black" : "white";
    key.setAttribute("aria-label", name);
    key.onclick = () => {
      if (!micOn) beep(midi); // Otherwise the microphone would hear it too.
      play(midi);
    };
    $("keys").append(key);
  }
}

function beep(midi) {
  audio ??= new AudioContext();
  audio.resume();
  const osc = audio.createOscillator(), gain = audio.createGain();
  osc.type = "triangle";
  osc.frequency.value = 440 * 2 ** ((midi - 69) / 12);
  gain.gain.setValueAtTime(0.25, audio.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.7);
  osc.connect(gain).connect(audio.destination);
  osc.start();
  osc.stop(audio.currentTime + 0.7);
}
