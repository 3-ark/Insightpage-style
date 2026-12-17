import type { CursorControl, NoteTimingEvent, SynthObjectController, TuneObject } from 'abcjs';
import { createSvgIcon as createSharedSvgIcon, setButtonIcon } from './shared/svgIcons';

const MIN_BPM = 20;
const MAX_BPM = 400;
const BPM_STEP = 5;
const MIN_TRANSPOSE = -24;
const MAX_TRANSPOSE = 24;
const RENDER_FRAME_BUDGET_MS = 8;
const CONTROL_UPDATE_DEBOUNCE_MS = 80;

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function formatTranspose(steps: number): string {
  return steps > 0 ? `+${steps}` : `${steps}`;
}

function getActiveDocument(): Document {
  if (typeof window === 'undefined') {
    throw new Error('Document unavailable');
  }
  return window.document;
}

interface AbcSynthController extends SynthObjectController {
  isStarted?: boolean;
  midiBuffer?: { duration?: number };
  percent?: number;
  warp?: number;
  seek(position: number): void;
  play(): void;
}

type AbcRenderFn = typeof import('abcjs')['renderAbc'];

interface AbcSynthModule {
  SynthController: typeof import('abcjs')['synth']['SynthController'];
  registerAudioContext: typeof import('abcjs')['synth']['registerAudioContext'];
  getMidiFile: typeof import('abcjs')['synth']['getMidiFile'];
}

let _renderAbc: AbcRenderFn | null = null;
let renderAbcPromise: Promise<AbcRenderFn> | null = null;

function getRenderAbc(): Promise<AbcRenderFn> {
  if (!_renderAbc) {
    if (!renderAbcPromise) {
      renderAbcPromise = import('abcjs/src/api/abc_tunebook_svg').then((loaded) => {
        const fn = (loaded as { default?: AbcRenderFn }).default ?? (loaded as unknown as AbcRenderFn);
        _renderAbc = fn;
        return fn;
      });
    }
    return renderAbcPromise;
  }
  return Promise.resolve(_renderAbc);
}

let _abcSynth: AbcSynthModule | null = null;
let abcSynthPromise: Promise<AbcSynthModule> | null = null;

function getAbcSynth(): Promise<AbcSynthModule> {
  if (!_abcSynth) {
    if (!abcSynthPromise) {
      abcSynthPromise = Promise.all([
        import('abcjs/src/synth/synth-controller'),
        import('abcjs/src/synth/register-audio-context'),
        import('abcjs/src/synth/get-midi-file'),
      ]).then(([scMod, regMod, midiMod]) => {
        const mod: AbcSynthModule = {
          SynthController: (scMod as { default?: AbcSynthModule['SynthController'] }).default ?? (scMod as unknown as AbcSynthModule['SynthController']),
          registerAudioContext: (regMod as { default?: AbcSynthModule['registerAudioContext'] }).default ?? (regMod as unknown as AbcSynthModule['registerAudioContext']),
          getMidiFile: (midiMod as { default?: AbcSynthModule['getMidiFile'] }).default ?? (midiMod as unknown as AbcSynthModule['getMidiFile']),
        };
        _abcSynth = mod;
        return mod;
      });
    }
    return abcSynthPromise;
  }
  return Promise.resolve(_abcSynth);
}

function yieldFrame(): Promise<void> {
  if (typeof window !== 'undefined') {
    if (typeof window.requestAnimationFrame === 'function') {
      return new Promise((resolve) => {
        window.requestAnimationFrame(() => resolve());
      });
    }
    return new Promise((resolve) => {
      window.setTimeout(resolve, 0);
    });
  }
  return Promise.resolve();
}

let activeRenderTail: Promise<void> = Promise.resolve();
let batchStart = 0;

function enqueueRender<T>(task: () => Promise<T> | T): Promise<T> {
  const run = activeRenderTail.then(async () => {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (batchStart === 0) {
      batchStart = now;
    } else if (now - batchStart >= RENDER_FRAME_BUDGET_MS) {
      await yieldFrame();
      batchStart = typeof performance !== 'undefined' ? performance.now() : Date.now();
    }
    return await task();
  });

  const nextTail = run.then(
    () => {
      if (activeRenderTail === nextTail) {
        batchStart = 0;
      }
    },
    () => {
      if (activeRenderTail === nextTail) {
        batchStart = 0;
      }
    }
  );
  activeRenderTail = nextTail;
  return run;
}

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

