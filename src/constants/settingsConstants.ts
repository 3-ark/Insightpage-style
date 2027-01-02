export type CodeBlockProcessorKey =
    | 'chart'
    | 'plot'
    | 'abc'
    | 'map'
    | 'timeline';

export const CODE_BLOCK_PROCESSOR_KEYS: readonly CodeBlockProcessorKey[] = [
    'chart',
    'plot',
    'abc',
    'map',
    'timeline',
];

export type CodeBlockLanguagesSettings = Record<CodeBlockProcessorKey, string[]>;

export const DEFAULT_CODE_BLOCK_LANGUAGES: CodeBlockLanguagesSettings = {
    chart: ['chart', 'scatter', 'scatterplot'],
    plot: ['plot', 'observable', 'observableplot'],
    abc: ['abc', 'abcjs'],
    map: ['map', 'leaflet'],
    timeline: ['timeline', 'timeline-chart', 'event-timeline'],
};

export interface ChartPluginSettings {
    colors: string[];
    contextMenu: boolean;
    themeable: boolean;
    codeBlockLanguages: CodeBlockLanguagesSettings;
}

export function cloneDefaultCodeBlockLanguages(): CodeBlockLanguagesSettings {
    return {
        chart: [...DEFAULT_CODE_BLOCK_LANGUAGES.chart],
        plot: [...DEFAULT_CODE_BLOCK_LANGUAGES.plot],
        abc: [...DEFAULT_CODE_BLOCK_LANGUAGES.abc],
        map: [...DEFAULT_CODE_BLOCK_LANGUAGES.map],
        timeline: [...DEFAULT_CODE_BLOCK_LANGUAGES.timeline],
    };
}

function normalizeLanguageEntries(entries: readonly unknown[]): string[] {
    const seen = new Set<string>();
    const result: string[] = [];
    for (const entry of entries) {
        if (typeof entry !== 'string') continue;
        const lang = entry.trim().toLowerCase();
        if (!lang || seen.has(lang)) continue;
        seen.add(lang);
        result.push(lang);
    }
    return result;
}

export function parseCodeBlockLanguageList(raw: string): string[] {
    return normalizeLanguageEntries(raw.split(','));
}

export function formatCodeBlockLanguageList(languages: readonly string[]): string {
    return languages.join(', ');
}

export function normalizeCodeBlockLanguages(raw: unknown): CodeBlockLanguagesSettings {
    const defaults = cloneDefaultCodeBlockLanguages();
    if (!raw || typeof raw !== 'object') {
        return defaults;
    }
    const record = raw as Record<string, unknown>;
    for (const key of CODE_BLOCK_PROCESSOR_KEYS) {
        const value = record[key];
        if (Array.isArray(value)) {
            defaults[key] = normalizeLanguageEntries(value);
        } else if (typeof value === 'string') {
            defaults[key] = parseCodeBlockLanguageList(value);
        }
    }
    return defaults;
}

export interface DuplicateCodeBlockLanguage {
    language: string;
    keys: CodeBlockProcessorKey[];
}

export function findDuplicateCodeBlockLanguages(
    languages: CodeBlockLanguagesSettings,
): DuplicateCodeBlockLanguage[] {
    const owners = new Map<string, CodeBlockProcessorKey[]>();
    for (const key of CODE_BLOCK_PROCESSOR_KEYS) {
        for (const lang of languages[key]) {
            const list = owners.get(lang);
            if (list) {
                if (!list.includes(key)) list.push(key);
            } else {
                owners.set(lang, [key]);
            }
        }
    }
    const duplicates: DuplicateCodeBlockLanguage[] = [];
    for (const [language, keys] of owners) {
        if (keys.length > 1) {
            duplicates.push({ language, keys });
        }
    }
    return duplicates;
}

export function getPrimaryChartLanguage(settings: Pick<ChartPluginSettings, 'codeBlockLanguages'>): string {
    const configured = settings.codeBlockLanguages?.chart?.[0];
    return configured && configured.trim() !== ''
        ? configured.trim().toLowerCase()
        : DEFAULT_CODE_BLOCK_LANGUAGES.chart[0];
}

export const DEFAULT_SETTINGS: ChartPluginSettings = {
    colors: [
        'rgba(255, 99, 132, 1)',
        'rgba(54, 162, 235, 1)',
        'rgba(255, 206, 86, 1)',
        'rgba(75, 192, 192, 1)',
        'rgba(153, 102, 255, 1)',
        'rgba(255, 159, 64, 1)',
    ],
    contextMenu: true,
    themeable: false,
    codeBlockLanguages: cloneDefaultCodeBlockLanguages(),
}

export interface DataField {
    dataTitle: string;
    data: string | string[];
}
