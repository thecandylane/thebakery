// Headless run: the AudioContext output level is measured, never played to the speakers.
// node desk/e2e/browser.mjs desk/e2e/sound.mjs <folder> [port]
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

const URL_ = process.env.DESK || 'http://127.0.0.1:47952/';

const tap = () => {
  const Real = window.AudioContext;
  window.__peak = 0;
  window.AudioContext = class extends Real {
    constructor(...a) {
      super(...a);
      const analyser = this.createAnalyser();
      analyser.fftSize = 2048;
      window.__analyser = analyser;
      window.__audio = this;
    }
  };
  const orig = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (target, ...rest) {
    const r = orig.call(this, target, ...rest);
    if (window.__analyser && target === this.context.destination) {
      try { orig.call(this, window.__analyser); } catch { /* already tapped */ }
    }
    return r;
  };
};

const peakNow = () => `(() => {
  const a = window.__analyser; if (!a) return 0;
  const b = new Float32Array(a.fftSize); a.getFloatTimeDomainData(b);
  let p = 0; for (const x of b) p = Math.max(p, Math.abs(x));
  window.__peak = Math.max(window.__peak || 0, p); return p;
})()`;

export default async ({ go, js, shot, click, nap, send }) => {
  await send('Page.addScriptToEvaluateOnNewDocument', { source: `(${tap})()` });
  await go(URL_); await nap(800);
  const loadPeak = await js(peakNow());
  assert.ok(loadPeak < 0.001, `first load is silent, peak ${loadPeak}`);

  await click('#desk'); await nap(200);
  const state = await js('window.__audio ? window.__audio.state : "none"');
  assert.equal(state, 'running', 'a press wakes the AudioContext');

  await click('#tray'); await nap(300);
  await click('#center [data-k="sound"]'); await nap(200);   // off
  const off = await js(`document.querySelector('#center [data-k="sound"]')?.getAttribute('aria-checked')`);
  assert.equal(off, 'false', 'the sound switch is off');
  await js('window.__peak = 0');
  const sample = js(`new Promise((done) => {
    const a = window.__analyser, b = new Float32Array(a.fftSize), t0 = performance.now();
    let peak = 0;
    const tick = () => { a.getFloatTimeDomainData(b); for (const x of b) peak = Math.max(peak, Math.abs(x));
      if (performance.now() - t0 < 500) requestAnimationFrame(tick); else done(peak); };
    tick();
  })`);
  await click('#center [data-k="sound"]');   // on: plays done
  const peak = await sample;
  const on = await js(`document.querySelector('#center [data-k="sound"]')?.getAttribute('aria-checked')`);
  assert.equal(on, 'true', 'the sound switch is on');
  assert.ok(peak > 0.05, `switching sound on is heard, peak ${peak}`);
  console.log(JSON.stringify({ loadPeak, onPeak: peak, state }));

  const wavs = await js(`(async () => {
    const m = await import('/sound.ts');
    const out = {};
    for (const cue of ['needs', 'done', 'failed']) {
      const u = await m.wavOf(cue);
      let s = ''; for (const b of u) s += String.fromCharCode(b);
      out[cue] = btoa(s);
    }
    return out;
  })()`);
  for (const cue of ['needs', 'done', 'failed']) {
    writeFileSync(`/tmp/build/sound-${cue}.wav`, Buffer.from(wavs[cue], 'base64'));
  }

  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape' });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape' });
  await nap(200);
  await click('[data-thread="hub-core"]'); await nap(600);

  const look = async (text, win) => {
    await js(`document.documentElement.dataset.text = ${JSON.stringify(text)}; document.documentElement.dataset.win = ${JSON.stringify(win)};`);
    await nap(200);
  };
  await look('plain', 'glass');
  await shot('sound-glass');
  await look('pixel', 'glass');
  await shot('sound-pixel');
  await send('Emulation.setDeviceMetricsOverride', { width: 360, height: 740, deviceScaleFactor: 1, mobile: true });
  await look('plain', 'glass');
  await shot('sound-360');
};
