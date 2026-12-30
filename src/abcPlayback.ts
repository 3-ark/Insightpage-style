import type { CursorControl, NoteTimingEvent, TuneObject } from 'abcjs';
import { setButtonIcon } from './shared/svgIcons';
import { AbcTransposeController } from './abcTranspose';
import type { TransposeSynthController } from './abcTranspose';
import { createAbcControlsBar, createPauseIcon, createPlayIcon } from './abcControlsUI';
import { downloadAbcMidi, getAbcSynth, getLoadedAbcSynth } from './abcSynthLoader';

const MIN_BPM = 20;
const MAX_BPM = 400;
const BPM_STEP = 5;
const CONTROL_UPDATE_DEBOUNCE_MS = 80;

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

interface AbcSynthController extends TransposeSynthController {
  midiBuffer?: { duration?: number };
}

type AbcRenderFn = typeof import('abcjs')['renderAbc'];

function formatTime(seconds: number): string {
  if (isNaN(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
}

export function setupAbcPlayback(
  doc: Document,
  wrapper: HTMLDivElement,
  sheetContainer: HTMLDivElement,
  audioControllerContainer: HTMLDivElement,
  trimmedSource: string,
  initialVisualObj: TuneObject | null,
  renderAbc: AbcRenderFn,
): () => void {
  let visualObj = initialVisualObj;
  // Audio Context and Synth Controller state
  let synthController: AbcSynthController | null = null;
  let audioContext: AudioContext | null = null;
  let playbackState: 'idle' | 'loading' | 'playing' | 'paused' = 'idle';
  let totalDuration = 0;
  let animId: number | null = null;
  let highlightedElements: SVGElement[] = [];
  let lastPlayIcon: 'play' | 'pause' = 'play';
  let lastDurationValue = -1;
  let lastDurationText = '0:00';
  let lastCurrentTimeText = '0:00';
  let isDestroyed = false;

  const rawBpm = visualObj?.getBpm?.();
  const baseBpm = typeof rawBpm === 'number' && Number.isFinite(rawBpm) && rawBpm > 0
    ? clamp(Math.round(rawBpm), MIN_BPM, MAX_BPM)
    : 120;
  let currentBpm = baseBpm;

  let bpmTimer: number | null = null;
  let bpmToken = 0;
  let isEditingBpm = false;

  const getWarpPercent = () => Math.max(1, Math.round((currentBpm / baseBpm) * 100));

  const {
    controlsBar,
    playPauseBtn,
    stopBtn,
    restartBtn,
    currentTimeEl,
    progressSlider,
    durationEl,
    bpmLabel,
    bpmDecBtn,
    bpmValueEl,
    bpmIncBtn,
    transposeDecBtn,
    transposeValueEl,
    transposeIncBtn,
  } = createAbcControlsBar(doc, BPM_STEP);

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

  const updateDurationDisplay = (nextDuration: number) => {
    if (nextDuration <= 0 || nextDuration === lastDurationValue) return;
    lastDurationValue = nextDuration;
    progressSlider.max = nextDuration.toString();
    const formattedDuration = formatTime(nextDuration);
    if (formattedDuration !== lastDurationText) {
      lastDurationText = formattedDuration;
      durationEl.textContent = formattedDuration;
    }
  };

  const updateCurrentTimeDisplay = (seconds: number) => {
    const formattedCurrent = formatTime(seconds);
    if (formattedCurrent !== lastCurrentTimeText) {
      lastCurrentTimeText = formattedCurrent;
      currentTimeEl.textContent = formattedCurrent;
    }
  };

  const syncDurationUI = () => {
    if (!synthController?.midiBuffer) return;
    totalDuration = synthController.midiBuffer.duration || totalDuration || 0;
    if (totalDuration > 0) {
      updateDurationDisplay(totalDuration);
      const pct = synthController.percent || 0;
      const curTime = pct * totalDuration;
      updateCurrentTimeDisplay(curTime);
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
      updateCurrentTimeDisplay(0);
    }
  }

  const syncProgress = () => {
    if (isDestroyed) {
      animId = null;
      return;
    }
    if (synthController && synthController.midiBuffer) {
      syncDurationUI();
    }
    if (playbackState === 'playing') {
      animId = window.requestAnimationFrame(syncProgress);
    }
  };

  const transposeController = new AbcTransposeController({
    getSynthController: () => synthController,
    getVisualObj: () => visualObj,
    setVisualObj: (nextVisualObj) => { visualObj = nextVisualObj; },
    renderSheet: (steps) => {
      // Render off-DOM first, then swap atomically to prevent blank flashes or height jumps.
      const tempContainer = createDiv();
      const renderResult = renderAbc(tempContainer, trimmedSource, {
        responsive: 'resize',
        add_classes: true,
        visualTranspose: steps,
      });
      if (tempContainer.childNodes.length > 0) {
        if (typeof sheetContainer.replaceChildren === 'function') {
          sheetContainer.replaceChildren(...Array.from(tempContainer.childNodes));
        } else {
          sheetContainer.textContent = '';
          while (tempContainer.firstChild) {
            sheetContainer.appendChild(tempContainer.firstChild);
          }
        }
      }
      return renderResult?.[0] ?? null;
    },
    getPlaybackState: () => playbackState,
    setPlaybackState: (state) => { playbackState = state; },
    getWarpPercent,
    clearHighlights,
    updateControlsUI,
    syncDurationUI,
    syncIdleDuration: () => {
      if (!synthController) return;
      totalDuration = synthController.midiBuffer?.duration || totalDuration;
      updateDurationDisplay(totalDuration);
    },
    startProgress: () => { animId = window.requestAnimationFrame(syncProgress); },
    stopProgress: () => {
      if (animId) {
        window.cancelAnimationFrame(animId);
        animId = null;
      }
    },
    valueEl: transposeValueEl,
    decrementButton: transposeDecBtn,
    incrementButton: transposeIncBtn,
  });

  const stopPlayback = () => {
    transposeController.cancelResume();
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

  const initSynth = async (): Promise<AbcSynthController | null> => {
    if (synthController) return synthController;
    if (isDestroyed) return null;

    const AudioCtx = window.AudioContext
      || (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    if (!audioContext || audioContext.state === 'closed') {
      audioContext = new AudioCtx();
    }
    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }
    if (isDestroyed) return null;

    const abcSynth = getLoadedAbcSynth() ?? await getAbcSynth();
    if (isDestroyed) return null;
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
    sc.warp = getWarpPercent();
    const transposeSteps = transposeController.getSteps();
    const audioParams = transposeSteps !== 0 ? { midiTranspose: transposeSteps } : {};
    await sc.setTune(visualObj, false, audioParams);
    if (isDestroyed) {
      try {
        sc.pause();
        sc.isStarted = false;
      } catch {
        // ignore
      }
      return null;
    }

    synthController = sc;
    totalDuration = sc.midiBuffer?.duration || 0;
    updateDurationDisplay(totalDuration);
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

  const applyTranspose = (nextSteps: number) => transposeController.apply(nextSteps);

  const openBpmEditor = () => {
    if (isEditingBpm) return;
    isEditingBpm = true;

    const input = createEl('input');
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
      transposeController.cancelResume();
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
      transposeController.cancelResume();
      playbackState = 'playing';
      updateControlsUI();
      synthController.play();
      animId = window.requestAnimationFrame(syncProgress);
      return;
    }

    if (playbackState === 'loading') return;

    // Flush any pending transpose re-render before initializing synth
    transposeController.flushPendingRender();

    playbackState = 'loading';
    updateControlsUI();
    void (async () => {
      try {
        const sc = await initSynth();
        if (isDestroyed) return;
        if (!sc) {
          playbackState = 'idle';
          updateControlsUI();
          return;
        }
        playbackState = 'playing';
        updateControlsUI();
        sc.play();
        totalDuration = sc.midiBuffer?.duration || totalDuration;
        updateDurationDisplay(totalDuration);
        if (isDestroyed) return;
        animId = window.requestAnimationFrame(syncProgress);
      } catch (err) {
        console.error('AbcJS playback error:', err);
        stopPlayback();
      }
    })();
  };

  const handleDownloadMidi = () => {
    void downloadAbcMidi(doc, trimmedSource, transposeController.getSteps(), currentBpm).catch((err) => {
      console.error('MIDI export failed', err);
    });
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
        applyTranspose(transposeController.getSteps() - 1);
        break;
      case 'transpose-inc':
        applyTranspose(transposeController.getSteps() + 1);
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
    updateCurrentTimeDisplay(val);
    if (synthController && totalDuration > 0) {
      clearHighlights();
      synthController.seek(val / totalDuration);
    }
  });

  return () => {
    isDestroyed = true;
    bpmToken++;
    if (bpmTimer !== null) {
      window.clearTimeout(bpmTimer);
      bpmTimer = null;
    }
    transposeController.destroy();
    stopPlayback();
    if (audioContext && audioContext.state !== 'closed' && typeof audioContext.close === 'function') {
      void audioContext.close().catch(() => {
        // ignore close errors
      });
    }
    audioContext = null;
    synthController = null;
  };
}
