import type { TuneObject } from 'abcjs';
import { setupAbcPlayback } from './abcPlayback';

type AbcRenderFn = typeof import('abcjs')['renderAbc'];

function getActiveDocument(): Document {
  if (typeof window === 'undefined') {
    throw new Error('Document unavailable');
  }
  return window.document;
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
let pendingRenders = 0;

function enqueueRender<T>(task: () => Promise<T> | T): Promise<T> {
  const shouldYield = pendingRenders > 0;
  pendingRenders++;
  const run = activeRenderTail.then(async () => {
    if (shouldYield) {
      await yieldFrame();
    }
    return await task();
  });
  activeRenderTail = run.then(
    () => { pendingRenders = Math.max(0, pendingRenders - 1); },
    () => { pendingRenders = Math.max(0, pendingRenders - 1); }
  );
  return run;
}

export async function renderAbcBlock(source: string, container: HTMLElement): Promise<() => void> {
  const doc = getActiveDocument();
  const renderAbc = _renderAbc ?? await getRenderAbc();
  const trimmedSource = source.trim();

  const wrapper = createDiv();
  wrapper.className = 'abcjs-wrapper';

  const sheetContainer = createDiv();
  sheetContainer.className = 'abcjs-sheet-container';

  const audioControllerContainer = createDiv();
  audioControllerContainer.className = 'abcjs-audio-controller';
  audioControllerContainer.hidden = true;

  wrapper.appendChild(sheetContainer);
  wrapper.appendChild(audioControllerContainer);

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
    const errDiv = createDiv();
    errDiv.className = 'chart-error';
    errDiv.textContent = `ABC Render Error: ${String(err)}`;
    container.appendChild(errDiv);
    return () => {};
  }

  // Attach controls before mounting wrapper so sheet + controls enter the DOM atomically.
  const cleanup = setupAbcPlayback(
    doc,
    wrapper,
    sheetContainer,
    audioControllerContainer,
    trimmedSource,
    visualObj,
    renderAbc,
  );
  container.appendChild(wrapper);
  return cleanup;
}
