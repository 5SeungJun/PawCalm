import {
  CONTEXT_TAGS,
  type ContextTag,
  type DurationSec,
  type SrrRecordRow,
} from '@/db/schema';
import koLocale from '@/i18n/locales/ko.json';
import enLocale from '@/i18n/locales/en.json';

export const UTF8_BOM = '\uFEFF';
export const CRLF = '\r\n';

export type CsvColumnKey =
  | 'id'
  | 'measured_at_local'
  | 'measured_at_utc'
  | 'bpm'
  | 'duration_sec'
  | 'tap_count'
  | 'context_tags'
  | 'memo'
  | 'measured_by'
  | 'pet_name';

export const CSV_EXPORT_COLUMNS: readonly CsvColumnKey[] = [
  'id',
  'measured_at_local',
  'measured_at_utc',
  'bpm',
  'duration_sec',
  'tap_count',
  'context_tags',
  'memo',
  'measured_by',
  'pet_name',
] as const;

export type CsvHeaderLabels = Record<CsvColumnKey, string>;

export interface ParsedCsvRow {
  rowNumber: number;
  id?: string;
  measuredAtUtc: string;
  bpm: number;
  durationSec: DurationSec | null;
  tapCount: number | null;
  contextTags: ContextTag[];
  memo: string | null;
  measuredByName: string | null;
}

export interface CsvRowError {
  rowNumber: number;
  reason: 'invalid_bpm' | 'invalid_date';
}

export interface ParseCsvResult {
  ok: boolean;
  missingRequiredColumns: ('bpm' | 'date')[];
  rows: ParsedCsvRow[];
  errors: CsvRowError[];
}

const COLUMN_ALIASES: Record<CsvColumnKey, readonly string[]> = {
  id: ['id', 'uuid', 'record_id'],
  measured_at_local: [
    'measured_at_local',
    'measured_at',
    '측정일시',
    'date',
    'datetime',
    'time',
    'timestamp',
    'recorded_at',
    '날짜',
    '일시',
    '측정일',
    '기록일시',
  ],
  measured_at_utc: [
    'measured_at_utc',
    'measuredatutc',
    '측정일시utc',
    'utc',
  ],
  bpm: [
    'bpm',
    '호흡수bpm',
    'breathsmin',
    'breaths_min',
    'srr',
    'rr',
    'rate',
    'respiratory_rate',
    'breathing_rate',
    'count',
    '호흡수',
    '수면호흡수',
    '분당호흡수',
  ],
  duration_sec: [
    'duration_sec',
    '측정시간초',
    'durations',
    'duration',
    'seconds',
    '측정시간',
  ],
  tap_count: ['tap_count', 'taps', '탭수'],
  context_tags: ['context_tags', 'tags', '태그', '상태'],
  memo: [
    'memo',
    'note',
    'notes',
    'comment',
    'remarks',
    '메모',
    '비고',
    '특이사항',
  ],
  measured_by: ['measured_by', 'measuredby', 'author', 'user', '측정자', '기록자'],
  pet_name: ['pet_name', 'pet', 'name', '반려동물', '이름'],
};

function normalizeHeaderToken(raw: string): string {
  return raw
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .replace(/[\s()[\]/.-]+/g, '_')
    .replace(/[^a-z0-9가-힣_]/g, '')
    .replace(/^_+|_+$/g, '');
}

const ALIAS_LOOKUP: Map<string, CsvColumnKey> = (() => {
  const map = new Map<string, CsvColumnKey>();
  for (const [col, aliases] of Object.entries(COLUMN_ALIASES) as [
    CsvColumnKey,
    readonly string[],
  ][]) {
    for (const alias of aliases) {
      const norm = normalizeHeaderToken(alias);
      if (norm) map.set(norm, col);
      const compact = norm.replace(/_/g, '');
      if (compact) map.set(compact, col);
    }
  }
  return map;
})();

