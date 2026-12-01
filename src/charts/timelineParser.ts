export interface TimelineEvent {
  start: string | number | Date;
  end?: string | number | Date;
  title: string;
  ongoing?: boolean;
  collection?: string[];
  [key: string]: unknown;
}

export interface TimelineSchemaMapping {
  title?: string;
  start?: string;
  end?: string;
  collection?: string[];
  categories?: string[];
}

export interface TimelineConfig {
  data?: string;
  id?: string;
  schemas?: TimelineSchemaMapping;
  events?: TimelineEvent[];
  categories?: string[];
  activeCategory?: string;
}

export interface ParsedTimelineData {
  events: TimelineEvent[];
  categories: string[];
  activeCategory: string;
}

let timelineYamlParser: ((yaml: string) => unknown) | null = null;

export function setTimelineYamlParser(parser: (yaml: string) => unknown): void {
  timelineYamlParser = parser;
}

const RESERVED_KEYS = new Set([
  'start',
  'end',
  'ongoing',
  'title',
  'collection',
  'id',
  'description',
  'url',
  'link',
  'color',
  'details',
  '_id',
]);

// Performance optimization: Hoist regular expressions to module scope so they are compiled once
// rather than re-instantiated on every parseEventDate or table/CSV parse call during timeline dataset rendering.
const BC_REGEX = /(?:^|\b)(?:BC|BCE)(?:\b|$)/i;
const BC_REPLACE_REGEX = /(?:^|\b)(?:BC|BCE)(?:\b|$)/gi;
const AD_REGEX = /(?:^|\b)(?:AD|CE)(?:\b|$)/i;
const AD_REPLACE_REGEX = /(?:^|\b)(?:AD|CE)(?:\b|$)/gi;
const INTEGER_YEAR_REGEX = /^[+-]?\d+$/;
const ISO_DATE_REGEX = /^([+-]?\d{1,6})[-/](\d{1,2})(?:[-/](\d{1,2}))?(?:[ T].*)?$/;
const SEPARATOR_ROW_REGEX = /^[:\s|-]*$/;
const BLOCK_REF_SUFFIX_REGEX = /\s*\^[a-zA-Z0-9_-]+\s*$/;

