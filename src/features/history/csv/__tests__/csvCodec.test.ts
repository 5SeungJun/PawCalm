import type { ContextTag, SrrRecordRow } from '@/db/schema';
import koLocale from '@/i18n/locales/ko.json';
import {
  buildExportFilename,
  buildSrrCsv,
  parseFlexibleTimestampToIsoUtc,
  parseRawCsvMatrix,
  parseSrrCsv,
  UTF8_BOM,
  type CsvHeaderLabels,
} from '../csvCodec';

const KO_HEADERS: CsvHeaderLabels = {
  id: 'ID',
  measured_at_local: '측정 일시',
  measured_at_utc: '측정 일시(UTC)',
  bpm: '호흡수(BPM)',
  duration_sec: '측정 시간(초)',
  tap_count: '탭 수',
  context_tags: '태그',
  memo: '메모',
  measured_by: '측정자',
  pet_name: '반려동물',
};

describe('csvCodec (UTF-8 BOM, RFC 4180, external aliases)', () => {
  it('exports UTF-8 BOM, CRLF, RFC 4180 quotes/commas/newlines and round-trips cleanly', () => {
    const records: SrrRecordRow[] = [
      {
        id: '11111111-1111-4111-8111-111111111111',
        petId: 'pet-1',
        bpm: 24,
        durationSec: 30,
        tapCount: 12,
        source: 'tap',
        contextTags: ['deep_sleep', 'hot_room'],
        memo: '안정적, "깊은 잠"\n난방 켬',
        measuredByName: '엄마',
        measuredAt: '2026-11-20T14:30:00.000Z',
        createdAt: '2026-11-20T14:30:00.000Z',
        updatedAt: '2026-11-20T14:30:00.000Z',
        deletedAt: null,
        isSynced: false,
      },
    ];

    const csv = buildSrrCsv(
      '보리',
      records,
      KO_HEADERS,
      (tag: ContextTag) => koLocale.tags[tag],
    );

    expect(csv.startsWith(UTF8_BOM)).toBe(true);
    expect(csv.includes('\r\n')).toBe(true);
    expect(csv).toContain('"안정적, ""깊은 잠""\n난방 켬"');

    const parsed = parseSrrCsv(csv);
    expect(parsed.ok).toBe(true);
    expect(parsed.errors).toEqual([]);
    expect(parsed.rows).toHaveLength(1);
    expect(parsed.rows[0]).toEqual({
      rowNumber: 2,
      id: '11111111-1111-4111-8111-111111111111',
      measuredAtUtc: '2026-11-20T14:30:00.000Z',
      bpm: 24,
      durationSec: 30,
      tapCount: 12,
      contextTags: ['deep_sleep', 'hot_room'],
      memo: '안정적, "깊은 잠"\n난방 켬',
      measuredByName: '엄마',
    });
  });

  it('maps external Excel / Cardalis Korean & English header aliases and flexible date formats', () => {
    const koExcel = [
      '날짜,호흡수,비고,상태',
      '2026.11.01 23:15,26,조용히 잠듦,깊은 수면; 더운 실내',
      '2026/11/02,32,약 복용 후,약 변경',
    ].join('\n');

    const parsedKo = parseSrrCsv(koExcel);
    expect(parsedKo.ok).toBe(true);
    expect(parsedKo.errors).toEqual([]);
    expect(parsedKo.rows).toHaveLength(2);
    expect(parsedKo.rows[0]?.bpm).toBe(26);
    expect(parsedKo.rows[0]?.contextTags).toEqual(['deep_sleep', 'hot_room']);
    expect(parsedKo.rows[1]?.bpm).toBe(32);
    expect(parsedKo.rows[1]?.contextTags).toEqual(['med_change']);

    const enCardalis = [
      'Date,SRR,Notes',
      '2026-11-03 07:30,22,Restful',
      '2026-11-04,28,"Warm, sunny"',
    ].join('\r\n');

    const parsedEn = parseSrrCsv(enCardalis);
    expect(parsedEn.ok).toBe(true);
    expect(parsedEn.rows).toHaveLength(2);
    expect(parsedEn.rows[0]?.bpm).toBe(22);
    expect(parsedEn.rows[1]?.memo).toBe('Warm, sunny');
  });

  it('reports missing required columns and invalid row numbers cleanly', () => {
    const missingCols = parseSrrCsv('이름,메모\n보리,테스트');
    expect(missingCols.ok).toBe(false);
    expect(missingCols.missingRequiredColumns).toEqual(['bpm', 'date']);

    const partialInvalid = parseSrrCsv(
      'Date,BPM\n2026-11-01 08:00,25\n2026-11-02 08:00,999\nbad-date,24',
    );
    expect(partialInvalid.ok).toBe(true);
    expect(partialInvalid.rows).toHaveLength(1);
    expect(partialInvalid.errors).toEqual([
      { rowNumber: 3, reason: 'invalid_bpm' },
      { rowNumber: 4, reason: 'invalid_date' },
    ]);
  });

  it('parses matrix cells with quotes and sanitizes export filename', () => {
    const matrix = parseRawCsvMatrix(`${UTF8_BOM}a,b\r\n"1,2","hello ""world"""\r\n`);
    expect(matrix).toEqual([
      ['a', 'b'],
      ['1,2', 'hello "world"'],
    ]);

    expect(buildExportFilename('보리 / 강아지', Date.UTC(2026, 11, 4))).toBe(
      'pawcalm_보리_강아지_20261204.csv',
    );
    expect(parseFlexibleTimestampToIsoUtc('2026.02.30')).toBeNull();
    expect(parseFlexibleTimestampToIsoUtc('random garbage 123')).toBeNull();
  });

  it('neutralizes Excel formula injection (=, +, -, @) on export and restores original text on round-trip import', () => {
    const records: SrrRecordRow[] = [
      {
        id: '33333333-3333-4333-8333-333333333333',
        petId: 'pet-1',
        bpm: 26,
        durationSec: 30,
        tapCount: 13,
        source: 'manual',
        contextTags: [],
        memo: '- 기침 1회 확인',
        measuredByName: '=SUM(1,2)',
        measuredAt: '2026-11-21T10:00:00.000Z',
        createdAt: '2026-11-21T10:00:00.000Z',
        updatedAt: '2026-11-21T10:00:00.000Z',
        deletedAt: null,
        isSynced: false,
      },
    ];

    const csv = buildSrrCsv(
      '+보리',
      records,
      KO_HEADERS,
      (tag: ContextTag) => koLocale.tags[tag],
    );
    expect(csv).toContain("'- 기침 1회 확인");
    expect(csv).toContain("'=SUM(1,2)");
    expect(csv).toContain("'+보리");

    const parsed = parseSrrCsv(csv);
    expect(parsed.rows[0]?.memo).toBe('- 기침 1회 확인');
    expect(parsed.rows[0]?.measuredByName).toBe('=SUM(1,2)');
  });

  it('parses Korean and US Excel re-saved AM/PM timestamps accurately', () => {
    const koPm = parseFlexibleTimestampToIsoUtc('2026. 11. 1. 오후 11:15:00');
    const koAmMidnight = parseFlexibleTimestampToIsoUtc('2026-11-01 오전 12:05');
    const usPm = parseFlexibleTimestampToIsoUtc('11/01/2026 11:15 PM');

    expect(koPm).toBe(new Date(2026, 10, 1, 23, 15, 0).toISOString());
    expect(koAmMidnight).toBe(new Date(2026, 10, 1, 0, 5, 0).toISOString());
    expect(usPm).toBe(new Date(2026, 10, 1, 23, 15, 0).toISOString());
  });
});
