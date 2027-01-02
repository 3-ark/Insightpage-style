import type {
  Menu,
  Editor,
  MarkdownPostProcessorContext,
  MarkdownFileInfo,
} from 'obsidian';
import {
  MarkdownRenderChild,
  MarkdownView,
  Plugin,
  parseYaml,
  sanitizeHTMLToDom,
} from 'obsidian';

import type Renderer from './chartRenderer';
import { getPlot, getD3, setPlot, setD3 } from './charts/plotInstance';
import type {
  ChartPluginSettings,
  CodeBlockProcessorKey,
} from './constants/settingsConstants';
import {
  DEFAULT_SETTINGS,
  getPrimaryChartLanguage,
  normalizeCodeBlockLanguages,
} from './constants/settingsConstants';
import { renderError } from 'src/util';
import { processCommentCallouts } from 'src/commentCallout';
import { setHtmlSanitizer } from 'src/htmlSanitizer';
import {
  processSubscriptSuperscript,
  subscriptSuperscriptEditorExtension,
} from 'src/subscriptSuperscript';

declare global {
  interface Window {
    Plot?: Promise<typeof import('@observablehq/plot')>;
    d3?: Promise<typeof import('d3')>;
    L?: typeof import('leaflet');
    Leaflet?: typeof import('leaflet');
    renderChart?: (data: unknown, el: HTMLElement) => Promise<HTMLElement | SVGElement | null>;
  }
}

export default class ChartPlugin extends Plugin {
  settings!: ChartPluginSettings;
  renderer?: Renderer;
  private rendererPromise: Promise<Renderer> | null = null;

  async getRenderer(): Promise<Renderer> {
    if (this.renderer) return this.renderer;
    if (!this.rendererPromise) {
      this.rendererPromise = import('./chartRenderer').then(({ default: RendererClass }) => {
        if (!this.renderer) {
          this.renderer = new RendererClass(this);
        }
        return this.renderer;
      });
    }
    return this.rendererPromise;
  }

  postprocessor = async (
    content: string,
    el: HTMLElement,
    ctx: MarkdownPostProcessorContext
  ) => {
    let rawParsed: unknown;
    try {
      rawParsed = await parseYaml(content.replace(/\t/g, '    '));
    } catch (error) {
      renderError(error, el);
      return;
    }
    const data = (typeof rawParsed === 'object' && rawParsed !== null ? rawParsed : {}) as Record<string, unknown>;
    const hasExternalData = typeof data.data === 'string' && data.data.trim() !== '';
    if (!data.id && !hasExternalData) {
      const typeStr = typeof data.type === 'string' ? data.type : '';
      const chartType = typeStr.toLowerCase().trim().replace(/[-_\s]/g, '');
      const isScatter = ['scatter', 'point', 'points', 'scatterplot'].includes(chartType);
      const isSankey = chartType === 'sankey';

      if (!typeStr) {
        renderError('Missing chart type', el);
        return;
      }

      if (isScatter) {
        const hasSeries = (Array.isArray(data.series) && data.series.length > 0) ||
                          (Array.isArray(data.datasets) && data.datasets.length > 0);
        const hasData = Array.isArray(data.data) && data.data.length > 0;
        if (!hasSeries && !hasData) {
          renderError('Scatter chart requires series or data', el);
          return;
        }
      } else if (isSankey) {
        const hasFlows = Array.isArray(data.links) || Array.isArray(data.flows) || Array.isArray(data.series);
        if (!hasFlows) {
          renderError('Missing links or series for sankey diagram', el);
          return;
        }
      } else if (!data.labels || !data.series) {
        renderError('Missing type, labels or series', el);
        return;
      }
    }
    const typeStr = typeof data.type === 'string' ? data.type : '';
    if (data.bestFit === true && typeStr.toLowerCase() === 'line' && Array.isArray(data.series) && data.series.length > 0) {
      const seriesList = data.series as Array<Record<string, unknown>>;
      const seriesIndex = data.bestFitNumber !== undefined && !isNaN(Number(data.bestFitNumber))
        ? Math.min(Math.max(0, Number(data.bestFitNumber)), seriesList.length - 1)
        : 0;

      const targetSeries = seriesList[seriesIndex];
      const rawData = Array.isArray(targetSeries?.data) ? (targetSeries.data as unknown[]) : [];

      if (rawData.length > 0) {
        const n = rawData.length;
        const labels = Array.isArray(data.labels) ? (data.labels as unknown[]) : [];

        // Performance optimization: Single-pass linear regression calculation.
        // Check if labels form a valid numeric sequence while evaluating numerical x/y values,
        // avoiding repeated O(N) array mappings, Array.from, and labels.every passes.
        let isNumericLabels = labels.length === n;
        if (isNumericLabels) {
          for (let i = 0; i < n; i++) {
            const l = labels[i];
            if (!(typeof l === 'number' || (typeof l === 'string' && l !== '' && !isNaN(Number(l))))) {
              isNumericLabels = false;
              break;
            }
          }
        }

        const xVals = new Float64Array(n);
        let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0;

        for (let i = 0; i < n; i++) {
          const x = isNumericLabels ? Number(labels[i]) : i;
          const rawY = rawData[i];
          const y = typeof rawY === 'number' ? rawY : Number(rawY) || 0;

          xVals[i] = x;
          sumX += x;
          sumY += y;
          sumXY += x * y;
          sumX2 += x * x;
        }

        const denom = n * sumX2 - sumX * sumX;
        if (denom !== 0) {
          const slope = (n * sumXY - sumX * sumY) / denom;
          const intercept = (sumY - slope * sumX) / n;

          const fittedY = new Array(n);
          for (let i = 0; i < n; i++) {
            fittedY[i] = slope * xVals[i] + intercept;
          }

          const bestFitTitleStr = typeof data.bestFitTitle === 'string' ? data.bestFitTitle : '';
          const title = (bestFitTitleStr.trim() !== '' && bestFitTitleStr !== 'undefined')
            ? bestFitTitleStr
            : 'Line of Best Fit';

          seriesList.push({
            title,
            data: fittedY,
          });
        }
      }
    }
    const renderer = await this.getRenderer();
    await renderer.renderFromYaml(data, el, ctx);
  };

