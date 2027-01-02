import { setupDomPolyfills } from './setupDom';
setupDomPolyfills();
import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import Module from 'node:module';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
  url: 'https://obsidian.md',
});
(globalThis as any).window = dom.window;
(globalThis as any).document = dom.window.document;
(globalThis as any).HTMLElement = dom.window.HTMLElement;
(globalThis as any).DocumentFragment = dom.window.DocumentFragment;
(globalThis as any).Node = dom.window.Node;
(globalThis as any).Element = dom.window.Element;
setupDomPolyfills(dom.window);

class MockSetting {
  settingEl: HTMLElement;
  infoEl: HTMLElement;
  nameEl: HTMLElement;
  descEl: HTMLElement;
  controlEl: HTMLElement;

  constructor(containerEl: HTMLElement) {
    this.settingEl = containerEl.createEl('div', { cls: 'setting-item' });
    this.infoEl = this.settingEl.createEl('div', { cls: 'setting-item-info' });
    this.nameEl = this.infoEl.createEl('div', { cls: 'setting-item-name' });
    this.descEl = this.infoEl.createEl('div', { cls: 'setting-item-description' });
    this.controlEl = this.settingEl.createEl('div', { cls: 'setting-item-control' });
  }

  setName(name: string | DocumentFragment) {
    if (typeof name === 'string') {
      this.nameEl.textContent = name;
    } else {
      this.nameEl.empty();
      this.nameEl.appendChild(name);
    }
    return this;
  }

  setHeading() {
    this.settingEl.classList.add('setting-item-heading');
    return this;
  }

  setDesc(desc: string | DocumentFragment) {
    if (typeof desc === 'string') {
      this.descEl.textContent = desc;
    } else {
      this.descEl.empty();
      this.descEl.appendChild(desc);
    }
    return this;
  }

  addToggle(cb: (toggle: any) => void) {
    const toggle = {
      value: false,
      setValue: (val: boolean) => {
        toggle.value = val;
        return toggle;
      },
      onChange: (fn: (val: boolean) => void) => {
        toggle.triggerChange = fn;
        return toggle;
      },
      triggerChange: (_val: boolean) => {},
    };
    cb(toggle);
    return this;
  }

  addButton(cb: (btn: any) => void) {
    const btnEl = this.controlEl.createEl('button');
    const btn = {
      buttonEl: btnEl,
      setButtonText: (text: string) => {
        btnEl.textContent = text;
        return btn;
      },
      onClick: (fn: () => void) => {
        btnEl.addEventListener('click', fn);
        return btn;
      },
    };
    cb(btn);
    return this;
  }

  addText(cb: (text: any) => void) {
    const inputEl = this.controlEl.createEl('input');
    inputEl.type = 'text';
    let onChangeFn: ((val: string) => void | Promise<void>) | null = null;
    const text = {
      inputEl,
      setPlaceholder: (placeholder: string) => {
        inputEl.placeholder = placeholder;
        return text;
      },
      setValue: (value: string) => {
        inputEl.value = value;
        return text;
      },
      onChange: (fn: (val: string) => void | Promise<void>) => {
        onChangeFn = fn;
        inputEl.addEventListener('input', () => {
          void onChangeFn?.(inputEl.value);
        });
        return text;
      },
    };
    cb(text);
    return this;
  }

  addExtraButton(cb: (btn: any) => void) {
    const btnEl = this.controlEl.createEl('div', { cls: 'clickable-icon extra-setting-button' });
    const btn = {
      extraSettingsEl: btnEl,
      setIcon: (_icon: string) => btn,
      setTooltip: (tip: string) => {
        btnEl.setAttribute('aria-label', tip);
        return btn;
      },
      setDisabled: (disabled: boolean) => {
        if (disabled) btnEl.setAttribute('disabled', 'true');
        else btnEl.removeAttribute('disabled');
        return btn;
      },
      onClick: (fn: () => void) => {
        btnEl.addEventListener('click', fn);
        return btn;
      },
    };
    cb(btn);
    return this;
  }
}

const originalRequire = Reflect.get(Module.prototype, 'require');
Module.prototype.require = function (id: string) {
  if (id === 'obsidian') {
    return {
      PluginSettingTab: class {
        app: any;
        plugin: any;
        containerEl: HTMLElement;
        updateCount = 0;

        constructor(app: any, plugin: any) {
          this.app = app;
          this.plugin = plugin;
          this.containerEl = document.createElement('div');
        }

        update() {
          this.updateCount++;
        }

        hide() {}
      },
      Setting: MockSetting,
    };
  }
  return originalRequire.apply(this, arguments as any);
};

