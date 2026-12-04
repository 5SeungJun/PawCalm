import type { MedicationRow, PetRow, SrrRecordRow } from '@/db/schema';
import { findForbiddenWords } from '@/i18n/forbiddenWords';
import ko from '@/i18n/locales/ko.json';
import en from '@/i18n/locales/en.json';
import {
  buildVetReportHtml,
  MAX_TABLE_ROWS_NO_NOTES,
  MAX_TABLE_ROWS_WITH_NOTES,
  PDF_CHART_HEIGHT,
  PDF_CHART_WIDTH,
  type PdfTemplateInput,
  type PdfTemplateLabels,
} from '../pdfTemplate';
import { generateAndShareVetPdf } from '../generatePdf';

const BASE_TIME = Date.parse('2026-04-20T12:00:00.000Z');

const MOCK_PET: PetRow = {
  id: 'pet-1',
  groupId: null,
  name: '보리',
  species: 'dog',
  alertThresholdBpm: 30,
  isMemorial: false,
  memorialAt: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  deletedAt: null,
  isSynced: false,
};

function makeRecords(count: number): SrrRecordRow[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `rec-${idx}`,
    petId: MOCK_PET.id,
    bpm: idx % 5 === 0 ? 34 : 22,
    durationSec: 30,
    tapCount: idx % 5 === 0 ? 17 : 11,
    source: 'tap',
    contextTags: idx % 2 === 0 ? ['deep_sleep'] : [],
    memo: idx === 0 ? '편안한 수면' : null,
    measuredByName: '엄마',
    measuredAt: new Date(BASE_TIME - idx * 3_600_000 * 6).toISOString(),
    createdAt: new Date(BASE_TIME - idx * 3_600_000 * 6).toISOString(),
    updatedAt: new Date(BASE_TIME - idx * 3_600_000 * 6).toISOString(),
    deletedAt: null,
    isSynced: false,
  }));
}

function makeLabels(locale: 'ko' | 'en'): PdfTemplateLabels {
  const dict = locale === 'ko' ? ko : en;
  return {
    appName: dict.common.appName,
    reportTitle: dict.pdf.reportTitle,
    speciesLabel: dict.common.dog,
    periodText: dict.history.period30d,
    periodLabel: dict.pdf.periodLabel,
    thresholdLabel: dict.pdf.thresholdLabel,
    thresholdLineLabel: dict.home.thresholdLineLabel.replace('{{threshold}}', '30'),
    generatedAtLabel: dict.pdf.generatedAtLabel,
    summaryCount: dict.pdf.summaryCount,
    summaryAvg: dict.pdf.summaryAvg,
    summaryMin: dict.pdf.summaryMin,
    summaryMax: dict.pdf.summaryMax,
    summaryAbove: dict.pdf.summaryAbove,
    bpmUnit: dict.common.bpmUnit,
    countText: (c) => dict.pdf.countUnit.replace('{{count}}', String(c)),
    chartSectionTitle: dict.pdf.chartSectionTitle,
    chartEmpty: dict.history.chartEmpty,
    medNotesTitle: dict.pdf.medNotesTitle,
    medChangeFallback: dict.history.medChangeFallback,
    tableSectionTitle: (limit) =>
      dict.pdf.tableSectionTitle.replace('{{limit}}', String(limit)),
    colDateTime: dict.pdf.colDateTime,
    colBpm: dict.pdf.colBpm,
    colStatus: dict.pdf.colStatus,
    colTags: dict.pdf.colTags,
    colMemo: dict.pdf.colMemo,
    colMeasuredBy: dict.pdf.colMeasuredBy,
    statusWithin: dict.pdf.statusWithin,
    statusAbove: dict.pdf.statusAbove,
    tableTruncatedNote: (shown, total) =>
      dict.pdf.tableTruncatedNote
        .replace('{{shown}}', String(shown))
        .replace('{{total}}', String(total)),
    tagLabel: (tag) => dict.tags[tag],
    disclaimerShort: dict.legal.disclaimerShort,
    referenceSource: dict.legal.referenceSource,
    qrCaption: dict.pdf.qrCaption,
  };
}

function makeInput(overrides?: Partial<PdfTemplateInput>): PdfTemplateInput {
  return {
    pet: MOCK_PET,
    records: makeRecords(25),
    medications: [],
    range: { from: BASE_TIME - 30 * 86_400_000, to: BASE_TIME },
    bucketMode: 'raw',
    locale: 'ko',
    generatedAtMs: BASE_TIME,
    labels: makeLabels('ko'),
    ...overrides,
  };
}