  async loadSettings() {
    const loadedData = (await this.loadData()) as Partial<ChartPluginSettings> | null;
    this.settings = {
      ...DEFAULT_SETTINGS,
      ...loadedData,
      colors: Array.isArray(loadedData?.colors)
        ? [...loadedData.colors]
        : [...DEFAULT_SETTINGS.colors],
      codeBlockLanguages: normalizeCodeBlockLanguages(loadedData?.codeBlockLanguages),
    };
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  async onload() {
    await this.loadSettings();

    setHtmlSanitizer(sanitizeHTMLToDom);

    // Expose lazily loaded Plot and D3 modules as promises.
    Object.defineProperty(window, 'Plot', {
      configurable: true,
      enumerable: false,
      get: () => getPlot(),
      set: (v: Promise<typeof import('@observablehq/plot')>) => {
        void v.then(setPlot).catch((error: unknown) => {
          console.error('Failed to set window.Plot', error);
        });
      },
    });
    Object.defineProperty(window, 'd3', {
      configurable: true,
      enumerable: false,
      get: () => getD3(),
      set: (v: Promise<typeof import('d3')>) => {
        void v.then(setD3).catch((error: unknown) => {
          console.error('Failed to set window.d3', error);
        });
      },
    });
    window.renderChart = async (data: unknown, el: HTMLElement) => {
      const renderer = await this.getRenderer();
      return await renderer.renderRaw(data, el);
    };

    this.registerMarkdownPostProcessor((el: HTMLElement, _ctx: MarkdownPostProcessorContext) => {
      processSubscriptSuperscript(el);
      processCommentCallouts(el);
    });
    this.registerEditorExtension(subscriptSuperscriptEditorExtension);

    const renderAdvancedChart = async (data: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
      const renderer = await this.getRenderer();
      try {
        const parsed = JSON.parse(data) as unknown;
        await renderer.renderRaw(parsed, el, ctx?.sourcePath ?? '');
      } catch {
        await renderer.renderRaw(data, el, ctx?.sourcePath ?? '');
      }
    };

    const renderJsChart = async (code: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
      const renderer = await this.getRenderer();
      await renderer.renderPlotJs(code, el, ctx);
    };

    const renderAbc = async (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
      let disposed = false;
      let cleanupAbc: (() => void) | null = null;
      const child = new MarkdownRenderChild(el);
      child.onunload = () => {
        disposed = true;
        if (cleanupAbc) {
          cleanupAbc();
          cleanupAbc = null;
        }
      };
      ctx.addChild(child);

      const { renderAbcBlock } = await import('./abcRenderer');
      if (disposed) return;
      const cleanup = await renderAbcBlock(source, el);
      if (disposed) {
        cleanup();
      } else {
        cleanupAbc = cleanup;
      }
    };

    const renderMap = async (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
      const { renderMapBlock } = await import('./mapRenderer');
      await renderMapBlock(source, el, ctx);
    };

    const renderTimeline = async (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => {
      const { renderTimelineBlock, setTimelineYamlParser } = await import('./timelineRenderer');
      setTimelineYamlParser(parseYaml);
      return await renderTimelineBlock(source, el, ctx, this.app);
    };

    const registeredLanguages = new Set<string>();
    const registerFor = (
      key: CodeBlockProcessorKey,
      handler: (source: string, el: HTMLElement, ctx: MarkdownPostProcessorContext) => Promise<void> | void
    ) => {
      for (const language of this.settings.codeBlockLanguages[key]) {
        if (registeredLanguages.has(language)) {
          console.warn(
            `InsightPage Style: duplicate code block language "${language}" configured for "${key}" was skipped.`
          );
          continue;
        }
        registeredLanguages.add(language);
        this.registerMarkdownCodeBlockProcessor(language, handler);
      }
    };

    registerFor('chart', this.postprocessor);
    registerFor('advancedChart', renderAdvancedChart);
    registerFor('plot', renderJsChart);
    registerFor('abc', renderAbc);
    registerFor('map', renderMap);
    registerFor('timeline', renderTimeline);

    const openCreationHelperModal = async (view: MarkdownView): Promise<void> => {
      const [{ CreationHelperModal }, renderer] = await Promise.all([
        import('./ui/creationHelperModal'),
        this.getRenderer(),
      ]);
      new CreationHelperModal(
        this.app,
        view,
        this.settings,
        renderer
      ).open();
    };

    // Defer non-critical UI setup (icons, commands, settings tab, editor menu event) until workspace is ready
    this.app.workspace.onLayoutReady(() => {
      void import('./ui/icons').then(({ addIcons }) => {
        addIcons();
      });

      void import('./ui/settingsTab').then(({ ChartSettingTab }) => {
        this.addSettingTab(new ChartSettingTab(this.app, this));
      });

      this.addCommand({
        id: 'creation-helper',
        name: 'Insert new Chart',
        checkCallback: (checking: boolean) => {
          const view = this.app.workspace.getActiveViewOfType(MarkdownView);
          if (view) {
            if (!checking) {
              void openCreationHelperModal(view);
            }
            return true;
          }
          return false;
        },
      });

      this.addCommand({
        id: 'chart-from-table-column',
        name: 'Create Chart from Table (Column oriented Layout)',
        editorCheckCallback: (
          checking: boolean,
          editor: Editor,
          ctx: MarkdownView | MarkdownFileInfo
        ) => {
          const selection = editor.getSelection();
          if (
            ctx instanceof MarkdownView &&
            selection.split('\n').length >= 3 &&
            selection.split('|').length >= 2
          ) {
            if (!checking) {
              const chartLanguage = getPrimaryChartLanguage(this.settings);
              void import('./chartFromTable').then(({ chartFromTable }) =>
                chartFromTable(editor, 'columns', chartLanguage)
              );
            }
            return true;
          }
          return false;
        },
      });

      this.addCommand({
        id: 'chart-from-table-row',
        name: 'Create Chart from Table (Row oriented Layout)',
        editorCheckCallback: (
          checking: boolean,
          editor: Editor,
          ctx: MarkdownView | MarkdownFileInfo
        ) => {
          if (
            ctx instanceof MarkdownView &&
            editor.getSelection().split('\n').length >= 3 &&
            editor.getSelection().split('|').length >= 2
          ) {
            if (!checking) {
              const chartLanguage = getPrimaryChartLanguage(this.settings);
              void import('./chartFromTable').then(({ chartFromTable }) =>
                chartFromTable(editor, 'rows', chartLanguage)
              );
            }
            return true;
          }
          return false;
        },
      });

      // Editor mode menu
      this.registerEvent(
        this.app.workspace.on(
          'editor-menu',
          (menu: Menu, _: Editor, view: MarkdownView | MarkdownFileInfo) => {
            if (view instanceof MarkdownView && this.settings.contextMenu) {
              menu.addItem((item) => {
                item
                  .setTitle('Insert Chart')
                  .setIcon('chart')
                  .onClick((_) => {
                    void openCreationHelperModal(view);
                  });
              });
            }
          }
        )
      );
    });
  }

  onunload() {
    try {
      Reflect.deleteProperty(window, 'Plot');
      Reflect.deleteProperty(window, 'd3');
      Reflect.deleteProperty(window, 'L');
      Reflect.deleteProperty(window, 'Leaflet');
      Reflect.deleteProperty(window, 'renderChart');
    } catch {
      // ignore
    }
  }
}
