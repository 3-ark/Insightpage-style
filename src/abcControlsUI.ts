import { createSvgIcon as createSharedSvgIcon } from './shared/svgIcons';

export interface AbcControlsRefs {
  controlsBar: HTMLDivElement;
  playPauseBtn: HTMLButtonElement;
  stopBtn: HTMLButtonElement;
  restartBtn: HTMLButtonElement;
  currentTimeEl: HTMLSpanElement;
  progressSlider: HTMLInputElement;
  durationEl: HTMLSpanElement;
  bpmLabel: HTMLSpanElement;
  bpmDecBtn: HTMLButtonElement;
  bpmValueEl: HTMLSpanElement;
  bpmIncBtn: HTMLButtonElement;
  transposeDecBtn: HTMLButtonElement;
  transposeValueEl: HTMLSpanElement;
  transposeIncBtn: HTMLButtonElement;
}

function getActiveDocument(): Document {
  if (typeof window === 'undefined') {
    throw new Error('Document unavailable');
  }
  return window.document;
}

const svgTemplateCache = new WeakMap<Document, Map<string, SVGSVGElement>>();

function createSvgIcon(
  key: string,
  attrs: Record<string, string>,
  children: Array<{ tag: string; attrs: Record<string, string> }>,
): SVGSVGElement {
  const doc = getActiveDocument();
  let docCache = svgTemplateCache.get(doc);
  if (!docCache) {
    docCache = new Map<string, SVGSVGElement>();
    svgTemplateCache.set(doc, docCache);
  }
  let template = docCache.get(key);
  if (!template) {
    template = createSharedSvgIcon(doc, attrs, children);
    docCache.set(key, template);
  }
  return template.cloneNode(true) as SVGSVGElement;
}

export function createPlayIcon(): SVGSVGElement {
  return createSvgIcon(
    'play',
    { width: '16', height: '16', viewBox: '0 0 24 24', fill: 'currentColor', stroke: 'none' },
    [{ tag: 'polygon', attrs: { points: '6 3 20 12 6 21 6 3' } }],
  );
}

export function createPauseIcon(): SVGSVGElement {
  return createSvgIcon(
    'pause',
    { width: '16', height: '16', viewBox: '0 0 24 24', fill: 'currentColor', stroke: 'none' },
    [
      { tag: 'rect', attrs: { x: '6', y: '4', width: '4', height: '16' } },
      { tag: 'rect', attrs: { x: '14', y: '4', width: '4', height: '16' } },
    ],
  );
}

function createStopIcon(): SVGSVGElement {
  return createSvgIcon(
    'stop',
    { width: '16', height: '16', viewBox: '0 0 24 24', fill: 'currentColor', stroke: 'none' },
    [{ tag: 'rect', attrs: { x: '5', y: '5', width: '14', height: '14', rx: '2' } }],
  );
}

