import { setupDomPolyfills } from "./setupDom";
setupDomPolyfills();
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { renderAbcBlock } from '../src/abcRenderer';

void test('renderAbcBlock sets up sheet container, playback controls and download button without a copy button', async () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="container"></div></body></html>');
  (global as any).window = dom.window;
  (global as any).document = dom.window.document;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true, writable: true });

  const container = dom.window.document.getElementById('container') as HTMLElement;
  const sampleAbc = `
X:1
T:Cooley's
M: 4/4
L: 1/8
R: reel
K: Emin
|:D2|EB{c}BA B2 EB|~B2 AB dBAG|
`;

  await renderAbcBlock(sampleAbc, container);

  const wrapper = container.querySelector('.abcjs-wrapper');
  assert.ok(wrapper, 'Wrapper should be present');

  const sheet = wrapper.querySelector('.abcjs-sheet-container');
  assert.ok(sheet, 'Sheet container should be present');

  const controls = wrapper.querySelector('.abcjs-controls-bar');
  assert.ok(controls, 'Controls bar should be present');

  const playBtn = controls.querySelector('.abcjs-play-btn');
  assert.ok(playBtn, 'Play button should be present');

  const stopBtn = controls.querySelector('.abcjs-stop-btn');
  assert.ok(stopBtn, 'Stop button should be present');

  const restartBtn = controls.querySelector('.abcjs-restart-btn');
  assert.ok(restartBtn, 'Restart button should be present');

  const downloadBtn = controls.querySelector('.abcjs-download-btn');
  assert.ok(downloadBtn, 'Download button should be present');

  const bpmControl = controls.querySelector('.abcjs-bpm-control');
  assert.ok(bpmControl, 'BPM control should be present');

  const transposeControl = controls.querySelector('.abcjs-transpose-control');
  assert.ok(transposeControl, 'Transpose control should be present');

  const copyBtn = controls.querySelector('.abcjs-copy-btn');
  assert.equal(copyBtn, null, 'Copy button should not be present');
});

void test('renderAbcBlock BPM control initializes from Q header, steps, clamps, and resets', async () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="container"></div></body></html>');
  (global as any).window = dom.window;
  (global as any).document = dom.window.document;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true, writable: true });

  const container = dom.window.document.getElementById('container') as HTMLElement;
  const sampleAbc = `
X:1
T:Tempo Test
M: 4/4
L: 1/4
Q: 1/4=140
K: C
C D E F |
`;

  await renderAbcBlock(sampleAbc, container);

  const bpmValue = container.querySelector('.abcjs-bpm-value') as HTMLElement;
  const bpmDecBtn = container.querySelector('.abcjs-bpm-dec-btn') as HTMLButtonElement;
  const bpmIncBtn = container.querySelector('.abcjs-bpm-inc-btn') as HTMLButtonElement;
  const bpmLabel = container.querySelector('.abcjs-bpm-control .abcjs-control-label') as HTMLElement;

  assert.ok(bpmValue, 'BPM value should be present');
  assert.equal(bpmValue.textContent, '140', 'BPM value should initialize to tune Q: tempo');

  bpmIncBtn.click();
  assert.equal(bpmValue.textContent, '145', 'Incrementing BPM should increase by 5');

  bpmDecBtn.click();
  bpmDecBtn.click();
  assert.equal(bpmValue.textContent, '135', 'Decrementing BPM twice should decrease by 10');

  bpmValue.click();
  const bpmInput = container.querySelector('.abcjs-bpm-input') as HTMLInputElement;
  assert.ok(bpmInput, 'BPM editor should open');
  bpmInput.value = '999';
  bpmInput.dispatchEvent(new dom.window.Event('change'));
  assert.equal(bpmValue.textContent, '400', 'BPM should clamp to max 400');

  bpmValue.click();
  const bpmMinInput = container.querySelector('.abcjs-bpm-input') as HTMLInputElement;
  assert.ok(bpmMinInput, 'BPM editor should reopen');
  bpmMinInput.value = '5';
  bpmMinInput.dispatchEvent(new dom.window.Event('change'));
  assert.equal(bpmValue.textContent, '20', 'BPM should clamp to min 20');

  bpmLabel.click();
  assert.equal(bpmValue.textContent, '140', 'Clicking BPM label should reset to base BPM');
});

