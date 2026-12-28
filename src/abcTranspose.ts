import type { SynthObjectController, TuneObject } from 'abcjs';

const MIN_TRANSPOSE = -24;
const MAX_TRANSPOSE = 24;
const CONTROL_UPDATE_DEBOUNCE_MS = 80;

type PlaybackState = 'idle' | 'loading' | 'playing' | 'paused';

export interface TransposeSynthController extends SynthObjectController {
  isStarted?: boolean;
  percent?: number;
  warp?: number;
  seek(position: number): void;
  play(): void;
}

interface AbcTransposeOptions {
  getSynthController(): TransposeSynthController | null;
  getVisualObj(): TuneObject | null;
  setVisualObj(visualObj: TuneObject): void;
  renderSheet(steps: number): TuneObject | null;
  getPlaybackState(): PlaybackState;
  setPlaybackState(state: PlaybackState): void;
  getWarpPercent(): number;
  clearHighlights(): void;
  updateControlsUI(): void;
  syncDurationUI(): void;
  syncIdleDuration(): void;
  startProgress(): void;
  stopProgress(): void;
  valueEl: HTMLElement;
  decrementButton: HTMLButtonElement;
  incrementButton: HTMLButtonElement;
}

function formatTranspose(steps: number): string {
  return steps > 0 ? `+${steps}` : `${steps}`;
}

export class AbcTransposeController {
  private steps = 0;
  private renderedSteps = 0;
  private timer: number | null = null;
  private token = 0;
  private resumeAfterTranspose = false;

  constructor(private readonly options: AbcTransposeOptions) {}

  getSteps(): number {
    return this.steps;
  }

  cancelResume(): void {
    this.resumeAfterTranspose = false;
  }

  destroy(): void {
    this.resumeAfterTranspose = false;
    this.token++;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
  }

  flushPendingRender(): void {
    if (this.timer === null) return;
    window.clearTimeout(this.timer);
    this.timer = null;
    this.token++;
    this.rerenderSheet();
  }

  apply(nextSteps: number): void {
    const clamped = Math.min(MAX_TRANSPOSE, Math.max(MIN_TRANSPOSE, Math.round(nextSteps)));
    if (clamped === this.steps) return;

    this.steps = clamped;
    this.options.valueEl.textContent = formatTranspose(this.steps);
    this.options.valueEl.classList.toggle('is-active', this.steps !== 0);
    this.options.decrementButton.disabled = this.steps <= MIN_TRANSPOSE;
    this.options.incrementButton.disabled = this.steps >= MAX_TRANSPOSE;

    const synthController = this.options.getSynthController();
    if (this.options.getPlaybackState() === 'playing' && synthController) {
      this.resumeAfterTranspose = true;
      synthController.pause();
      synthController.isStarted = false;
      this.options.stopProgress();
      this.options.setPlaybackState('paused');
      this.options.updateControlsUI();
    }

    const token = ++this.token;
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
    }
    this.timer = window.setTimeout(() => {
      this.timer = null;
      void this.updateSynth(token);
    }, CONTROL_UPDATE_DEBOUNCE_MS);
  }

  private rerenderSheet(): boolean {
    if (this.steps === this.renderedSteps) return true;
    this.options.clearHighlights();
    try {
      const visualObj = this.options.renderSheet(this.steps);
      if (visualObj) {
        this.options.setVisualObj(visualObj);
      }
      this.renderedSteps = this.steps;
      return true;
    } catch (err) {
      console.error('AbcJS transpose render error:', err);
      return false;
    }
  }

  private async updateSynth(token: number): Promise<void> {
    if (token !== this.token) return;
    if (!this.rerenderSheet()) return;

    const synthController = this.options.getSynthController();
    const visualObj = this.options.getVisualObj();
    if (!synthController || !visualObj) return;

    try {
      const prevPercent = synthController.percent || 0;
      const hadActivePosition = this.resumeAfterTranspose || this.options.getPlaybackState() === 'paused';
      const audioParams = this.steps !== 0 ? { midiTranspose: this.steps } : {};
      synthController.warp = this.options.getWarpPercent();

      // Rebuild MIDI and timing callbacks for the newly rendered score.
      await synthController.setTune(visualObj, true, audioParams);
      if (token !== this.token) return;

      if (hadActivePosition) {
        synthController.seek(prevPercent);
        this.options.syncDurationUI();
      } else {
        this.options.syncIdleDuration();
      }

      if (this.resumeAfterTranspose) {
        this.resumeAfterTranspose = false;
        this.options.setPlaybackState('playing');
        this.options.updateControlsUI();
        synthController.play();
        this.options.startProgress();
      }
    } catch (err) {
      this.resumeAfterTranspose = false;
      console.error('AbcJS transpose audio sync error:', err);
    }
  }
}
