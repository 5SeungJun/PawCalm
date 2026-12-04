import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export interface RawSqliteReadable {
  getAllSync<T = Record<string, unknown>>(source: string): T[];
}

export interface EmergencyCsvResult {
  csv: string;
  rowCount: number;
}

const UTF8_BOM = '\uFEFF';
const CRLF = '\r\n';

function escapeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return '';
  }
  const str = typeof value === 'string' ? value : JSON.stringify(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildEmergencyCsvFromSqlite(
  sqlite: RawSqliteReadable,
): EmergencyCsvResult {
  let rows: Record<string, unknown>[];
  try {
    rows = sqlite.getAllSync<Record<string, unknown>>(
      'SELECT * FROM srr_records',
    );
  } catch {
    return { csv: '', rowCount: 0 };
  }

  if (rows.length === 0) {
    return { csv: '', rowCount: 0 };
  }

  const columnSet = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      columnSet.add(key);
    }
  }
  const columns = [...columnSet];
  if (columns.length === 0) {
    return { csv: '', rowCount: 0 };
  }

  const headerLine = columns.map(escapeCsvCell).join(',');
  const dataLines = rows.map((row) =>
    columns.map((col) => escapeCsvCell(row[col])).join(','),
  );

  return {
    csv: `${UTF8_BOM}${[headerLine, ...dataLines].join(CRLF)}${CRLF}`,
    rowCount: rows.length,
  };
}

export async function shareEmergencyCsv(
  sqlite: RawSqliteReadable,
): Promise<{ exported: boolean; rowCount: number }> {
  const { csv, rowCount } = buildEmergencyCsvFromSqlite(sqlite);
  if (rowCount === 0 || csv.length === 0) {
    return { exported: false, rowCount: 0 };
  }

  const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const file = new File(Paths.cache, `pawcalm_emergency_backup_${dateTag}.csv`);
  file.create({ overwrite: true });
  await file.write(csv);

  await Sharing.shareAsync(file.uri, {
    mimeType: 'text/csv',
    UTI: 'public.comma-separated-values-text',
  });

  return { exported: true, rowCount };
}
