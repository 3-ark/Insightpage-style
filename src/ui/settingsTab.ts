import {
  DEFAULT_CODE_BLOCK_LANGUAGES,
  DEFAULT_SETTINGS,
  findDuplicateCodeBlockLanguages,
  formatCodeBlockLanguageList,
  normalizeCodeBlockLanguages,
  parseCodeBlockLanguageList,
  type CodeBlockLanguagesSettings,
  type CodeBlockProcessorKey,
} from './../constants/settingsConstants';
import {
  App,
  PluginSettingTab,
  Setting,
  type SettingDefinitionItem,
  type SettingGroupItem,
} from 'obsidian';
import type ChartPlugin from '../main';

interface PickerOptions {
  parent: HTMLElement;
  onDone: (color: { hex: string }) => void | Promise<void>;
  popup: 'left';
  color: string;
  alpha: boolean;
}

interface VanillaPickerConstructor {
  new (options: PickerOptions): unknown;
}

interface VanillaPickerModule {
  default?: VanillaPickerConstructor;
}

let _Picker: VanillaPickerConstructor | null = null;
let pickerPromise: Promise<VanillaPickerConstructor> | null = null;
function getPicker(): Promise<VanillaPickerConstructor> {
  if (!_Picker) {
    if (!pickerPromise) {
      pickerPromise = import('vanilla-picker').then((loaded) => {
        const module = loaded as VanillaPickerModule | VanillaPickerConstructor;
        _Picker = typeof module === 'function'
          ? module
          : module.default ?? (module as unknown as VanillaPickerConstructor);
        return _Picker;
      });
    }
    return pickerPromise;
  }
  return Promise.resolve(_Picker);
}

interface CodeBlockLanguageFieldConfig {
  key: CodeBlockProcessorKey;
  name: string;
  desc: string;
}

const CODE_BLOCK_LANGUAGE_FIELDS: readonly CodeBlockLanguageFieldConfig[] = [
  {
    key: 'chart',
    name: 'YAML charts',
    desc: `Languages for YAML chart blocks. The first entry is also used when inserting charts. Default: ${formatCodeBlockLanguageList(DEFAULT_CODE_BLOCK_LANGUAGES.chart)}.`,
  },
  {
    key: 'plot',
    name: 'Observable Plot',
    desc: `Languages for JavaScript Observable Plot blocks. Default: ${formatCodeBlockLanguageList(DEFAULT_CODE_BLOCK_LANGUAGES.plot)}.`,
  },
  {
    key: 'abc',
    name: 'ABC sheet music',
    desc: `Languages for ABC notation blocks. Default: ${formatCodeBlockLanguageList(DEFAULT_CODE_BLOCK_LANGUAGES.abc)}.`,
  },
  {
    key: 'map',
    name: 'Maps',
    desc: `Languages for interactive Leaflet map blocks. Default: ${formatCodeBlockLanguageList(DEFAULT_CODE_BLOCK_LANGUAGES.map)}.`,
  },
  {
    key: 'timeline',
    name: 'Timelines',
    desc: `Languages for timeline blocks. Default: ${formatCodeBlockLanguageList(DEFAULT_CODE_BLOCK_LANGUAGES.timeline)}.`,
  },
];

const LANGUAGE_SAVE_DEBOUNCE_MS = 250;

const CODE_BLOCK_LANGUAGE_LABELS: Record<CodeBlockProcessorKey, string> = CODE_BLOCK_LANGUAGE_FIELDS.reduce(
  (acc, field) => {
    acc[field.key] = field.name;
    return acc;
  },
  {} as Record<CodeBlockProcessorKey, string>,
);

export class ChartSettingTab extends PluginSettingTab {
  plugin: ChartPlugin;
  private pendingLanguageSaves = new Map<CodeBlockProcessorKey, number>();
  private duplicateWarningEl: HTMLElement | null = null;