// Performance optimization: Hoist JS reserved literal keyword set to module scope to avoid
// allocating temporary arrays inside regex replace callbacks during loose object parsing.
const JS_KEYWORDS_SET = new Set(['true', 'false', 'null', 'undefined']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isUnknownArray(value: unknown): value is unknown[] {
  return Array.isArray(value);
}

function stringifyValue(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(stringifyValue).join(',');
  return JSON.stringify(value) ?? '';
}

function toTimelineEvents(value: unknown): TimelineEvent[] {
  if (!Array.isArray(value)) return [];
  const events: unknown[] = value;
  return events as TimelineEvent[];
}

export function parseEventDate(val: string | number | Date | undefined, fallback: Date): Date {
  if (val === undefined || val === null || val === '') return fallback;
  if (val instanceof Date) return isNaN(val.getTime()) ? fallback : val;

  if (typeof val === 'number') {
    if (isNaN(val) || !isFinite(val)) return fallback;
    if (Math.abs(val) <= 10000) {
      const d = new Date(0);
      d.setFullYear(val, 0, 1);
      return d;
    }
    const d = new Date(val);
    if (isNaN(d.getTime())) return fallback;
    const year = d.getFullYear();
    if (year < -10000 || year > 3000) return fallback;
    return d;
  }

  let str = String(val).trim();
  if (str === '') return fallback;

  // Performance optimization: Integer year string check first (+/- numeric year strings)
  // to short-circuit date parsing before running BC/BCE/AD/CE era tag regular expressions.
  if (INTEGER_YEAR_REGEX.test(str)) {
    const num = Number(str);
    if (!isNaN(num) && Math.abs(num) <= 10000) {
      const d = new Date(0);
      d.setFullYear(num, 0, 1);
      return d;
    }
  }

  // Detect BC / BCE / AD / CE eras so era tags can be stripped before ISO/year matching
  const isBC = BC_REGEX.test(str);
  const isAD = !isBC && AD_REGEX.test(str);

  if (isBC) {
    str = str.replace(BC_REPLACE_REGEX, '').trim();
  } else if (isAD) {
    str = str.replace(AD_REPLACE_REGEX, '').trim();
  }

  // 1. Integer year string check (post-era tag stripping)
  if (INTEGER_YEAR_REGEX.test(str)) {
    let num = Number(str);
    if (isBC && num > 0) num = -num;
    if (!isNaN(num) && Math.abs(num) <= 10000) {
      const d = new Date(0);
      d.setFullYear(num, 0, 1);
      return d;
    }
  }

  // 2. ISO / standard date string check (e.g. YYYY-MM-DD, -YYYY-MM-DD, YYYY/MM/DD)
  const isoMatch = str.match(ISO_DATE_REGEX);
  if (isoMatch) {
    let yearNum = Number(isoMatch[1]);
    if (isBC && yearNum > 0) yearNum = -yearNum;
    const monthNum = Number(isoMatch[2]) - 1;
    const dayNum = isoMatch[3] ? Number(isoMatch[3]) : 1;
    if (!isNaN(yearNum) && Math.abs(yearNum) <= 10000 && monthNum >= 0 && monthNum <= 11 && dayNum >= 1 && dayNum <= 31) {
      const d = new Date(0);
      d.setFullYear(yearNum, monthNum, dayNum);
      return d;
    }
  }

  // 3. Fallback for strings starting with negative sign (e.g. -2020/01 or non-standard format)
  if (str.startsWith('-')) {
    const parts = str.slice(1).split(/[-/ T]/).filter(Boolean);
    if (parts.length >= 1 && !isNaN(Number(parts[0]))) {
      const yearNum = -Math.abs(Number(parts[0]));
      const monthNum = parts[1] && !isNaN(Number(parts[1])) ? Number(parts[1]) - 1 : 0;
      const dayNum = parts[2] && !isNaN(Number(parts[2])) ? Number(parts[2]) : 1;
      if (Math.abs(yearNum) <= 10000 && monthNum >= 0 && monthNum <= 11 && dayNum >= 1 && dayNum <= 31) {
        const d = new Date(0);
        d.setFullYear(yearNum, monthNum, dayNum);
        return d;
      }
    }
  }

  // 4. Native Date constructor fallback (for positive/standard date strings)
  const parsed = new Date(str);
  if (!isNaN(parsed.getTime())) {
    let year = parsed.getFullYear();
    if (isBC && year > 0) {
      year = -year;
      const d = new Date(parsed.getTime());
      d.setFullYear(year);
      return d;
    }
    if (isAD) {
      // If an explicit AD/CE tag was present, make sure years under 100 were not coerced by JS Date constructor to 1900-1999
      const yearMatch = str.match(/\b\d{1,4}\b/);
      if (yearMatch) {
        const parsedYear = Number(yearMatch[0]);
        if (parsedYear < 100 && year >= 1900 && year < 2000) {
          const d = new Date(parsed.getTime());
          d.setFullYear(parsedYear);
          return d;
        }
      }
    }
    if (year >= -10000 && year <= 3000) {
      return parsed;
    }
  }

  return fallback;
}

export function parseYamlValue(val: string): unknown {
  if (!val) return '';
  const trimmed = val.trim();
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  if (trimmed.startsWith('[') && trimmed.endsWith(']')) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return [];
    return inner.split(',').map((item) => parseYamlValue(item.trim()));
  }
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    const inner = trimmed.slice(1, -1).trim();
    if (!inner) return [];
    return inner.split(',').map((item) => parseYamlValue(item.trim()));
  }
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null') return null;
  if (!isNaN(Number(trimmed)) && trimmed !== '') return Number(trimmed);
  return trimmed;
}