const svgTemplateCache = new WeakMap<Document, Map<string, SVGSVGElement>>();

function createSvgIcon(
  key: string,
  attrs: Record<string, string>,
  children: Array<{ tag: string; attrs: Record<string, string> }>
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

function createPlayIcon(): SVGSVGElement {
  return createSvgIcon(
    'play',
    { width: '16', height: '16', viewBox: '0 0 24 24', fill: 'currentColor', stroke: 'none' },
    [{ tag: 'polygon', attrs: { points: '6 3 20 12 6 21 6 3' } }]
  );
}

function createPauseIcon(): SVGSVGElement {
  return createSvgIcon(
    'pause',
    { width: '16', height: '16', viewBox: '0 0 24 24', fill: 'currentColor', stroke: 'none' },
    [
      { tag: 'rect', attrs: { x: '6', y: '4', width: '4', height: '16' } },
      { tag: 'rect', attrs: { x: '14', y: '4', width: '4', height: '16' } },
    ]
  );
}

function createStopIcon(): SVGSVGElement {
  return createSvgIcon(
    'stop',
    { width: '16', height: '16', viewBox: '0 0 24 24', fill: 'currentColor', stroke: 'none' },
    [{ tag: 'rect', attrs: { x: '5', y: '5', width: '14', height: '14', rx: '2' } }]
  );
}

function createRestartIcon(): SVGSVGElement {
  return createSvgIcon(
    'restart',
    { width: '16', height: '16', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    [
      { tag: 'path', attrs: { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' } },
      { tag: 'path', attrs: { d: 'M3 3v5h5' } },
    ]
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
    ]
  );
}

function createMinusIcon(): SVGSVGElement {
  return createSvgIcon(
    'minus',
    { width: '12', height: '12', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.5', 'stroke-linecap': 'round' },
    [{ tag: 'line', attrs: { x1: '5', y1: '12', x2: '19', y2: '12' } }]
  );
}

function createPlusIcon(): SVGSVGElement {
  return createSvgIcon(
    'plus',
    { width: '12', height: '12', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.5', 'stroke-linecap': 'round' },
    [
      { tag: 'line', attrs: { x1: '12', y1: '5', x2: '12', y2: '19' } },
      { tag: 'line', attrs: { x1: '5', y1: '12', x2: '19', y2: '12' } },
    ]
  );
}

const controlsTemplateCache = new WeakMap<Document, HTMLDivElement>();

function getControlsBarTemplate(doc: Document): HTMLDivElement {
  let template = controlsTemplateCache.get(doc);
  if (template) return template;

  template = doc.createElement('div');
  template.className = 'abcjs-controls-bar';
  const createButton = (className: string, action: string, title: string, ariaLabel?: string): HTMLButtonElement => {
    const button = doc.createElement('button');
    button.type = 'button';
    button.className = `abcjs-btn ${className}`;
    button.dataset.action = action;
    button.title = title;
    if (ariaLabel) button.setAttribute('aria-label', ariaLabel);
    return button;
  };

  const leftControls = doc.createElement('div');
  leftControls.className = 'abcjs-left-controls';
  leftControls.append(
    createButton('abcjs-play-btn', 'play', 'Play'),
    Object.assign(createButton('abcjs-stop-btn', 'stop', 'Stop'), { disabled: true }),
    Object.assign(createButton('abcjs-restart-btn', 'restart', 'Start from beginning'), { disabled: true }),
  );

  const progressContainer = doc.createElement('div');
  progressContainer.className = 'abcjs-progress-container';
  const currentTime = doc.createElement('span');
  currentTime.className = 'abcjs-time-label';
  currentTime.dataset.role = 'current-time';
  currentTime.textContent = '0:00';
  const progress = doc.createElement('input');
  progress.type = 'range';
  progress.className = 'abcjs-progress-slider';
  progress.dataset.role = 'progress';
  progress.min = '0';
  progress.max = '100';
  progress.step = '0.1';
  progress.value = '0';
  progress.disabled = true;
  const duration = doc.createElement('span');
  duration.className = 'abcjs-time-label';
  duration.dataset.role = 'duration';
  duration.textContent = '0:00';
  progressContainer.append(currentTime, progress, duration);

  const rightControls = doc.createElement('div');
  rightControls.className = 'abcjs-right-controls';

  const bpmControl = doc.createElement('div');
  bpmControl.className = 'abcjs-control-group abcjs-bpm-control';
  const bpmLabel = doc.createElement('span');
  bpmLabel.className = 'abcjs-control-label';
  bpmLabel.dataset.action = 'bpm-reset';
  bpmLabel.textContent = 'BPM';
  const bpmValue = doc.createElement('span');
  bpmValue.className = 'abcjs-bpm-value';
  bpmValue.dataset.action = 'bpm-edit';
  bpmValue.setAttribute('role', 'spinbutton');
  bpmValue.tabIndex = 0;
  bpmValue.title = 'Tempo (BPM) — click to edit';
  bpmValue.setAttribute('aria-label', 'Tempo (BPM)');
  bpmValue.textContent = '120';
  bpmControl.append(
    bpmLabel,
    createButton('abcjs-bpm-dec-btn', 'bpm-dec', `Decrease BPM by ${BPM_STEP}`, 'Decrease BPM'),
    bpmValue,
    createButton('abcjs-bpm-inc-btn', 'bpm-inc', `Increase BPM by ${BPM_STEP}`, 'Increase BPM'),
  );

  const transposeControl = doc.createElement('div');
  transposeControl.className = 'abcjs-control-group abcjs-transpose-control';
  const transposeLabel = doc.createElement('span');
  transposeLabel.className = 'abcjs-control-label';
  transposeLabel.dataset.action = 'transpose-reset';
  transposeLabel.title = 'Reset transpose to 0';
  transposeLabel.textContent = 'KEY';
  const transposeValue = doc.createElement('span');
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

export async function renderAbcBlock(source: string, container: HTMLElement): Promise<void> {
  const doc = getActiveDocument();
  const renderAbc = _renderAbc ?? await getRenderAbc();
  const trimmedSource = source.trim();

  const wrapper = doc.createElement('div');
  wrapper.className = 'abcjs-wrapper';

  const sheetContainer = doc.createElement('div');
  sheetContainer.className = 'abcjs-sheet-container';

  const audioControllerContainer = doc.createElement('div');
  audioControllerContainer.className = 'abcjs-audio-controller';
  audioControllerContainer.hidden = true;

  wrapper.appendChild(sheetContainer);
  wrapper.appendChild(audioControllerContainer);
  // Attach before renderAbc so responsive sizing measures a connected element
  container.appendChild(wrapper);

  let visualObj: TuneObject | null = null;
  try {
    const renderResult = await enqueueRender(() =>
      renderAbc(sheetContainer, trimmedSource, {
        responsive: 'resize',
        add_classes: true,
      })
    );
    if (renderResult && renderResult.length > 0) {
      visualObj = renderResult[0];
    }
  } catch (err) {
    wrapper.remove();
    const errDiv = doc.createElement('div');
    errDiv.className = 'chart-error';
    errDiv.textContent = `ABC Render Error: ${String(err)}`;
    container.appendChild(errDiv);
    return;
  }

  // Audio Context and Synth Controller state
  let synthController: AbcSynthController | null = null;
  let audioContext: AudioContext | null = null;
  let playbackState: 'idle' | 'loading' | 'playing' | 'paused' = 'idle';
  let totalDuration = 0;
  let animId: number | null = null;
  let highlightedElements: SVGElement[] = [];
  let lastPlayIcon: 'play' | 'pause' = 'play';

  const rawBpm = visualObj?.getBpm?.();
  const baseBpm = typeof rawBpm === 'number' && Number.isFinite(rawBpm) && rawBpm > 0
    ? clamp(Math.round(rawBpm), MIN_BPM, MAX_BPM)
    : 120;
  let currentBpm = baseBpm;
  let transposeSteps = 0;
  let renderedTransposeSteps = 0;

  let bpmTimer: number | null = null;
  let bpmToken = 0;
  let transposeTimer: number | null = null;
  let transposeToken = 0;
  let resumeAfterTranspose = false;
  let isEditingBpm = false;

  const getWarpPercent = () => Math.max(1, Math.round((currentBpm / baseBpm) * 100));

  const controlsBar = getControlsBarTemplate(doc).cloneNode(true) as HTMLDivElement;
  const playPauseBtn = controlsBar.querySelector('[data-action="play"]') as HTMLButtonElement;
  const stopBtn = controlsBar.querySelector('[data-action="stop"]') as HTMLButtonElement;
  const restartBtn = controlsBar.querySelector('[data-action="restart"]') as HTMLButtonElement;
  const currentTimeEl = controlsBar.querySelector('[data-role="current-time"]') as HTMLSpanElement;
  const progressSlider = controlsBar.querySelector('[data-role="progress"]') as HTMLInputElement;
  const durationEl = controlsBar.querySelector('[data-role="duration"]') as HTMLSpanElement;
  const bpmLabel = controlsBar.querySelector('[data-action="bpm-reset"]') as HTMLSpanElement;
  const bpmDecBtn = controlsBar.querySelector('[data-action="bpm-dec"]') as HTMLButtonElement;
  const bpmValueEl = controlsBar.querySelector('[data-action="bpm-edit"]') as HTMLSpanElement;
  const bpmIncBtn = controlsBar.querySelector('[data-action="bpm-inc"]') as HTMLButtonElement;
  const transposeDecBtn = controlsBar.querySelector('[data-action="transpose-dec"]') as HTMLButtonElement;
  const transposeValueEl = controlsBar.querySelector('[data-role="transpose-value"]') as HTMLSpanElement;
  const transposeIncBtn = controlsBar.querySelector('[data-action="transpose-inc"]') as HTMLButtonElement;

  bpmLabel.title = `Reset BPM to ${baseBpm}`;
  bpmValueEl.textContent = String(currentBpm);
  bpmValueEl.setAttribute('aria-valuenow', String(currentBpm));
  bpmDecBtn.disabled = currentBpm <= MIN_BPM;
  bpmIncBtn.disabled = currentBpm >= MAX_BPM;

  wrapper.appendChild(controlsBar);

  const clearHighlights = () => {
    highlightedElements.forEach((el) => {
      try {
        el.classList.remove('abcjs-highlight');
      } catch {
        // ignore
      }
    });
    highlightedElements = [];
  };

  const syncDurationUI = () => {
    if (!synthController?.midiBuffer) return;
    totalDuration = synthController.midiBuffer.duration || totalDuration || 0;
    if (totalDuration > 0) {
      progressSlider.max = totalDuration.toString();
      durationEl.textContent = formatTime(totalDuration);
      const pct = synthController.percent || 0;
      const curTime = pct * totalDuration;
      currentTimeEl.textContent = formatTime(curTime);
      progressSlider.value = curTime.toString();
    }
  };

  function updateControlsUI() {
    if (playbackState === 'playing') {
      if (lastPlayIcon !== 'pause') {
        setButtonIcon(playPauseBtn, createPauseIcon());
        lastPlayIcon = 'pause';
      }
      playPauseBtn.title = 'Pause';
      stopBtn.disabled = false;
      restartBtn.disabled = false;
      progressSlider.disabled = false;
    } else if (playbackState === 'paused') {
      if (lastPlayIcon !== 'play') {
        setButtonIcon(playPauseBtn, createPlayIcon());
        lastPlayIcon = 'play';
      }
      playPauseBtn.title = 'Play';
      stopBtn.disabled = false;
      restartBtn.disabled = false;
      progressSlider.disabled = false;
    } else if (playbackState === 'loading') {
      if (lastPlayIcon !== 'play') {
        setButtonIcon(playPauseBtn, createPlayIcon());
        lastPlayIcon = 'play';
      }
      playPauseBtn.title = 'Loading...';
      stopBtn.disabled = true;
      restartBtn.disabled = true;
      progressSlider.disabled = true;
    } else {
      if (lastPlayIcon !== 'play') {
        setButtonIcon(playPauseBtn, createPlayIcon());
        lastPlayIcon = 'play';
      }
      playPauseBtn.title = 'Play';
      stopBtn.disabled = true;
      restartBtn.disabled = true;
      progressSlider.disabled = true;
      progressSlider.value = '0';
      currentTimeEl.textContent = '0:00';
    }
  }

  const syncProgress = () => {
    if (synthController && synthController.midiBuffer) {
      syncDurationUI();
    }
    if (playbackState === 'playing') {
      animId = window.requestAnimationFrame(syncProgress);
    }
  };

  const stopPlayback = () => {
    resumeAfterTranspose = false;
    if (synthController) {
      try {
        synthController.pause();
        synthController.isStarted = false;
        synthController.restart();
      } catch {
        // ignore
      }
    }
    clearHighlights();
    playbackState = 'idle';
    updateControlsUI();
    if (animId) {
      window.cancelAnimationFrame(animId);
      animId = null;
    }
  };

  const rerenderSheetForTranspose = (): boolean => {
    if (transposeSteps === renderedTransposeSteps) return true;
    clearHighlights();
    try {
      const renderResult = renderAbc(sheetContainer, trimmedSource, {
        responsive: 'resize',
        add_classes: true,
        visualTranspose: transposeSteps,
      });
      if (renderResult && renderResult.length > 0) {
        visualObj = renderResult[0];
      }
      renderedTransposeSteps = transposeSteps;
      return true;
    } catch (err) {
      console.error('AbcJS transpose render error:', err);
      return false;
    }
  };

  const initSynth = async (): Promise<AbcSynthController | null> => {
    if (synthController) return synthController;

    const AudioCtx = window.AudioContext
      || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioContext || audioContext.state === 'closed') {
      audioContext = new AudioCtx();
    }
    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    const abcSynth = _abcSynth ?? await getAbcSynth();
    if (abcSynth.registerAudioContext) {
      abcSynth.registerAudioContext(audioContext);
    }

    const sc = new abcSynth.SynthController() as AbcSynthController;

    const cursorControl: CursorControl = {
      onStart: () => {
        clearHighlights();
      },
      onEvent: (ev: NoteTimingEvent) => {
        clearHighlights();
        if ('elements' in ev && Array.isArray(ev.elements)) {
          ev.elements.forEach((group: unknown) => {
            if (Array.isArray(group)) {
              group.forEach((el: SVGElement) => {
                if (el && el.classList) {
                  el.classList.add('abcjs-highlight');
                  highlightedElements.push(el);
                }
              });
            }
          });
        }
      },
      onFinished: () => {
        clearHighlights();
        playbackState = 'idle';
        updateControlsUI();
        if (animId) {
          window.cancelAnimationFrame(animId);
          animId = null;
        }
      },
    };

    if (!visualObj) return null;
    sc.load(audioControllerContainer, cursorControl, {
      displayPlay: false,
      displayProgress: false,
    });
    const audioParams = transposeSteps !== 0 ? { midiTranspose: transposeSteps } : {};
    await sc.setTune(visualObj, false, audioParams);

    const warp = getWarpPercent();
    if (warp !== 100) {
      await sc.setWarp(warp);
    }

    synthController = sc;
    totalDuration = sc.midiBuffer?.duration || 0;
    if (totalDuration > 0) {
      durationEl.textContent = formatTime(totalDuration);
      progressSlider.max = totalDuration.toString();
    }
    return sc;
  };

  const applyBpm = (nextBpm: number) => {
    const clamped = clamp(Math.round(nextBpm), MIN_BPM, MAX_BPM);
    currentBpm = clamped;
    bpmValueEl.textContent = String(currentBpm);
    bpmValueEl.setAttribute('aria-valuenow', String(currentBpm));
    bpmDecBtn.disabled = currentBpm <= MIN_BPM;
    bpmIncBtn.disabled = currentBpm >= MAX_BPM;

    if (!synthController) return;

    const token = ++bpmToken;
    if (bpmTimer !== null) {
      window.clearTimeout(bpmTimer);
    }
    bpmTimer = window.setTimeout(() => {
      bpmTimer = null;
      void (async () => {
        if (!synthController || token !== bpmToken) return;
        try {
          await synthController.setWarp(getWarpPercent());
          if (token !== bpmToken) return;
          syncDurationUI();
        } catch (err) {
          console.error('AbcJS BPM update error:', err);
        }
      })();
    }, CONTROL_UPDATE_DEBOUNCE_MS);
  };

  const applyTranspose = (nextSteps: number) => {
    const clamped = clamp(Math.round(nextSteps), MIN_TRANSPOSE, MAX_TRANSPOSE);
    if (clamped === transposeSteps) return;
    transposeSteps = clamped;
    transposeValueEl.textContent = formatTranspose(transposeSteps);
    transposeValueEl.classList.toggle('is-active', transposeSteps !== 0);
    transposeDecBtn.disabled = transposeSteps <= MIN_TRANSPOSE;
    transposeIncBtn.disabled = transposeSteps >= MAX_TRANSPOSE;

    if (playbackState === 'playing' && synthController) {
      resumeAfterTranspose = true;
      synthController.pause();
      synthController.isStarted = false;
      if (animId) {
        window.cancelAnimationFrame(animId);
        animId = null;
      }
      playbackState = 'paused';
      updateControlsUI();
    }

    const token = ++transposeToken;
    if (transposeTimer !== null) {
      window.clearTimeout(transposeTimer);
    }
    transposeTimer = window.setTimeout(() => {
      transposeTimer = null;
      void (async () => {
        if (token !== transposeToken) return;
        if (!rerenderSheetForTranspose() || !synthController || !visualObj) return;

        try {
          const prevPercent = synthController.percent || 0;
          const hadActivePosition = resumeAfterTranspose || playbackState === 'paused';
          const audioParams = transposeSteps !== 0 ? { midiTranspose: transposeSteps } : {};
          synthController.warp = getWarpPercent();

          await synthController.setTune(visualObj, hadActivePosition, audioParams);
          if (token !== transposeToken) return;

          if (hadActivePosition) {
            synthController.seek(prevPercent);
            syncDurationUI();
          } else {
            totalDuration = synthController.midiBuffer?.duration || totalDuration;
            if (totalDuration > 0) {
              durationEl.textContent = formatTime(totalDuration);
              progressSlider.max = totalDuration.toString();
            }
          }

          if (resumeAfterTranspose) {
            resumeAfterTranspose = false;
            playbackState = 'playing';
            updateControlsUI();
            synthController.play();
            animId = window.requestAnimationFrame(syncProgress);
          }
        } catch (err) {
          resumeAfterTranspose = false;
          console.error('AbcJS transpose audio sync error:', err);
        }
      })();
    }, CONTROL_UPDATE_DEBOUNCE_MS);
  };

  const openBpmEditor = () => {
    if (isEditingBpm) return;
    isEditingBpm = true;

    const input = doc.createElement('input');
    input.type = 'number';
    input.className = 'abcjs-bpm-input';
    input.min = String(MIN_BPM);
    input.max = String(MAX_BPM);
    input.step = '1';
    input.value = String(currentBpm);
    input.title = 'Tempo (BPM)';
    input.setAttribute('aria-label', 'Tempo (BPM)');

    let finished = false;
    const closeEditor = (commit: boolean) => {
      if (finished) return;
      finished = true;
      isEditingBpm = false;
      if (commit) {
        const parsed = parseInt(input.value, 10);
        if (!Number.isNaN(parsed)) {
          applyBpm(parsed);
        }
      }
      input.replaceWith(bpmValueEl);
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        closeEditor(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeEditor(false);
      }
    });
    input.addEventListener('change', () => closeEditor(true));
    input.addEventListener('blur', () => closeEditor(true));

    bpmValueEl.replaceWith(input);
    input.focus();
    input.select();
  };

  const handlePlayPause = () => {
    if (!visualObj) return;

    if (playbackState === 'playing') {
      resumeAfterTranspose = false;
      if (synthController) {
        synthController.pause();
        synthController.isStarted = false;
      }
      playbackState = 'paused';
      updateControlsUI();
      if (animId) {
        window.cancelAnimationFrame(animId);
        animId = null;
      }
      return;
    }

    if (playbackState === 'paused' && synthController) {
      resumeAfterTranspose = false;
      playbackState = 'playing';
      updateControlsUI();
      synthController.play();
      animId = window.requestAnimationFrame(syncProgress);
      return;
    }

    if (playbackState === 'loading') return;

    // Flush any pending transpose re-render before initializing synth
    if (transposeTimer !== null) {
      window.clearTimeout(transposeTimer);
      transposeTimer = null;
      transposeToken++;
      rerenderSheetForTranspose();
    }

    playbackState = 'loading';
    updateControlsUI();
    void (async () => {
      try {
        const sc = await initSynth();
        if (!sc) {
          playbackState = 'idle';
          updateControlsUI();
          return;
        }
        playbackState = 'playing';
        updateControlsUI();
        sc.play();
        totalDuration = sc.midiBuffer?.duration || totalDuration;
        if (totalDuration > 0) {
          durationEl.textContent = formatTime(totalDuration);
          progressSlider.max = totalDuration.toString();
        }
        animId = window.requestAnimationFrame(syncProgress);
      } catch (err) {
        console.error('AbcJS playback error:', err);
        stopPlayback();
      }
    })();
  };

  const handleDownloadMidi = () => {
    void (async () => {
      try {
        const abcSynth = _abcSynth ?? await getAbcSynth();
        const midiOptions: import('abcjs').MidiFileOptions & { bpm: number } = {
          midiOutputType: 'encoded',
          midiTranspose: transposeSteps,
          bpm: currentBpm,
        };
        const midiData: unknown = abcSynth.getMidiFile(trimmedSource, midiOptions) as unknown;
        if (!midiData) return;
        const dataUrl = Array.isArray(midiData)
          ? (midiData as unknown[])[0]
          : midiData;
        if (typeof dataUrl !== 'string') return;
        const a = doc.createElement('a');
        a.href = dataUrl;
        a.download = 'sheet-music.midi';
        doc.body.appendChild(a);
        a.click();
        doc.body.removeChild(a);
      } catch (err) {
        console.error('MIDI export failed', err);
      }
    })();
  };

  // Single delegated click listener for all control buttons/labels
  controlsBar.addEventListener('click', (e) => {
    e.stopPropagation();
    const actionEl = (e.target as Element | null)?.closest('[data-action]');
    const action = actionEl?.getAttribute('data-action');
    if (!action) return;

    switch (action) {
      case 'play':
        handlePlayPause();
        break;
      case 'stop':
        stopPlayback();
        break;
      case 'restart':
        clearHighlights();
        if (synthController) {
          synthController.seek(0);
          currentTimeEl.textContent = '0:00';
          progressSlider.value = '0';
          if (playbackState !== 'playing') {
            playbackState = 'playing';
            updateControlsUI();
            synthController.play();
            animId = window.requestAnimationFrame(syncProgress);
          }
        }
        break;
      case 'bpm-dec':
        applyBpm(currentBpm - BPM_STEP);
        break;
      case 'bpm-inc':
        applyBpm(currentBpm + BPM_STEP);
        break;
      case 'bpm-reset':
        applyBpm(baseBpm);
        break;
      case 'bpm-edit':
        openBpmEditor();
        break;
      case 'transpose-dec':
        applyTranspose(transposeSteps - 1);
        break;
      case 'transpose-inc':
        applyTranspose(transposeSteps + 1);
        break;
      case 'transpose-reset':
        applyTranspose(0);
        break;
      case 'download':
        handleDownloadMidi();
        break;
    }
  });

  bpmValueEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openBpmEditor();
    }
  });

  progressSlider.addEventListener('input', () => {
    const val = parseFloat(progressSlider.value);
    currentTimeEl.textContent = formatTime(val);
    if (synthController && totalDuration > 0) {
      clearHighlights();
      synthController.seek(val / totalDuration);
    }
  });
}