describe('buildVetReportHtml', () => {
  it('uses @page A4 portrait without overflow:hidden, includes shared print SVG, disclaimer, ACVIM source, and static QR', () => {
    const html = buildVetReportHtml(makeInput());

    expect(html).toContain('size: A4 portrait;');
    expect(html).toContain('margin: 12mm;');
    expect(html).not.toMatch(/overflow\s*:\s*hidden/i);
    expect(html).toContain(`viewBox="0 0 ${PDF_CHART_WIDTH} ${PDF_CHART_HEIGHT}"`);
    expect(html).toContain(ko.legal.disclaimerShort);
    expect(html).toContain(ko.legal.referenceSource);
    expect(html).toContain('aria-label="PawCalm QR"');
    expect(findForbiddenWords(html)).toEqual([]);
  });

  it('produces zero forbidden words in English locale as well', () => {
    const html = buildVetReportHtml(
      makeInput({ locale: 'en', labels: makeLabels('en') }),
    );
    expect(html).toContain(en.legal.disclaimerShort);
    expect(html).toContain('ACVIM Consensus Guidelines');
    expect(html).toContain('&lt; 30 breaths/min');
    expect(findForbiddenWords(html)).toEqual([]);
  });

  it('caps table rows at 15 without medication notes and 12 with medication notes', () => {
    const htmlNoNotes = buildVetReportHtml(makeInput({ records: makeRecords(25) }));
    const tbodyNoNotes = htmlNoNotes.split('<tbody>')[1]?.split('</tbody>')[0] ?? '';
    const rowsNoNotes = tbodyNoNotes.match(/<tr/g)?.length ?? 0;
    expect(rowsNoNotes).toBe(MAX_TABLE_ROWS_NO_NOTES);

    const medWithChange: MedicationRow = {
      id: 'med-1',
      petId: MOCK_PET.id,
      name: 'Pimobendan',
      dosage: '1.25mg',
      scheduleTimes: ['08:00', '20:00'],
      changeHistory: [
        {
          at: new Date(BASE_TIME - 5 * 86_400_000).toISOString(),
          type: 'dose_change',
          label: 'Pimobendan 1.25mg',
        },
      ],
      isActive: true,
      createdAt: new Date(BASE_TIME - 10 * 86_400_000).toISOString(),
      updatedAt: new Date(BASE_TIME - 5 * 86_400_000).toISOString(),
      deletedAt: null,
      isSynced: false,
    };

    const htmlWithNotes = buildVetReportHtml(
      makeInput({ records: makeRecords(25), medications: [medWithChange] }),
    );
    const tbodyWithNotes =
      htmlWithNotes.split('<tbody>')[1]?.split('</tbody>')[0] ?? '';
    const rowsWithNotes = tbodyWithNotes.match(/<tr/g)?.length ?? 0;
    expect(rowsWithNotes).toBe(MAX_TABLE_ROWS_WITH_NOTES);
    expect(htmlWithNotes).toContain('Pimobendan 1.25mg');
  });
});

describe('generateAndShareVetPdf', () => {
  it('allows first free PDF and marks pdfFreeUsed after share succeeds', async () => {
    const markPdfFreeUsed = jest.fn();
    const printToFile = jest.fn(async () => ({ uri: 'file:///tmp/report.pdf' }));
    const sharePdf = jest.fn(async () => undefined);

    const result = await generateAndShareVetPdf(makeInput(), {
      isPro: false,
      pdfFreeUsed: false,
      markPdfFreeUsed,
      printToFile,
      isSharingAvailable: async () => true,
      sharePdf,
    });

    expect(result).toEqual({ status: 'shared', uri: 'file:///tmp/report.pdf' });
    expect(printToFile).toHaveBeenCalledTimes(1);
    expect(sharePdf).toHaveBeenCalledTimes(1);
    expect(markPdfFreeUsed).toHaveBeenCalledTimes(1);
  });

  it('gates free users once pdfFreeUsed is true without invoking print', async () => {
    const markPdfFreeUsed = jest.fn();
    const printToFile = jest.fn(async () => ({ uri: 'file:///tmp/report.pdf' }));
    const sharePdf = jest.fn(async () => undefined);

    const result = await generateAndShareVetPdf(makeInput(), {
      isPro: false,
      pdfFreeUsed: true,
      markPdfFreeUsed,
      printToFile,
      isSharingAvailable: async () => true,
      sharePdf,
    });

    expect(result).toEqual({ status: 'gated' });
    expect(printToFile).not.toHaveBeenCalled();
    expect(sharePdf).not.toHaveBeenCalled();
    expect(markPdfFreeUsed).not.toHaveBeenCalled();
  });

  it('allows unlimited PDF generation for Pro users', async () => {
    const markPdfFreeUsed = jest.fn();
    const printToFile = jest.fn(async () => ({ uri: 'file:///tmp/report.pdf' }));
    const sharePdf = jest.fn(async () => undefined);

    const result = await generateAndShareVetPdf(makeInput(), {
      isPro: true,
      pdfFreeUsed: true,
      markPdfFreeUsed,
      printToFile,
      isSharingAvailable: async () => true,
      sharePdf,
    });

    expect(result).toEqual({ status: 'shared', uri: 'file:///tmp/report.pdf' });
    expect(markPdfFreeUsed).not.toHaveBeenCalled();
  });
});