function createRestartIcon(): SVGSVGElement {
  return createSvgIcon(
    'restart',
    { width: '16', height: '16', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    [
      { tag: 'path', attrs: { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' } },
      { tag: 'path', attrs: { d: 'M3 3v5h5' } },
    ],
  );
}

function createDownloadIcon(): SVGSVGElement {
  return createSvgIcon(
    'download',
    { width: '16', height: '16', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    [
      { tag: 'path', attrs: { d: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4' } },
      { tag: 'polyline', attrs: { points: '7 10 12 15 17 10' } },
      { tag: 'line', attrs: { x1: '12', x2: '12', y1: '15', y2: '3' } },
    ],
  );
}

function createMinusIcon(): SVGSVGElement {
  return createSvgIcon(
    'minus',
    { width: '12', height: '12', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.5', 'stroke-linecap': 'round' },
    [{ tag: 'line', attrs: { x1: '5', y1: '12', x2: '19', y2: '12' } }],
  );
}

function createPlusIcon(): SVGSVGElement {
  return createSvgIcon(
    'plus',
    { width: '12', height: '12', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.5', 'stroke-linecap': 'round' },
    [
      { tag: 'line', attrs: { x1: '12', y1: '5', x2: '12', y2: '19' } },
      { tag: 'line', attrs: { x1: '5', y1: '12', x2: '19', y2: '12' } },
    ],
  );
}

const controlsTemplateCache = new WeakMap<Document, HTMLDivElement>();

function getControlsBarTemplate(doc: Document, bpmStep: number): HTMLDivElement {
  let template = controlsTemplateCache.get(doc);
  if (template) return template;

  template = createDiv();
  template.className = 'abcjs-controls-bar';
  const createButton = (className: string, action: string, title: string, ariaLabel?: string): HTMLButtonElement => {
    const button = createEl('button');
    button.type = 'button';
    button.className = `abcjs-btn ${className}`;
    button.dataset.action = action;
    button.title = title;
    if (ariaLabel) button.setAttribute('aria-label', ariaLabel);
    return button;
  };

  const leftControls = createDiv();
  leftControls.className = 'abcjs-left-controls';
  leftControls.append(
    createButton('abcjs-play-btn', 'play', 'Play'),
    Object.assign(createButton('abcjs-stop-btn', 'stop', 'Stop'), { disabled: true }),
    Object.assign(createButton('abcjs-restart-btn', 'restart', 'Start from beginning'), { disabled: true }),
  );

  const progressContainer = createDiv();
  progressContainer.className = 'abcjs-progress-container';
  const currentTime = createSpan();
  currentTime.className = 'abcjs-time-label';
  currentTime.dataset.role = 'current-time';
  currentTime.textContent = '0:00';
  const progress = createEl('input');
  progress.type = 'range';
  progress.className = 'abcjs-progress-slider';
  progress.dataset.role = 'progress';
  progress.min = '0';
  progress.max = '100';
  progress.step = '0.1';
  progress.value = '0';
  progress.disabled = true;
  const duration = createSpan();
  duration.className = 'abcjs-time-label';
  duration.dataset.role = 'duration';
  duration.textContent = '0:00';
  progressContainer.append(currentTime, progress, duration);

  const rightControls = createDiv();
  rightControls.className = 'abcjs-right-controls';

  const bpmControl = createDiv();
  bpmControl.className = 'abcjs-control-group abcjs-bpm-control';
  const bpmLabel = createSpan();
  bpmLabel.className = 'abcjs-control-label';
  bpmLabel.dataset.action = 'bpm-reset';
  bpmLabel.textContent = 'BPM';
  const bpmValue = createSpan();
  bpmValue.className = 'abcjs-bpm-value';
  bpmValue.dataset.action = 'bpm-edit';
  bpmValue.setAttribute('role', 'spinbutton');
  bpmValue.tabIndex = 0;
  bpmValue.title = 'Tempo (BPM) — click to edit';
  bpmValue.setAttribute('aria-label', 'Tempo (BPM)');
  bpmValue.textContent = '120';
  bpmControl.append(
    bpmLabel,
    createButton('abcjs-bpm-dec-btn', 'bpm-dec', `Decrease BPM by ${bpmStep}`, 'Decrease BPM'),
    bpmValue,
    createButton('abcjs-bpm-inc-btn', 'bpm-inc', `Increase BPM by ${bpmStep}`, 'Increase BPM'),
  );

  const transposeControl = createDiv();
  transposeControl.className = 'abcjs-control-group abcjs-transpose-control';
  const transposeLabel = createSpan();
  transposeLabel.className = 'abcjs-control-label';
  transposeLabel.dataset.action = 'transpose-reset';
  transposeLabel.title = 'Reset transpose to 0';
  transposeLabel.textContent = 'KEY';
  const transposeValue = createSpan();
  transposeValue.className = 'abcjs-transpose-value';
  transposeValue.dataset.action = 'transpose-reset';
  transposeValue.dataset.role = 'transpose-value';
  transposeValue.title = 'Semitones (click to reset)';
  transposeValue.textContent = '0';
  transposeControl.append(
    transposeLabel,
    createButton('abcjs-transpose-dec-btn', 'transpose-dec', 'Transpose down 1 semitone', 'Transpose down'),
    transposeValue,
    createButton('abcjs-transpose-inc-btn', 'transpose-inc', 'Transpose up 1 semitone', 'Transpose up'),
  );

  rightControls.append(
    bpmControl,
    transposeControl,
    createButton('abcjs-download-btn', 'download', 'Download MIDI'),
  );
  template.append(leftControls, progressContainer, rightControls);

  template.querySelector('[data-action="play"]')?.appendChild(createPlayIcon());
  template.querySelector('[data-action="stop"]')?.appendChild(createStopIcon());
  template.querySelector('[data-action="restart"]')?.appendChild(createRestartIcon());
  template.querySelector('[data-action="bpm-dec"]')?.appendChild(createMinusIcon());
  template.querySelector('[data-action="bpm-inc"]')?.appendChild(createPlusIcon());
  template.querySelector('[data-action="transpose-dec"]')?.appendChild(createMinusIcon());
  template.querySelector('[data-action="transpose-inc"]')?.appendChild(createPlusIcon());
  template.querySelector('[data-action="download"]')?.appendChild(createDownloadIcon());

  controlsTemplateCache.set(doc, template);
  return template;
}

export function createAbcControlsBar(doc: Document, bpmStep: number): AbcControlsRefs {
  const controlsBar = getControlsBarTemplate(doc, bpmStep).cloneNode(true) as HTMLDivElement;
  return {
    controlsBar,
    playPauseBtn: controlsBar.querySelector('[data-action="play"]') as HTMLButtonElement,
    stopBtn: controlsBar.querySelector('[data-action="stop"]') as HTMLButtonElement,
    restartBtn: controlsBar.querySelector('[data-action="restart"]') as HTMLButtonElement,
    currentTimeEl: controlsBar.querySelector('[data-role="current-time"]') as HTMLSpanElement,
    progressSlider: controlsBar.querySelector('[data-role="progress"]') as HTMLInputElement,
    durationEl: controlsBar.querySelector('[data-role="duration"]') as HTMLSpanElement,
    bpmLabel: controlsBar.querySelector('[data-action="bpm-reset"]') as HTMLSpanElement,
    bpmDecBtn: controlsBar.querySelector('[data-action="bpm-dec"]') as HTMLButtonElement,
    bpmValueEl: controlsBar.querySelector('[data-action="bpm-edit"]') as HTMLSpanElement,
    bpmIncBtn: controlsBar.querySelector('[data-action="bpm-inc"]') as HTMLButtonElement,
    transposeDecBtn: controlsBar.querySelector('[data-action="transpose-dec"]') as HTMLButtonElement,
    transposeValueEl: controlsBar.querySelector('[data-role="transpose-value"]') as HTMLSpanElement,
    transposeIncBtn: controlsBar.querySelector('[data-action="transpose-inc"]') as HTMLButtonElement,
  };
}