void test('renderAbcBlock applies a changed BPM before the first playback load', async () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="container"></div></body></html>');
  (global as any).window = dom.window;
  (global as any).document = dom.window.document;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true, writable: true });
  (dom.window as any).AudioContext = class {
    state = 'running';
    async resume() {}
  };
  (dom.window as any).requestAnimationFrame = () => 1;
  (dom.window as any).cancelAnimationFrame = () => {};

  const synthModule = await import('abcjs/src/synth/synth-controller');
  const SynthController = (synthModule as any).default ?? synthModule;
  const prototype = SynthController.prototype;
  const mockedProperties: Record<string, (...args: any[]) => any> = {
    load: () => {},
    setTune: function (this: any) {
      warpAtTuneSetup = this.warp;
    },
    setWarp: () => {
      setWarpCalls++;
    },
    play: () => {
      playCalls++;
    },
  };
  const instanceProperties = new WeakMap<object, Record<string, unknown>>();
  const originalDescriptors = new Map<string, PropertyDescriptor | undefined>();
  for (const property of [...Object.keys(mockedProperties), 'warp']) {
    originalDescriptors.set(property, Object.getOwnPropertyDescriptor(prototype, property));
    Object.defineProperty(prototype, property, {
      configurable: true,
      get(this: object) {
        return instanceProperties.get(this)?.[property];
      },
      set(this: object, value: unknown) {
        const values = instanceProperties.get(this) ?? {};
        values[property] = mockedProperties[property] ?? value;
        instanceProperties.set(this, values);
      },
    });
  }
  let warpAtTuneSetup: number | undefined;
  let setWarpCalls = 0;
  let playCalls = 0;

  try {
    const container = dom.window.document.getElementById('container') as HTMLElement;
    await renderAbcBlock(`
X:1
T:Playback Tempo Test
M: 4/4
L: 1/4
Q: 1/4=100
K: C
C D E F |
`, container);

    (container.querySelector('.abcjs-bpm-inc-btn') as HTMLButtonElement).click();
    (container.querySelector('.abcjs-play-btn') as HTMLButtonElement).click();
    await new Promise((resolve) => dom.window.setTimeout(resolve, 0));

    assert.equal(warpAtTuneSetup, 105, 'The adjusted warp should be set before the tune is prepared');
    assert.equal(setWarpCalls, 0, 'Initial playback should not prime audio through setWarp');
    assert.equal(playCalls, 1, 'Playback should start after the tune is prepared');
  } finally {
    for (const [property, descriptor] of originalDescriptors) {
      if (descriptor) Object.defineProperty(prototype, property, descriptor);
      else delete prototype[property];
    }
  }
});

void test('renderAbcBlock rebuilds synth timing when transposing after playback stops', async () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="container"></div></body></html>');
  (global as any).window = dom.window;
  (global as any).document = dom.window.document;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true, writable: true });
  (dom.window as any).AudioContext = class {
    state = 'running';
    async resume() {}
  };
  (dom.window as any).requestAnimationFrame = () => 1;
  (dom.window as any).cancelAnimationFrame = () => {};

  const synthModule = await import('abcjs/src/synth/synth-controller');
  const SynthController = (synthModule as any).default ?? synthModule;
  const prototype = SynthController.prototype;
  const tuneLoads: Array<{ visualObj: unknown; userAction: boolean; midiTranspose?: number }> = [];
  const mockedProperties: Record<string, (...args: any[]) => any> = {
    load: () => {},
    setTune: function (this: any, visualObj: unknown, userAction: boolean, audioParams: { midiTranspose?: number }) {
      tuneLoads.push({ visualObj, userAction, midiTranspose: audioParams?.midiTranspose });
      this.visualObj = visualObj;
      this.midiBuffer = { duration: 30 };
      this.percent = 0.25;
      this.isLoaded = true;
      return Promise.resolve();
    },
    play: () => {},
    pause: () => {},
    restart: () => {},
    seek: () => {},
  };
  const instanceProperties = new WeakMap<object, Record<string, unknown>>();
  const originalDescriptors = new Map<string, PropertyDescriptor | undefined>();
  for (const property of [...Object.keys(mockedProperties), 'warp']) {
    originalDescriptors.set(property, Object.getOwnPropertyDescriptor(prototype, property));
    Object.defineProperty(prototype, property, {
      configurable: true,
      get(this: object) {
        return instanceProperties.get(this)?.[property];
      },
      set(this: object, value: unknown) {
        const values = instanceProperties.get(this) ?? {};
        values[property] = mockedProperties[property] ?? value;
        instanceProperties.set(this, values);
      },
    });
  }

  try {
    const container = dom.window.document.getElementById('container') as HTMLElement;
    await renderAbcBlock(`
X:1
T:Transpose After Playback
M: 4/4
L: 1/4
K: C
C D E F |
`, container);

    (container.querySelector('.abcjs-play-btn') as HTMLButtonElement).click();
    await new Promise((resolve) => dom.window.setTimeout(resolve, 0));
    assert.equal(tuneLoads[0]?.userAction, false, 'Initial tune setup should defer MIDI generation until play');

    (container.querySelector('.abcjs-stop-btn') as HTMLButtonElement).click();
    (container.querySelector('.abcjs-transpose-inc-btn') as HTMLButtonElement).click();
    await new Promise((resolve) => dom.window.setTimeout(resolve, 120));

    assert.equal(tuneLoads[1]?.userAction, true, 'Transposing an initialized synth should rebuild its timing and MIDI');
    assert.equal(tuneLoads[1]?.midiTranspose, 1, 'The rebuilt synth should use the selected transpose');
    assert.notEqual(tuneLoads[1]?.visualObj, tuneLoads[0]?.visualObj, 'The synth should use the rerendered score');
  } finally {
    for (const [property, descriptor] of originalDescriptors) {
      if (descriptor) Object.defineProperty(prototype, property, descriptor);
      else delete prototype[property];
    }
  }
});