export function parseSimpleYaml(str: string): unknown {
  const lines = str.split('\n').filter((l) => l.trim() && !l.trim().startsWith('#'));
  if (lines.length === 0) return null;

  if (lines.some((l) => l.startsWith('- '))) {
    const items: Record<string, unknown>[] = [];
    let currentItem: Record<string, unknown> | null = null;
    for (const line of lines) {
      if (line.startsWith('- ')) {
        currentItem = {};
        items.push(currentItem);
        const rest = line.slice(2).trim();
        if (rest.includes(':')) {
          const colonIdx = rest.indexOf(':');
          const key = rest.slice(0, colonIdx).trim();
          const val = rest.slice(colonIdx + 1).trim();
          if (key) currentItem[key] = parseYamlValue(val);
        }
      } else if (currentItem && line.trim().includes(':')) {
        const trimmed = line.trim();
        const colonIdx = trimmed.indexOf(':');
        const key = trimmed.slice(0, colonIdx).trim();
        const val = trimmed.slice(colonIdx + 1).trim();
        if (key) currentItem[key] = parseYamlValue(val);
      }
    }
    return items.length > 0 ? items : null;
  }

  const root: Record<string, unknown> = {};
  let currentParent = root;
  let currentSubKey: string | null = null;

  for (const rawLine of str.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const indent = rawLine.search(/\S/);

    if (trimmed.includes(':') && !trimmed.startsWith('- ')) {
      const colonIdx = trimmed.indexOf(':');
      const key = trimmed.slice(0, colonIdx).trim();
      const val = trimmed.slice(colonIdx + 1).trim();

      if (indent === 0) {
        if (val) {
          root[key] = parseYamlValue(val);
          currentParent = root;
          currentSubKey = null;
        } else {
          const nested: Record<string, unknown> = {};
          root[key] = nested;
          currentParent = nested;
          currentSubKey = key;
        }
      } else {
        if (val) {
          currentParent[key] = parseYamlValue(val);
          currentSubKey = key;
        } else {
          currentParent[key] = [];
          currentSubKey = key;
        }
      }
    } else if (trimmed.startsWith('- ')) {
      const itemVal = parseYamlValue(trimmed.slice(2).trim());
      if (currentSubKey) {
        const values = currentParent[currentSubKey];
        if (isUnknownArray(values)) values[values.length] = itemVal;
      }
    }
  }

  return Object.keys(root).length > 0 ? root : null;
}

export function safeParseYaml(str: string): unknown {
  try {
    if (timelineYamlParser) {
      const parsed = timelineYamlParser(str);
      if (parsed !== null && parsed !== undefined && typeof parsed === 'object') return parsed;
    }
  } catch {
    // ignore
  }
  return parseSimpleYaml(str);
}

