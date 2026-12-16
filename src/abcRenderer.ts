import type { CursorControl, NoteTimingEvent, SynthObjectController, TuneObject } from 'abcjs';
import { createSvgIcon as createSharedSvgIcon, setButtonIcon } from './shared/svgIcons';

const MIN_BPM = 20;
const MAX_BPM = 400;
const BPM_STEP = 5;
const MIN_TRANSPOSE = -24;
const MAX_TRANSPOSE = 24;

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

interface AbcRenderModule {
  renderAbc: typeof import('abcjs')['renderAbc'];
  synth: typeof import('abcjs')['synth'];
}

let _abcjs: AbcRenderModule | null = null;
let abcjsPromise: Promise<AbcRenderModule> | null = null;
function getAbcjs(): Promise<AbcRenderModule> {
  if (!_abcjs) {
    if (!abcjsPromise) {
      abcjsPromise = import('abcjs').then((loaded) => {
        const module = loaded.default ?? loaded;
        _abcjs = module;
        return module;
      });
    }
    return abcjsPromise;
  }
  return Promise.resolve(_abcjs);
}

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

function createSvgIcon(
  attrs: Record<string, string>,
  children: Array<{ tag: string; attrs: Record<string, string> }>
): SVGSVGElement {
  return createSharedSvgIcon(getActiveDocument(), attrs, children);
}

function createPlayIcon(): SVGSVGElement {
  return createSvgIcon(
    { width: '16', height: '16', viewBox: '0 0 24 24', fill: 'currentColor', stroke: 'none' },
    [{ tag: 'polygon', attrs: { points: '6 3 20 12 6 21 6 3' } }]
  );
}

function createPauseIcon(): SVGSVGElement {
  return createSvgIcon(
    { width: '16', height: '16', viewBox: '0 0 24 24', fill: 'currentColor', stroke: 'none' },
    [
      { tag: 'rect', attrs: { x: '6', y: '4', width: '4', height: '16' } },
      { tag: 'rect', attrs: { x: '14', y: '4', width: '4', height: '16' } },
    ]
  );
}

function createStopIcon(): SVGSVGElement {
  return createSvgIcon(
    { width: '16', height: '16', viewBox: '0 0 24 24', fill: 'currentColor', stroke: 'none' },
    [{ tag: 'rect', attrs: { x: '5', y: '5', width: '14', height: '14', rx: '2' } }]
  );
}