  constructor(app: App, plugin: ChartPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  refreshTab(): void {
    this.update();
  }

  override hide(): void {
    if (this.pendingLanguageSaves.size > 0) {
      for (const timer of this.pendingLanguageSaves.values()) {
        window.clearTimeout(timer);
      }
      this.pendingLanguageSaves.clear();
      void this.plugin.saveSettings();
    }
    super.hide?.();
  }

  private ensureCodeBlockLanguages(): CodeBlockLanguagesSettings {
    if (!this.plugin.settings.codeBlockLanguages) {
      this.plugin.settings.codeBlockLanguages = normalizeCodeBlockLanguages(undefined);
    }
    return this.plugin.settings.codeBlockLanguages;
  }

  private updateDuplicateWarning(): void {
    if (!this.duplicateWarningEl) return;
    const duplicates = findDuplicateCodeBlockLanguages(this.ensureCodeBlockLanguages());
    if (duplicates.length === 0) {
      this.duplicateWarningEl.textContent = '';
      this.duplicateWarningEl.hidden = true;
      return;
    }
    const summary = duplicates
      .map(({ language, keys }) => {
        const labels = keys.map((k) => CODE_BLOCK_LANGUAGE_LABELS[k]).join(', ');
        return `"${language}" (${labels})`;
      })
      .join('; ');
    this.duplicateWarningEl.textContent = `Duplicate code block languages detected: ${summary}. Only the first category will handle each duplicate.`;
    this.duplicateWarningEl.hidden = false;
  }

  private scheduleLanguageSave(key: CodeBlockProcessorKey): void {
    const existing = this.pendingLanguageSaves.get(key);
    if (existing !== undefined) {
      window.clearTimeout(existing);
    }
    const timer = window.setTimeout(() => {
      this.pendingLanguageSaves.delete(key);
      void this.plugin.saveSettings();
    }, LANGUAGE_SAVE_DEBOUNCE_MS);
    this.pendingLanguageSaves.set(key, timer);
  }

  private cancelLanguageSave(key: CodeBlockProcessorKey): void {
    const existing = this.pendingLanguageSaves.get(key);
    if (existing !== undefined) {
      window.clearTimeout(existing);
      this.pendingLanguageSaves.delete(key);
    }
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    const definitions: SettingDefinitionItem[] = [
      {
        name: 'Show button in context menu',
        desc: 'If enabled, you will see a button in your editor context menu to open the chart creator.',
        control: {
          type: 'toggle',
          key: 'contextMenu',
          defaultValue: this.plugin.settings.contextMenu,
        },
      },
      {
        name: 'Enable theme colors',
        desc: 'If your Obsidian theme (or snippet) provides colors you can use them instead.',
        control: {
          type: 'toggle',
          key: 'themeable',
          defaultValue: this.plugin.settings.themeable,
        },
      },
    ];

    if (!this.plugin.settings.themeable) {
      const descFrag = createFragment();
      const descP = descFrag.createEl('p', { cls: 'setting-item-description' });
      descP.append(
        'Set the Colors for your Charts. This will set the border Color and the inner Color will be the same, but with less opacity. This ensures better compatibility with Dark and Light Mode. ',
        'You can use any ',
        descP.createEl('a', {
          href: 'https://www.w3schools.com/cssref/css_colors.asp',
          text: 'valid CSS Color.',
        })
      );

      const colorItems: SettingGroupItem[] = [];

      this.plugin.settings.colors.forEach((color, idx) => {
        colorItems.push({
          name: `Color #${idx + 1}`,
          desc: 'This will be the border Color used in the Charts you create.',
          render: (setting: Setting) => {
            const nameEl = createFragment();
            nameEl.createSpan({ text: '●', attr: { style: `color: ${color}` } });
            nameEl.appendText(` Color #${idx + 1}`);
            setting.setName(nameEl);

            setting.addButton((btn) => {
              btn.setButtonText('Change Color');
              void getPicker().then((Picker) => {
                new Picker({
                  parent: btn.buttonEl,
                  onDone: async (col: { hex: string }) => {
                    this.plugin.settings.colors[idx] = col.hex;
                    await this.plugin.saveSettings();
                    this.refreshTab();
                  },
                  popup: 'left',
                  color: color,
                  alpha: false,
                });
              }).catch((error: unknown) => {
                console.error('Failed to load the color picker', error);
              });
            });

            setting.addExtraButton((btn) => {
              btn
                .setIcon('trash')
                .setTooltip('Remove')
                .onClick(async () => {
                  this.plugin.settings.colors.remove(color);
                  await this.plugin.saveSettings();
                  this.refreshTab();
                });
              if (this.plugin.settings.colors.length === 1) {
                btn.setDisabled(true);
              }
            });

            setting.addExtraButton((btn) => {
              btn
                .setIcon('reset')
                .setTooltip('Reset to default')
                .onClick(async () => {
                  this.plugin.settings.colors[idx] =
                    DEFAULT_SETTINGS.colors[idx] ?? '#ffffff';
                  await this.plugin.saveSettings();
                  this.refreshTab();
                });
            });
          },
        });
      });

      colorItems.push({
        name: 'Add Color',
        action: () => {
          this.addColor().catch((error: unknown) => {
            console.error('Failed to add chart color', error);
          });
        },
      });

      definitions.push({
        type: 'group',
        heading: 'Colors',
        desc: descFrag,
        items: colorItems,
      });
    }

    const languageItems: SettingGroupItem[] = CODE_BLOCK_LANGUAGE_FIELDS.map((field) => ({
      id: `code-block-language-${field.key}`,
      name: field.name,
      desc: field.desc,
      render: (setting: Setting) => {
        const current = this.ensureCodeBlockLanguages()[field.key]
          ?? DEFAULT_CODE_BLOCK_LANGUAGES[field.key];
        const placeholder = formatCodeBlockLanguageList(DEFAULT_CODE_BLOCK_LANGUAGES[field.key]);

        setting.addText((text) => {
          text
            .setPlaceholder(placeholder)
            .setValue(formatCodeBlockLanguageList(current))
            .onChange((value) => {
              this.ensureCodeBlockLanguages()[field.key] = parseCodeBlockLanguageList(value);
              this.updateDuplicateWarning();
              this.scheduleLanguageSave(field.key);
            });
        });

        setting.addExtraButton((btn) => {
          btn
            .setIcon('reset')
            .setTooltip('Reset to default')
            .onClick(async () => {
              this.cancelLanguageSave(field.key);
              this.ensureCodeBlockLanguages()[field.key] = [
                ...DEFAULT_CODE_BLOCK_LANGUAGES[field.key],
              ];
              this.updateDuplicateWarning();
              await this.plugin.saveSettings();
              this.refreshTab();
            });
        });
      },
    }));

    const langDescFrag = createFragment();
    langDescFrag.createEl('p', {
      cls: 'setting-item-description',
      text: 'Customize the fenced code block language names handled by each renderer. Enter comma-separated names (case-insensitive) or leave a field empty to disable it. Changes take effect after reloading the plugin or Obsidian.',
    });
    const warningEl = langDescFrag.createEl('p', {
      cls: 'setting-item-description insightpage-settings-warning',
    });
    warningEl.hidden = true;
    this.duplicateWarningEl = warningEl;
    this.updateDuplicateWarning();

    definitions.push({
      type: 'group',
      heading: 'Code block languages',
      desc: langDescFrag,
      items: languageItems,
    });

    return definitions;
  }

  getControlValue(key: string): unknown {
    if (key === 'contextMenu') return this.plugin.settings.contextMenu;
    if (key === 'themeable') return this.plugin.settings.themeable;
    return undefined;
  }

  async setControlValue(key: string, value: unknown): Promise<void> {
    if (key === 'contextMenu' && typeof value === 'boolean') {
      this.plugin.settings.contextMenu = value;
    } else if (key === 'themeable' && typeof value === 'boolean') {
      this.plugin.settings.themeable = value;
    } else {
      return;
    }
    await this.plugin.saveSettings();
    if (key === 'themeable') {
      this.refreshTab();
    }
  }

  private async addColor(): Promise<void> {
    this.plugin.settings.colors.push('#ffffff');
    await this.plugin.saveSettings();
    this.refreshTab();
  }
}