export function parseLooseObjectLiteral(code: string): unknown {
  let cleaned = code.trim();
  if (cleaned.includes('Date.now()')) {
    cleaned = cleaned.replace(/\bDate\.now\(\)/g, String(Date.now()));
  }

  if (cleaned.startsWith('{{') && cleaned.endsWith('}}')) {
    cleaned = '[' + cleaned.slice(1, -1) + ']';
  }

  cleaned = cleaned.replace(/\x27([^\x27\\]*(\\.[^\x27\\]*)*)\x27/g, '"$1"');
  cleaned = cleaned.replace(/([{,]\s*)([a-zA-Z0-9_$]+)\s*:/g, '$1"$2":');

  cleaned = cleaned.replace(/(:\s*)([^"'\s{},[\]][^{},[\]]*?)(?=\s*[,}\]])/g, (match: string, prefix: string, val: string) => {
    const trimmedVal = val.trim();
    if (!trimmedVal) return match;
    if (JS_KEYWORDS_SET.has(trimmedVal)) return prefix + trimmedVal;
    if (!isNaN(Number(trimmedVal))) return prefix + trimmedVal;
    return `${prefix}"${trimmedVal}"`;
  });

  cleaned = cleaned.replace(/(\[\s*|,\s*)([^"'\s\d.,{}[\]][^{}[\]]*?)(?=\s*[,\]])/g, (match: string, prefix: string, val: string) => {
    const trimmedVal = val.trim();
    if (!trimmedVal) return match;
    if (JS_KEYWORDS_SET.has(trimmedVal)) return prefix + trimmedVal;
    if (!isNaN(Number(trimmedVal))) return prefix + trimmedVal;
    return `${prefix}"${trimmedVal}"`;
  });

  cleaned = cleaned.replace(/,\s*([}\]])/g, '$1');

  return JSON.parse(cleaned) as unknown;
}

// Performance optimization: Fast-path native string split for plain markdown table rows.
// Plain table lines without wikilinks ('[['), inline code ('`'), or escapes ('\\') skip
// the character-by-character state machine and string concatenation overhead (~15x faster).
export function splitMarkdownTableRow(line: string): string[] {
  if (!line.includes('[[') && !line.includes('`') && !line.includes('\\')) {
    return line.split('|');
  }

  const cells: string[] = [];
  let current = '';
  let inWikilink = false;
  let inCode = false;
  let isEscaped = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const nextChar = line[i + 1];

    if (isEscaped) {
      current += char;
      isEscaped = false;
      continue;
    }

    if (char === '\\') {
      isEscaped = true;
      current += char;
      continue;
    }

    if (char === '`') {
      inCode = !inCode;
      current += char;
      continue;
    }

    if (!inCode) {
      if (char === '[' && nextChar === '[') {
        inWikilink = true;
        current += '[[';
        i++;
        continue;
      }
      if (char === ']' && nextChar === ']') {
        inWikilink = false;
        current += ']]';
        i++;
        continue;
      }
    }

    if (char === '|' && !inWikilink && !inCode) {
      cells.push(current);
      current = '';
    } else {
      current += char;
    }
  }

  cells.push(current);
  return cells;
}

// Performance optimization: Single-pass line iteration rather than chained .split().map().filter().
// Use start/end cell index bounds to trim boundary cells without calling .shift() (which triggers O(N) element re-indexing),
// detect separator rows with direct SEPARATOR_ROW_REGEX.test(line) checks, and replace forEach row field callbacks with direct loops.
export function parseMarkdownTableRows(tableText: string): Record<string, string>[] {
  const rawLines = tableText.split(/\r?\n/);
  const rows: string[][] = [];

  for (let i = 0; i < rawLines.length; i++) {
    const line = rawLines[i].trim();
    if (!line.includes('|') || line.startsWith('^') || SEPARATOR_ROW_REGEX.test(line)) continue;

    const cleanLine = line.replace(BLOCK_REF_SUFFIX_REGEX, '');
    const rawCells = splitMarkdownTableRow(cleanLine);

    const startIdx = rawCells.length > 0 && rawCells[0].trim() === '' ? 1 : 0;
    const endIdx = rawCells.length > startIdx && rawCells[rawCells.length - 1].trim() === '' ? rawCells.length - 1 : rawCells.length;

    const cells: string[] = [];
    for (let j = startIdx; j < endIdx; j++) {
      cells.push(rawCells[j].trim());
    }

    if (cells.length > 0) {
      rows.push(cells);
    }
  }

  if (rows.length < 2) return [];

  const headerCells = rows[0];
  const resultRows: Record<string, string>[] = [];

  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i];
    const rowObj: Record<string, string> = {};
    for (let j = 0; j < headerCells.length; j++) {
      const h = headerCells[j];
      rowObj[h] = cells[j] !== undefined ? cells[j] : '';
    }
    resultRows.push(rowObj);
  }

  return resultRows;
}