void test('ChartSettingTab declarative color action adds a color and refreshes the tab', async () => {
  const { ChartSettingTab } = await import('../src/ui/settingsTab');

  let saved = false;
  const mockPlugin: any = {
    settings: {
      contextMenu: true,
      themeable: false,
      colors: ['#ff0000', '#00ff00', '#0000ff'],
    },
    saveSettings: async () => {
      saved = true;
    },
  };

  const mockApp: any = {};

  const tab = new ChartSettingTab(mockApp, mockPlugin);
  const definitions = tab.getSettingDefinitions();
  const colorsGroup = definitions.find((definition) => 'items' in definition);
  assert.ok(colorsGroup && 'items' in colorsGroup, 'Should define a Colors group');
  const addColorItem = colorsGroup.items?.find((item) => 'name' in item && item.name === 'Add Color');
  assert.ok(
    addColorItem && 'action' in addColorItem && typeof addColorItem.action === 'function',
    'Should define the Add Color action',
  );

  addColorItem.action(tab.containerEl, 0);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(mockPlugin.settings.colors.length, 4, 'Should add a new color');
  assert.equal(mockPlugin.settings.colors[3], '#ffffff');
  assert.ok(saved);
  assert.equal((tab as any).updateCount, 1, 'Should refresh with update() after saving');
});

void test('ChartSettingTab implements getSettingDefinitions() declarative API', async () => {
  const { ChartSettingTab } = await import('../src/ui/settingsTab');

  let saved = false;
  const mockPlugin: any = {
    settings: {
      contextMenu: true,
      themeable: false,
      colors: ['#ff0000', '#00ff00', '#0000ff'],
    },
    saveSettings: async () => {
      saved = true;
    },
  };

  const mockApp: any = {};
  const tab = new ChartSettingTab(mockApp, mockPlugin);

  const defs = tab.getSettingDefinitions();
  assert.ok(Array.isArray(defs), 'Definitions should be an array');
  assert.equal(defs.length, 4, 'Should include contextMenu, themeable, colors group, and code block languages group');

  // Verify getControlValue and setControlValue
  assert.equal(tab.getControlValue('contextMenu'), true);
  await tab.setControlValue('contextMenu', false);
  assert.equal(mockPlugin.settings.contextMenu, false);
  assert.ok(saved);
  assert.equal((tab as any).updateCount, 0, 'Changing contextMenu should not refresh the tab');

  // When themeable is true, colors group is omitted from definitions
  mockPlugin.settings.themeable = true;
  const defsThemeable = tab.getSettingDefinitions();
  assert.equal(defsThemeable.length, 3, 'Should only include contextMenu, themeable, and code block languages group');
  await tab.setControlValue('themeable', false);
  assert.equal((tab as any).updateCount, 1, 'Changing themeable should refresh with update()');
});

void test('code block language helpers parse, normalize, format, and resolve defaults', async () => {
  const {
    DEFAULT_CODE_BLOCK_LANGUAGES,
    cloneDefaultCodeBlockLanguages,
    formatCodeBlockLanguageList,
    getPrimaryChartLanguage,
    normalizeCodeBlockLanguages,
    parseCodeBlockLanguageList,
  } = await import('../src/constants/settingsConstants');

  assert.deepEqual(
    parseCodeBlockLanguageList(' Plot , observable, PLOT, , my-plot '),
    ['plot', 'observable', 'my-plot'],
  );
  assert.deepEqual(DEFAULT_CODE_BLOCK_LANGUAGES, {
    chart: ['chart', 'scatter', 'scatterplot'],
    plot: ['plot', 'observable', 'observableplot'],
    abc: ['abc', 'abcjs'],
    map: ['map', 'leaflet'],
    timeline: ['timeline', 'timeline-chart', 'event-timeline'],
  });
  assert.deepEqual(parseCodeBlockLanguageList('   ,  '), []);
  assert.equal(formatCodeBlockLanguageList(['map', 'leaflet']), 'map, leaflet');

  // Missing or invalid config falls back to defaults
  assert.deepEqual(normalizeCodeBlockLanguages(undefined), DEFAULT_CODE_BLOCK_LANGUAGES);
  assert.deepEqual(normalizeCodeBlockLanguages(null), DEFAULT_CODE_BLOCK_LANGUAGES);

  // Partial config preserves overrides (including intentional empty array) and defaults for missing keys
  const normalized = normalizeCodeBlockLanguages({
    plot: ['my-plot', '  OBS '],
    map: 'maps, geo',
    abc: [],
    timeline: 123,
  });
  assert.deepEqual(normalized.plot, ['my-plot', 'obs']);
  assert.deepEqual(normalized.map, ['maps', 'geo']);
  assert.deepEqual(normalized.abc, []);
  assert.deepEqual(normalized.timeline, DEFAULT_CODE_BLOCK_LANGUAGES.timeline);
  assert.deepEqual(normalized.chart, DEFAULT_CODE_BLOCK_LANGUAGES.chart);

  // Cloned defaults are isolated from mutation
  const cloned = cloneDefaultCodeBlockLanguages();
  cloned.plot.push('custom');
  assert.equal(DEFAULT_CODE_BLOCK_LANGUAGES.plot.includes('custom'), false);

  assert.equal(getPrimaryChartLanguage({ codeBlockLanguages: normalized }), 'chart');
  normalized.chart = ['graph', 'scatter'];
  assert.equal(getPrimaryChartLanguage({ codeBlockLanguages: normalized }), 'graph');
  normalized.chart = [];
  assert.equal(getPrimaryChartLanguage({ codeBlockLanguages: normalized }), 'chart');

  const { findDuplicateCodeBlockLanguages } = await import('../src/constants/settingsConstants');
  const withDupes = cloneDefaultCodeBlockLanguages();
  withDupes.plot.push('chart', 'MAP');
  withDupes.map.push('map');
  assert.deepEqual(findDuplicateCodeBlockLanguages(cloneDefaultCodeBlockLanguages()), []);
  assert.deepEqual(findDuplicateCodeBlockLanguages(withDupes), [
    { language: 'chart', keys: ['chart', 'plot'] },
  ]);
});