function createRestartIcon(): SVGSVGElement {
  return createSvgIcon(
    { width: '16', height: '16', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' },
    [
      { tag: 'path', attrs: { d: 'M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8' } },
      { tag: 'path', attrs: { d: 'M3 3v5h5' } },
    ]
  );
}

function createDownloadIcon(): SVGSVGElement {
  return createSvgIcon(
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
    { width: '12', height: '12', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.5', 'stroke-linecap': 'round' },
    [{ tag: 'line', attrs: { x1: '5', y1: '12', x2: '19', y2: '12' } }]
  );
}

function createPlusIcon(): SVGSVGElement {
  return createSvgIcon(
    { width: '12', height: '12', viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '2.5', 'stroke-linecap': 'round' },
    [
      { tag: 'line', attrs: { x1: '12', y1: '5', x2: '12', y2: '19' } },
      { tag: 'line', attrs: { x1: '5', y1: '12', x2: '19', y2: '12' } },
    ]
  );
}

export async function renderAbcBlock(source: string, container: HTMLElement): Promise<void> {
  const abcjs = _abcjs ?? await getAbcjs();
  const trimmedSource = source.trim();
  const wrapper = createDiv();
  wrapper.className = 'abcjs-wrapper';

  const sheetContainer = createDiv();
  sheetContainer.className = 'abcjs-sheet-container';

  const audioControllerContainer = createDiv();
  audioControllerContainer.className = 'abcjs-audio-controller';
  audioControllerContainer.hidden = true;

  let visualObj: TuneObject | null = null;
  try {
    const renderResult = abcjs.renderAbc(sheetContainer, trimmedSource, {
      responsive: 'resize',
      add_classes: true,
    });
    if (renderResult && renderResult.length > 0) {
      visualObj = renderResult[0];
    }
  } catch (err) {
    const errDiv = createDiv();
    errDiv.className = 'chart-error';
    errDiv.textContent = `ABC Render Error: ${String(err)}`;
    container.appendChild(errDiv);
    return;
  }

  wrapper.appendChild(sheetContainer);
  wrapper.appendChild(audioControllerContainer);

  // Audio Context and Synth Controller state
  let synthController: AbcSynthController | null = null;
  let audioContext: AudioContext | null = null;
  let playbackState: 'idle' | 'loading' | 'playing' | 'paused' = 'idle';
  let totalDuration = 0;
  let animId: number | null = null;
  let highlightedElements: SVGElement[] = [];

  const rawBpm = visualObj?.getBpm?.();
  const baseBpm = typeof rawBpm === 'number' && Number.isFinite(rawBpm) && rawBpm > 0
    ? clamp(Math.round(rawBpm), MIN_BPM, MAX_BPM)
    : 120;
  let currentBpm = baseBpm;
  let transposeSteps = 0;
  const getWarpPercent = () => Math.max(1, Math.round((currentBpm / baseBpm) * 100));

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

  const stopPlayback = () => {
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

  const controlsBar = createDiv();
  controlsBar.className = 'abcjs-controls-bar';

  // Left controls group (Play / Stop / Restart)
  const leftBtns = createDiv();
  leftBtns.className = 'abcjs-left-controls';

  // Play / Pause Button
  const playPauseBtn = createEl('button');
  playPauseBtn.className = 'abcjs-btn abcjs-play-btn';
  playPauseBtn.title = 'Play';
  setButtonIcon(playPauseBtn, createPlayIcon());

  // Stop Button
  const stopBtn = createEl('button');
  stopBtn.className = 'abcjs-btn abcjs-stop-btn';
  stopBtn.title = 'Stop';
  setButtonIcon(stopBtn, createStopIcon());
  stopBtn.disabled = true;

  // Restart Button
  const restartBtn = createEl('button');
  restartBtn.className = 'abcjs-btn abcjs-restart-btn';
  restartBtn.title = 'Start from beginning';
  setButtonIcon(restartBtn, createRestartIcon());
  restartBtn.disabled = true;

  leftBtns.appendChild(playPauseBtn);
  leftBtns.appendChild(stopBtn);
  leftBtns.appendChild(restartBtn);

  // Progress container group (Time Label / Progress Slider / Duration Label)
  const progressContainer = createDiv();
  progressContainer.className = 'abcjs-progress-container';

  // Current Time Label
  const currentTimeEl = createSpan();
  currentTimeEl.className = 'abcjs-time-label';
  currentTimeEl.textContent = '0:00';

  // Progress Bar
  const progressSlider = createEl('input');
  progressSlider.type = 'range';
  progressSlider.className = 'abcjs-progress-slider';
  progressSlider.min = '0';
  progressSlider.max = '100';
  progressSlider.step = '0.1';
  progressSlider.value = '0';
  progressSlider.disabled = true;

  // Duration Label
  const durationEl = createSpan();
  durationEl.className = 'abcjs-time-label';
  durationEl.textContent = '0:00';

  progressContainer.appendChild(currentTimeEl);
  progressContainer.appendChild(progressSlider);
  progressContainer.appendChild(durationEl);

  // Right side buttons container
  const rightBtns = createDiv();
  rightBtns.className = 'abcjs-right-controls';

  // BPM Control
  const bpmControl = createDiv();
  bpmControl.className = 'abcjs-control-group abcjs-bpm-control';

  const bpmLabel = createSpan();
  bpmLabel.className = 'abcjs-control-label';
  bpmLabel.textContent = 'BPM';
  bpmLabel.title = `Reset BPM to ${baseBpm}`;

  const bpmDecBtn = createEl('button');
  bpmDecBtn.className = 'abcjs-btn abcjs-bpm-dec-btn';
  bpmDecBtn.title = `Decrease BPM by ${BPM_STEP}`;
  bpmDecBtn.setAttribute('aria-label', 'Decrease BPM');
  setButtonIcon(bpmDecBtn, createMinusIcon());

  const bpmInput = createEl('input');
  bpmInput.type = 'number';
  bpmInput.className = 'abcjs-bpm-input';
  bpmInput.min = String(MIN_BPM);
  bpmInput.max = String(MAX_BPM);
  bpmInput.step = '1';
  bpmInput.value = String(currentBpm);
  bpmInput.title = 'Tempo (BPM)';
  bpmInput.setAttribute('aria-label', 'Tempo (BPM)');

  const bpmIncBtn = createEl('button');
  bpmIncBtn.className = 'abcjs-btn abcjs-bpm-inc-btn';
  bpmIncBtn.title = `Increase BPM by ${BPM_STEP}`;
  bpmIncBtn.setAttribute('aria-label', 'Increase BPM');
  setButtonIcon(bpmIncBtn, createPlusIcon());

  bpmControl.appendChild(bpmLabel);
  bpmControl.appendChild(bpmDecBtn);
  bpmControl.appendChild(bpmInput);
  bpmControl.appendChild(bpmIncBtn);

  // Transpose Control
  const transposeControl = createDiv();
  transposeControl.className = 'abcjs-control-group abcjs-transpose-control';

  const transposeLabel = createSpan();
  transposeLabel.className = 'abcjs-control-label';
  transposeLabel.textContent = 'Key';
  transposeLabel.title = 'Reset transpose to 0';

  const transposeDecBtn = createEl('button');
  transposeDecBtn.className = 'abcjs-btn abcjs-transpose-dec-btn';
  transposeDecBtn.title = 'Transpose down 1 semitone';
  transposeDecBtn.setAttribute('aria-label', 'Transpose down');
  setButtonIcon(transposeDecBtn, createMinusIcon());

  const transposeValueEl = createSpan();
  transposeValueEl.className = 'abcjs-transpose-value';
  transposeValueEl.textContent = formatTranspose(transposeSteps);
  transposeValueEl.title = 'Semitones (click to reset)';

  const transposeIncBtn = createEl('button');
  transposeIncBtn.className = 'abcjs-btn abcjs-transpose-inc-btn';
  transposeIncBtn.title = 'Transpose up 1 semitone';
  transposeIncBtn.setAttribute('aria-label', 'Transpose up');
  setButtonIcon(transposeIncBtn, createPlusIcon());

  transposeControl.appendChild(transposeLabel);
  transposeControl.appendChild(transposeDecBtn);
  transposeControl.appendChild(transposeValueEl);
  transposeControl.appendChild(transposeIncBtn);

  // MIDI Download Button
  const downloadBtn = createEl('button');
  downloadBtn.className = 'abcjs-btn abcjs-download-btn';
  downloadBtn.title = 'Download MIDI';
  setButtonIcon(downloadBtn, createDownloadIcon());

  downloadBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    try {
      const target = visualObj ?? trimmedSource;
      const midiData: unknown = abcjs.synth.getMidiFile(target, {
        midiOutputType: 'encoded',
        midiTranspose: transposeSteps,
        qpm: currentBpm,
      }) as unknown;
      if (!midiData) return;
      const dataUrl = Array.isArray(midiData)
        ? (midiData as unknown[])[0]
        : midiData;
      if (typeof dataUrl !== 'string') return;
      const a = createEl('a');
      a.href = dataUrl;
      a.download = 'sheet-music.midi';
      getActiveDocument().body.appendChild(a);
      a.click();
      getActiveDocument().body.removeChild(a);
    } catch (err) {
      console.error('MIDI export failed', err);
    }
  });

  rightBtns.appendChild(bpmControl);
  rightBtns.appendChild(transposeControl);
  rightBtns.appendChild(downloadBtn);

  controlsBar.appendChild(leftBtns);
  controlsBar.appendChild(progressContainer);
  controlsBar.appendChild(rightBtns);

  wrapper.appendChild(controlsBar);
  container.appendChild(wrapper);

  function updateControlsUI() {
    if (playbackState === 'playing') {
      setButtonIcon(playPauseBtn, createPauseIcon());
      playPauseBtn.title = 'Pause';
      stopBtn.disabled = false;
      restartBtn.disabled = false;
      progressSlider.disabled = false;
    } else if (playbackState === 'paused') {
      setButtonIcon(playPauseBtn, createPlayIcon());
      playPauseBtn.title = 'Play';
      stopBtn.disabled = false;
      restartBtn.disabled = false;
      progressSlider.disabled = false;
    } else if (playbackState === 'loading') {
      setButtonIcon(playPauseBtn, createPlayIcon());
      playPauseBtn.title = 'Loading...';
      stopBtn.disabled = true;
      restartBtn.disabled = true;
      progressSlider.disabled = true;
    } else {
      setButtonIcon(playPauseBtn, createPlayIcon());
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
      totalDuration = synthController.midiBuffer.duration || totalDuration || 0;
      if (totalDuration > 0) {
        progressSlider.max = totalDuration.toString();
        durationEl.textContent = formatTime(totalDuration);
      }
      const pct = synthController.percent || 0;
      const curTime = pct * totalDuration;
      currentTimeEl.textContent = formatTime(curTime);
      progressSlider.value = curTime.toString();
    }
    if (playbackState === 'playing') {
      animId = window.requestAnimationFrame(syncProgress);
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

    if (abcjs.synth.registerAudioContext) {
      abcjs.synth.registerAudioContext(audioContext);
    }

    const sc = new abcjs.synth.SynthController() as AbcSynthController;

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
        if (animId) window.cancelAnimationFrame(animId);
      },
    };

    if (!visualObj) return null;
    sc.load(audioControllerContainer, cursorControl, {
      displayPlay: false,
      displayProgress: false,
    });
    const audioParams = transposeSteps !== 0 ? { midiTranspose: transposeSteps } : {};
    await sc.setTune(visualObj, false, audioParams);
    sc.warp = getWarpPercent();

    synthController = sc;
    totalDuration = sc.midiBuffer?.duration || 0;
    if (totalDuration > 0) {
      durationEl.textContent = formatTime(totalDuration);
      progressSlider.max = totalDuration.toString();
    }
    return sc;
  };

  playPauseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!visualObj) return;

    if (playbackState === 'playing') {
      if (synthController) {
        synthController.pause();
        synthController.isStarted = false;
      }
      playbackState = 'paused';
      updateControlsUI();
      if (animId) window.cancelAnimationFrame(animId);
      return;
    }

    if (playbackState === 'paused' && synthController) {
      playbackState = 'playing';
      updateControlsUI();
      synthController.play();
      animId = window.requestAnimationFrame(syncProgress);
      return;
    }

    // Idle: Initialize and play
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
        durationEl.textContent = formatTime(totalDuration);
        progressSlider.max = totalDuration.toString();
        animId = window.requestAnimationFrame(syncProgress);
      } catch (err) {
        console.error('AbcJS playback error:', err);
        stopPlayback();
      }
    })();
  });

  stopBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    stopPlayback();
  });

  restartBtn.addEventListener('click', (e) => {
    e.stopPropagation();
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
  });

  progressSlider.addEventListener('input', () => {
    const val = parseFloat(progressSlider.value);
    currentTimeEl.textContent = formatTime(val);
    if (synthController && totalDuration > 0) {
      clearHighlights();
      synthController.seek(val / totalDuration);
    }
  });

  const applyBpm = async (nextBpm: number) => {
    const clamped = clamp(Math.round(nextBpm), MIN_BPM, MAX_BPM);
    currentBpm = clamped;
    bpmInput.value = String(currentBpm);
    bpmDecBtn.disabled = currentBpm <= MIN_BPM;
    bpmIncBtn.disabled = currentBpm >= MAX_BPM;

    if (synthController) {
      try {
        await synthController.setWarp(getWarpPercent());
        totalDuration = synthController.midiBuffer?.duration || totalDuration;
        if (totalDuration > 0) {
          durationEl.textContent = formatTime(totalDuration);
          progressSlider.max = totalDuration.toString();
        }
      } catch (err) {
        console.error('AbcJS BPM update error:', err);
      }
    }
  };

  const applyTranspose = async (nextSteps: number) => {
    const clamped = clamp(Math.round(nextSteps), MIN_TRANSPOSE, MAX_TRANSPOSE);
    if (clamped === transposeSteps) return;
    transposeSteps = clamped;
    transposeValueEl.textContent = formatTranspose(transposeSteps);
    transposeValueEl.classList.toggle('is-active', transposeSteps !== 0);
    transposeDecBtn.disabled = transposeSteps <= MIN_TRANSPOSE;
    transposeIncBtn.disabled = transposeSteps >= MAX_TRANSPOSE;

    clearHighlights();
    try {
      const renderResult = abcjs.renderAbc(sheetContainer, trimmedSource, {
        responsive: 'resize',
        add_classes: true,
        visualTranspose: transposeSteps,
      });
      if (renderResult && renderResult.length > 0) {
        visualObj = renderResult[0];
      }
    } catch (err) {
      console.error('AbcJS transpose render error:', err);
      return;
    }

    if (synthController && visualObj) {
      try {
        const wasPlaying = playbackState === 'playing';
        const wasPaused = playbackState === 'paused';
        const prevPercent = synthController.percent || 0;
        if (wasPlaying) {
          synthController.pause();
          synthController.isStarted = false;
          if (animId) {
            window.cancelAnimationFrame(animId);
            animId = null;
          }
        }
        const audioParams = transposeSteps !== 0 ? { midiTranspose: transposeSteps } : {};
        synthController.warp = getWarpPercent();
        if (wasPlaying || wasPaused) {
          await synthController.setTune(visualObj, true, audioParams);
          totalDuration = synthController.midiBuffer?.duration || totalDuration;
          if (totalDuration > 0) {
            durationEl.textContent = formatTime(totalDuration);
            progressSlider.max = totalDuration.toString();
          }
          synthController.seek(prevPercent);
          if (wasPlaying) {
            playbackState = 'playing';
            updateControlsUI();
            synthController.play();
            animId = window.requestAnimationFrame(syncProgress);
          }
        } else {
          await synthController.setTune(visualObj, false, audioParams);
        }
      } catch (err) {
        console.error('AbcJS transpose audio sync error:', err);
      }
    }
  };

  bpmDecBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    void applyBpm(currentBpm - BPM_STEP);
  });

  bpmIncBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    void applyBpm(currentBpm + BPM_STEP);
  });

  bpmLabel.addEventListener('click', (e) => {
    e.stopPropagation();
    void applyBpm(baseBpm);
  });

  bpmInput.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  bpmInput.addEventListener('change', () => {
    const parsed = parseInt(bpmInput.value, 10);
    if (Number.isNaN(parsed)) {
      bpmInput.value = String(currentBpm);
      return;
    }
    void applyBpm(parsed);
  });

  bpmInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      bpmInput.blur();
    }
  });

  transposeDecBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    void applyTranspose(transposeSteps - 1);
  });

  transposeIncBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    void applyTranspose(transposeSteps + 1);
  });

  const resetTranspose = (e: Event) => {
    e.stopPropagation();
    void applyTranspose(0);
  };
  transposeLabel.addEventListener('click', resetTranspose);
  transposeValueEl.addEventListener('click', resetTranspose);
}