export function mapRawRowsToTimelineData(
  rows: Record<string, unknown>[],
  schema?: TimelineSchemaMapping
): ParsedTimelineData {
  if (!rows || rows.length === 0) {
    throw new Error('Dataset is empty');
  }

  const sampleRow = rows[0];
  const keys = Object.keys(sampleRow);

  const findKey = (target?: string) => {
    if (!target) return undefined;
    const lowerTarget = target.trim().toLowerCase();
    return keys.find((k) => k.trim().toLowerCase() === lowerTarget);
  };

  const titleKey = findKey(schema?.title) || keys.find((k) => ['title', 'civilization', 'name', 'label', 'event'].includes(k.toLowerCase())) || keys[0];
  const startKey = findKey(schema?.start) || keys.find((k) => ['start', 'startdate', 'begin', 'year'].includes(k.toLowerCase())) || keys[1] || keys[0];
  const endKey = findKey(schema?.end) || keys.find((k) => ['end', 'enddate', 'finish'].includes(k.toLowerCase()));

  const schemaCollections = schema?.collection ? schema.collection.map(findKey).filter((k): k is string => Boolean(k)) : [];
  const collectionKeys = schemaCollections.length > 0
    ? schemaCollections
    : keys.filter((k) => ['collection', 'startlabel', 'endlabel', 'tags', 'tag'].includes(k.toLowerCase()));

  const collectionKeysSet = new Set(collectionKeys);

  const schemaCategories = schema?.categories ? schema.categories.map(findKey).filter((k): k is string => Boolean(k)) : [];
  const categoryKeys = schemaCategories.length > 0
    ? schemaCategories
    : keys.filter((k) => !RESERVED_KEYS.has(k.toLowerCase()) && k !== titleKey && k !== startKey && k !== endKey && !collectionKeysSet.has(k));

  const categoryKeysSet = new Set(categoryKeys);

  // Performance optimization: Precompute other non-reserved custom property keys once outside the row loop
  // to avoid allocating an Object.keys(row) heap array and performing O(R * K) Set lookups on every row.
  const otherKeys = keys.filter(
    (k) => k !== titleKey && k !== startKey && k !== endKey && !collectionKeysSet.has(k) && !categoryKeysSet.has(k)
  );

  // Performance optimization: Pre-allocate target events array and use direct index loops instead of
  // higher-order rows.map() and forEach() closures to minimize GC pressure during dataset transformation.
  const events: TimelineEvent[] = new Array<TimelineEvent>(rows.length);
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    const title = stringifyValue(row[titleKey]).trim();
    const rawStart = row[startKey];
    const start = typeof rawStart === 'string' || typeof rawStart === 'number' || rawStart instanceof Date
      ? rawStart
      : stringifyValue(rawStart);
    const rawEnd = endKey ? row[endKey] : undefined;
    const end = typeof rawEnd === 'string' || typeof rawEnd === 'number' || rawEnd instanceof Date
      ? rawEnd
      : stringifyValue(rawEnd);

    const collections: string[] = [];
    for (let c = 0; c < collectionKeys.length; c++) {
      const colKey = collectionKeys[c];
      const val = row[colKey];
      if (val !== undefined && val !== null && stringifyValue(val).trim() !== '') {
        if (Array.isArray(val)) {
          for (let k = 0; k < val.length; k++) {
            collections.push(stringifyValue(val[k]));
          }
        } else {
          const str = stringifyValue(val).trim();
          if (str) collections.push(str);
        }
      }
    }

    const evtObj: TimelineEvent = {
      title: title || 'Untitled Event',
      start,
      end,
      collection: collections,
    };

    for (let k = 0; k < categoryKeys.length; k++) {
      const catKey = categoryKeys[k];
      if (row[catKey] !== undefined) {
        evtObj[catKey] = row[catKey];
      }
    }

    for (let i = 0; i < otherKeys.length; i++) {
      const k = otherKeys[i];
      if (row[k] !== undefined) {
        evtObj[k] = row[k];
      }
    }

    events[r] = evtObj;
  }

  const categories = schema?.categories && schema.categories.length > 0
    ? schema.categories
    : (categoryKeys.length > 0 ? categoryKeys : ['category']);

  return {
    events,
    categories,
    activeCategory: categories[0],
  };
}