const TAG_LOOKUP: Map<string, ContextTag> = (() => {
  const map = new Map<string, ContextTag>();
  for (const tag of CONTEXT_TAGS) {
    map.set(tag, tag);
    map.set(tag.replace(/_/g, ' '), tag);
    const koLabel = koLocale.tags[tag];
    const enLabel = enLocale.tags[tag];
    if (koLabel) map.set(koLabel.trim().toLowerCase(), tag);
    if (enLabel) map.set(enLabel.trim().toLowerCase(), tag);
  }
  return map;
})();

export function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function formatLocalDateTime(isoUtc: string): string {
  const d = new Date(isoUtc);
  if (Number.isNaN(d.getTime())) {
    return '';
  }
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function buildExportFilename(petName: string, nowMs: number = Date.now()): string {
  const safeName =
    petName
      .trim()
      .replace(/[\\/:*?"<>|\s]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 24) || 'pet';
  const dateTag = new Date(nowMs).toISOString().slice(0, 10).replace(/-/g, '');
  return `pawcalm_${safeName}_${dateTag}.csv`;
}

export function buildSrrCsv(
  petName: string,
  records: SrrRecordRow[],
  headerLabels: CsvHeaderLabels,
  tagLabelOf: (tag: ContextTag) => string,
): string {
  const headerLine = CSV_EXPORT_COLUMNS.map((col) =>
    escapeCsvCell(headerLabels[col]),
  ).join(',');

  const sorted = [...records]
    .filter((r) => r.deletedAt === null)
    .sort((a, b) =>
      a.measuredAt < b.measuredAt ? 1 : a.measuredAt > b.measuredAt ? -1 : 0,
    );

  const lines = sorted.map((rec) => {
    const tagStr = rec.contextTags.map(tagLabelOf).join('; ');
    const cells: (string | number | null)[] = [
      rec.id,
      formatLocalDateTime(rec.measuredAt),
      rec.measuredAt,
      rec.bpm,
      rec.durationSec,
      rec.tapCount,
      tagStr,
      rec.memo,
      rec.measuredByName,
      petName,
    ];
    return cells.map(escapeCsvCell).join(',');
  });

  return `${UTF8_BOM}${[headerLine, ...lines].join(CRLF)}${CRLF}`;
}

/**
 * RFC 4180 compliant stateful CSV parser supporting UTF-8 BOM, quoted commas,
 * escaped quotes (""), and embedded CRLF/LF newlines.
 */
export function parseRawCsvMatrix(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (text[i + 1] === '\n') {
        i += 1;
      }
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}

export function resolveCsvColumn(headerCell: string): CsvColumnKey | null {
  const norm = normalizeHeaderToken(headerCell);
  if (!norm) return null;
  return ALIAS_LOOKUP.get(norm) ?? ALIAS_LOOKUP.get(norm.replace(/_/g, '')) ?? null;
}

export function parseFlexibleTimestampToIsoUtc(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // 1) Explicit timezone / ISO UTC format (ends with Z or +/-HH:MM)
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const d = new Date(trimmed);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }

  // 2) Local date formats: YYYY-MM-DD, YYYY.MM.DD, YYYY/MM/DD with optional HH:mm[:ss]
  const localMatch = trimmed.match(
    /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/,
  );
  if (localMatch) {
    const year = Number(localMatch[1]);
    const month = Number(localMatch[2]);
    const day = Number(localMatch[3]);
    const hour = localMatch[4] !== undefined ? Number(localMatch[4]) : 0;
    const minute = localMatch[5] !== undefined ? Number(localMatch[5]) : 0;
    const second = localMatch[6] !== undefined ? Number(localMatch[6]) : 0;

    if (
      month < 1 ||
      month > 12 ||
      day < 1 ||
      day > 31 ||
      hour > 23 ||
      minute > 59 ||
      second > 59
    ) {
      return null;
    }

    const d = new Date(year, month - 1, day, hour, minute, second, 0);
    if (
      Number.isNaN(d.getTime()) ||
      d.getFullYear() !== year ||
      d.getMonth() !== month - 1 ||
      d.getDate() !== day
    ) {
      return null;
    }
    return d.toISOString();
  }

  // 3) Fallback native parser for formats like "Nov 12, 2026 22:15"
  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback.toISOString();
}

function parseContextTags(raw: string): ContextTag[] {
  if (!raw.trim()) return [];
  const parts = raw
    .split(/[;|]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const resolved: ContextTag[] = [];
  for (const part of parts) {
    const mapped = TAG_LOOKUP.get(part.toLowerCase());
    if (mapped && !resolved.includes(mapped)) {
      resolved.push(mapped);
    }
  }
  return resolved;
}

function parseDurationSec(raw: string): DurationSec | null {
  const num = Number(raw.trim());
  if (num === 15 || num === 30 || num === 60) {
    return num;
  }
  return null;
}

export function parseSrrCsv(csvText: string): ParseCsvResult {
  const matrix = parseRawCsvMatrix(csvText);
  if (matrix.length === 0) {
    return {
      ok: false,
      missingRequiredColumns: ['bpm', 'date'],
      rows: [],
      errors: [],
    };
  }

  const headerRow = matrix[0] ?? [];
  const colIndex: Partial<Record<CsvColumnKey, number>> = {};
  headerRow.forEach((cell, idx) => {
    const key = resolveCsvColumn(cell);
    if (key && colIndex[key] === undefined) {
      colIndex[key] = idx;
    }
  });

  const missing: ('bpm' | 'date')[] = [];
  if (colIndex.bpm === undefined) missing.push('bpm');
  if (
    colIndex.measured_at_utc === undefined &&
    colIndex.measured_at_local === undefined
  ) {
    missing.push('date');
  }

  if (missing.length > 0) {
    return {
      ok: false,
      missingRequiredColumns: missing,
      rows: [],
      errors: [],
    };
  }

  const rows: ParsedCsvRow[] = [];
  const errors: CsvRowError[] = [];

  for (let i = 1; i < matrix.length; i += 1) {
    const cells = matrix[i] ?? [];
    const rowNumber = i + 1;
    const readCell = (key: CsvColumnKey): string => {
      const idx = colIndex[key];
      return idx !== undefined ? (cells[idx] ?? '').trim() : '';
    };

    const rawBpm = readCell('bpm');
    const parsedBpm = Number(rawBpm);
    if (
      !rawBpm ||
      !Number.isFinite(parsedBpm) ||
      !Number.isInteger(parsedBpm) ||
      parsedBpm < 1 ||
      parsedBpm > 200
    ) {
      errors.push({ rowNumber, reason: 'invalid_bpm' });
      continue;
    }

    const utcStr = readCell('measured_at_utc');
    const localStr = readCell('measured_at_local');
    const isoUtc =
      (utcStr ? parseFlexibleTimestampToIsoUtc(utcStr) : null) ??
      (localStr ? parseFlexibleTimestampToIsoUtc(localStr) : null);

    if (!isoUtc) {
      errors.push({ rowNumber, reason: 'invalid_date' });
      continue;
    }

    const rawId = readCell('id');
    const rawDuration = readCell('duration_sec');
    const rawTaps = readCell('tap_count');
    const parsedTaps =
      rawTaps && Number.isInteger(Number(rawTaps)) && Number(rawTaps) >= 0
        ? Number(rawTaps)
        : null;
    const rawMemo = readCell('memo');
    const rawBy = readCell('measured_by');

    rows.push({
      rowNumber,
      id: rawId || undefined,
      measuredAtUtc: isoUtc,
      bpm: parsedBpm,
      durationSec: rawDuration ? parseDurationSec(rawDuration) : null,
      tapCount: parsedTaps,
      contextTags: parseContextTags(readCell('context_tags')),
      memo: rawMemo ? rawMemo.slice(0, 100) : null,
      measuredByName: rawBy || null,
    });
  }

  return {
    ok: true,
    missingRequiredColumns: [],
    rows,
    errors,
  };
}