void test('ChartSettingTab edits and resets code block languages with debounce, warning, and null guard', async () => {
  const { ChartSettingTab } = await import('../src/ui/settingsTab');
  const { DEFAULT_CODE_BLOCK_LANGUAGES } = await import(
    '../src/constants/settingsConstants'
  );

  let saveCount = 0;
  const mockPlugin: any = {
    settings: {
      contextMenu: true,
      themeable: false,
      colors: ['#ff0000'],
      // Intentionally omit codeBlockLanguages to verify null-safe initialization on write
    },
    saveSettings: async () => {
      saveCount++;
    },
  };

  const tab = new ChartSettingTab({} as any, mockPlugin);
  const definitions = tab.getSettingDefinitions();
  const langGroup = definitions.find(
    (d) => 'type' in d && d.type === 'group' && d.heading === 'Code block languages',
  );
  assert.ok(langGroup && 'items' in langGroup && langGroup.items, 'Should define Code block languages group');
  assert.equal(langGroup.items.length, 5, 'Should define all 5 code block language categories');

  assert.ok('desc' in langGroup && langGroup.desc, 'Should define group description');
  const descFrag = langGroup.desc as DocumentFragment;
  const warningEl = descFrag.querySelector('.insightpage-settings-warning') as HTMLElement | null;
  assert.ok(warningEl, 'Should render a duplicate warning element');
  assert.equal(warningEl.hidden, true, 'Warning should be hidden when there are no duplicates');

  const plotItem = langGroup.items.find((item) => 'id' in item && item.id === 'code-block-language-plot');
  assert.ok(plotItem && 'render' in plotItem && plotItem.render, 'Should define Observable Plot setting item');

  const setting = new MockSetting(tab.containerEl);
  plotItem.render(setting as any, {} as any);

  const input = setting.controlEl.querySelector('input');
  assert.ok(input, 'Should render a text input');
  assert.equal(input.value, 'plot, observable, observableplot');

  // Typing rapidly triggers duplicate warning immediately and debounces saves into one call
  input.value = 'my-plot, chart';
  input.dispatchEvent(new dom.window.Event('input'));
  input.value = 'my-plot, obs, MY-PLOT, chart';
  input.dispatchEvent(new dom.window.Event('input'));

  assert.deepEqual(mockPlugin.settings.codeBlockLanguages.plot, ['my-plot', 'obs', 'chart']);
  assert.equal(warningEl.hidden, false, 'Warning should show duplicate "chart"');
  assert.ok(warningEl.textContent?.includes('"chart"'), 'Warning should name the duplicate language');
  assert.equal(saveCount, 0, 'Save should be debounced while typing');
  assert.equal((tab as any).updateCount, 0, 'Typing in language input should not refresh tab');

  await new Promise((resolve) => setTimeout(resolve, 320));
  assert.equal(saveCount, 1, 'Debounced edits should coalesce into a single save');

  // Pending save flushes immediately when tab hides
  input.value = 'my-plot, obs';
  input.dispatchEvent(new dom.window.Event('input'));
  assert.equal(warningEl.hidden, true, 'Warning should hide once duplicate is removed');
  assert.equal(saveCount, 1);
  tab.hide();
  assert.equal(saveCount, 2, 'hide() should flush pending debounced save');

  // Reset cancels pending debounced save and restores defaults immediately
  input.value = 'temporary';
  input.dispatchEvent(new dom.window.Event('input'));
  const resetBtn = setting.controlEl.querySelector('.extra-setting-button');
  assert.ok(resetBtn, 'Should render a reset button');
  resetBtn.dispatchEvent(new dom.window.Event('click'));
  await new Promise((resolve) => setTimeout(resolve, 320));

  assert.deepEqual(mockPlugin.settings.codeBlockLanguages.plot, DEFAULT_CODE_BLOCK_LANGUAGES.plot);
  assert.equal(saveCount, 3, 'Reset should cancel pending debounced save and save once');
  assert.equal((tab as any).updateCount, 1, 'Resetting language input should refresh tab');
});