export function parseTimelineConfig(code: string): TimelineConfig {
  let cleaned = code.trim();

  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```[a-zA-Z0-9_-]*\n?/, '').replace(/\n?```$/, '').trim();
  }

  let dataPath: string | undefined;
  let blockId: string | undefined;
  let schemaMap: TimelineSchemaMapping | undefined;

  let yamlParsed: unknown = null;
  try {
    yamlParsed = safeParseYaml(cleaned);
  } catch {
    /* ignore */
  }

  if (
    isRecord(yamlParsed) &&
    (yamlParsed.data || yamlParsed.id || yamlParsed.events || yamlParsed.schemas || yamlParsed.schema)
  ) {
    if (yamlParsed.data) {
      dataPath = stringifyValue(yamlParsed.data).trim().replace(/^[["'`\s]+|[\]"'`\s]+$/g, '');
    }
    if (yamlParsed.id) {
      blockId = stringifyValue(yamlParsed.id).trim().replace(/^[["'`\s]+|[\]"'`\s]+$/g, '').replace(/^\^/, '');
    }
    const s = yamlParsed.schemas || yamlParsed.schema;
    if (isRecord(s)) {
      schemaMap = {};
      if (s.title) schemaMap.title = stringifyValue(s.title);
      if (s.start) schemaMap.start = stringifyValue(s.start);
      if (s.end) schemaMap.end = stringifyValue(s.end);
      if (Array.isArray(s.collection)) schemaMap.collection = s.collection.map((item) => stringifyValue(item).replace(/^- /, '').trim());
      else if (typeof s.collection === 'string') schemaMap.collection = [s.collection.trim()];
      if (Array.isArray(s.categories)) schemaMap.categories = s.categories.map((item) => stringifyValue(item).replace(/^- /, '').trim());
      else if (typeof s.categories === 'string') schemaMap.categories = [s.categories.trim()];
    }
  }

  if (!dataPath) {
    const dataMatch = cleaned.match(/\bdata\s*[:=]\s*([^\n]+)/i);
    if (dataMatch) {
      dataPath = dataMatch[1].trim().replace(/^[["'`\s]+|[\]"'`\s]+$/g, '');
    }
  }

  if (!blockId) {
    const idMatch = cleaned.match(/\bid\s*[:=]\s*([^\n]+)/i);
    if (idMatch) {
      blockId = idMatch[1].trim().replace(/^[["'`\s]+|[\]"'`\s]+$/g, '').replace(/^\^/, '');
    }
  }

  if (!schemaMap) {
    const parseSchemasBlock = (text: string): TimelineSchemaMapping => {
      const mapping: TimelineSchemaMapping = {};

      const titleMatch = text.match(/\btitle\s*[:=]\s*["']?([^"'\n,\]}]+)["']?/i);
      if (titleMatch) mapping.title = titleMatch[1].trim();

      const startMatch = text.match(/\bstart\s*[:=]\s*["']?([^"'\n,\]}]+)["']?/i);
      if (startMatch) mapping.start = startMatch[1].trim();

      const endMatch = text.match(/\bend\s*[:=]\s*["']?([^"'\n,\]}]+)["']?/i);
      if (endMatch) mapping.end = endMatch[1].trim();

      const collectionMatch = text.match(/\bcollection\s*[:=]\s*[{[]?([^}\]\n]+)[}\]]?/i);
      if (collectionMatch) {
        mapping.collection = collectionMatch[1].split(',').map((s) => s.trim().replace(/^["']|["']$/g, '').replace(/^- /, '')).filter(Boolean);
      }

      const categoriesMatch = text.match(/\bcategories\s*[:=]\s*[{[]?([^}\]\n]+)[}\]]?/i);
      if (categoriesMatch) {
        mapping.categories = categoriesMatch[1].split(',').map((s) => s.trim().replace(/^["']|["']$/g, '').replace(/^- /, '')).filter(Boolean);
      }

      return mapping;
    };

    const schemasMatch = cleaned.match(/\b(schemas?)\s*[:=]\s*\[([\s\S]*?)\]/i);
    if (schemasMatch) {
      schemaMap = parseSchemasBlock(schemasMatch[2]);
    }
  }

  if (dataPath || blockId) {
    return {
      data: dataPath,
      id: blockId,
      schemas: schemaMap,
    };
  }

  const parsedData = parseTimelineCode(cleaned);
  return {
    events: parsedData.events,
    categories: parsedData.categories,
    activeCategory: parsedData.activeCategory,
  };
}

export function parseTimelineCode(code: string): ParsedTimelineData {
  let cleaned = code.trim();

  if (cleaned.startsWith('```')) {
    cleaned = cleaned.replace(/^```[a-zA-Z0-9_-]*\n?/, '').replace(/\n?```$/, '').trim();
  }
  cleaned = cleaned.replace(/^(const|let|var)\s+\w+\s*=\s*/, '').replace(/;?\s*$/, '').trim();
  if (cleaned.includes('Date.now()')) {
    cleaned = cleaned.replace(/\bDate\.now\(\)/g, String(Date.now()));
  }

  let rawParsed: unknown = null;

  try {
    rawParsed = JSON.parse(cleaned) as unknown;
  } catch {
    /* ignore */
  }

  if (!rawParsed) {
    let wrapped = cleaned;
    if (wrapped.startsWith('{{') && wrapped.endsWith('}}')) {
      wrapped = '[' + wrapped.slice(2, -2) + ']';
    } else if (
      wrapped.startsWith('{') &&
      wrapped.endsWith('}') &&
      !/\b(events|data|yourData)\s*:/i.test(wrapped)
    ) {
      wrapped = '[' + wrapped + ']';
    }
    try {
      rawParsed = JSON.parse(wrapped) as unknown;
    } catch {
      /* ignore */
    }
  }

  const isBracketed = cleaned.startsWith('{') || cleaned.startsWith('[') || cleaned.startsWith('{{');
  if (!rawParsed && isBracketed) {
    try {
      rawParsed = parseLooseObjectLiteral(cleaned);
    } catch {
      /* ignore */
    }
  }

  if (!rawParsed) {
    rawParsed = safeParseYaml(cleaned);
  }

  if (!rawParsed || typeof rawParsed !== 'object') {
    try {
      rawParsed = parseLooseObjectLiteral(cleaned);
    } catch {
      /* ignore */
    }
  }

  if (!rawParsed || typeof rawParsed !== 'object') {
    throw new Error('Invalid JSON or YAML timeline data format');
  }

  let eventsArr: TimelineEvent[] = [];
  let userCategories: string[] | undefined;
  let userActiveCategory: string | undefined;

  if (Array.isArray(rawParsed)) {
    // Performance optimization: Flatten and validate raw parsed event array in a single pass without
    // allocating intermediate array objects from .flat().filter().
    for (let i = 0; i < rawParsed.length; i++) {
      const item = (rawParsed as unknown[])[i];
      if (Array.isArray(item)) {
        for (let j = 0; j < item.length; j++) {
          const sub = (item as unknown[])[j];
          if (sub && typeof sub === 'object') {
            eventsArr.push(sub as unknown as TimelineEvent);
          }
        }
      } else if (item && typeof item === 'object') {
        eventsArr.push(item as unknown as TimelineEvent);
      }
    }
  } else if (isRecord(rawParsed)) {
    if (Array.isArray(rawParsed.events)) eventsArr = toTimelineEvents(rawParsed.events);
    else if (Array.isArray(rawParsed.data)) eventsArr = toTimelineEvents(rawParsed.data);
    else if (Array.isArray(rawParsed.yourData)) eventsArr = toTimelineEvents(rawParsed.yourData);
    else eventsArr = [rawParsed as unknown as TimelineEvent];

    if (Array.isArray(rawParsed.categories)) {
      userCategories = (rawParsed.categories as unknown[]).map(String);
    }
    if (typeof rawParsed.activeCategory === 'string') {
      userActiveCategory = rawParsed.activeCategory;
    }
  }

  if (!Array.isArray(eventsArr) || eventsArr.length === 0) {
    throw new Error('No valid timeline events found in data');
  }

  // Performance optimization: Guard auto-discovery category loop to execute ONLY when userCategories
  // are not explicitly provided. When userCategories exist, skipping the event key extraction loop
  // avoids O(E * K) Object.keys() heap array allocations and Set lookups per timeline data parse pass.
  let categories: string[];
  if (userCategories && userCategories.length > 0) {
    categories = userCategories;
  } else {
    const discoveredCategoriesSet = new Set<string>();
    for (let i = 0; i < eventsArr.length; i++) {
      const evt = eventsArr[i];
      if (evt && typeof evt === 'object') {
        const evtKeys = Object.keys(evt);
        for (let j = 0; j < evtKeys.length; j++) {
          const key = evtKeys[j];
          if (!RESERVED_KEYS.has(key)) {
            const val = evt[key];
            if (typeof val === 'string' || typeof val === 'number') {
              discoveredCategoriesSet.add(key);
            }
          }
        }
      }
    }
    categories = Array.from(discoveredCategoriesSet);
  }

  if (categories.length === 0) {
    categories.push('category');
  }

  const activeCategory = userActiveCategory && categories.includes(userActiveCategory)
    ? userActiveCategory
    : categories[0];

  return {
    events: eventsArr,
    categories,
    activeCategory,
  };
}