void test('renderAbcBlock transpose control updates semitone display, re-renders sheet SVG, and resets', async () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="container"></div></body></html>');
  (global as any).window = dom.window;
  (global as any).document = dom.window.document;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true, writable: true });

  const container = dom.window.document.getElementById('container') as HTMLElement;
  const sampleAbc = `
X:1
T:Transpose Test
M: 4/4
L: 1/4
K: C
C D E F |
`;

  await renderAbcBlock(sampleAbc, container);

  const sheetContainer = container.querySelector('.abcjs-sheet-container') as HTMLElement;
  const transposeDecBtn = container.querySelector('.abcjs-transpose-dec-btn') as HTMLButtonElement;
  const transposeIncBtn = container.querySelector('.abcjs-transpose-inc-btn') as HTMLButtonElement;
  const transposeVal = container.querySelector('.abcjs-transpose-value') as HTMLElement;

  assert.equal(transposeVal.textContent, '0');
  const initialSvg = sheetContainer.innerHTML;
  assert.ok(initialSvg.includes('<svg'), 'Initial sheet should contain SVG');

  transposeIncBtn.click();
  assert.equal(transposeVal.textContent, '+1');
  assert.ok(transposeVal.classList.contains('is-active'));
  await new Promise((resolve) => dom.window.setTimeout(resolve, 120));
  const transposedUpSvg = sheetContainer.innerHTML;
  assert.ok(transposedUpSvg.includes('<svg'), 'Transposed sheet should contain SVG');
  assert.notEqual(transposedUpSvg, initialSvg, 'Transposing should re-render sheet music SVG');

  transposeDecBtn.click();
  transposeDecBtn.click();
  assert.equal(transposeVal.textContent, '-1');
  assert.ok(transposeVal.classList.contains('is-active'));

  transposeVal.click();
  assert.equal(transposeVal.textContent, '0');
  assert.equal(transposeVal.classList.contains('is-active'), false);
  await new Promise((resolve) => dom.window.setTimeout(resolve, 120));
  assert.equal(sheetContainer.innerHTML, initialSvg, 'Resetting transpose should restore original SVG');
});

void test('renderAbcBlock paces concurrent renders without dropping or corrupting blocks', async () => {
  const dom = new JSDOM('<!DOCTYPE html><html><body><div id="c1"></div><div id="c2"></div><div id="c3"></div></body></html>');
  (global as any).window = dom.window;
  (global as any).document = dom.window.document;
  Object.defineProperty(global, 'navigator', { value: dom.window.navigator, configurable: true, writable: true });

  const c1 = dom.window.document.getElementById('c1') as HTMLElement;
  const c2 = dom.window.document.getElementById('c2') as HTMLElement;
  const c3 = dom.window.document.getElementById('c3') as HTMLElement;
  const sample = (title: string) => `
X:1
T:${title}
M: 4/4
L: 1/4
K: C
C D E F |
`;

  await Promise.all([
    renderAbcBlock(sample('One'), c1),
    renderAbcBlock(sample('Two'), c2),
    renderAbcBlock(sample('Three'), c3),
  ]);

  assert.ok(c1.querySelector('.abcjs-sheet-container svg'), 'First block should render SVG');
  assert.ok(c2.querySelector('.abcjs-sheet-container svg'), 'Second block should render SVG');
  assert.ok(c3.querySelector('.abcjs-sheet-container svg'), 'Third block should render SVG');
});
