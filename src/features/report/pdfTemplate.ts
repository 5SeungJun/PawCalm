import type { ContextTag, MedicationRow, PetRow, SrrRecordRow } from '@/db/schema';
import {
  mergeMedicationMarkers,
  toLocalCalendarDateKey,
  type BucketMode,
} from '@/features/history/chart/aggregateBuckets';
import { buildTrendSvg } from '@/features/history/chart/buildTrendSvg';
import { tokens } from '@/theme/tokens';
import { buildStaticAppQrSvg } from './qrSvg';

export const PDF_CHART_WIDTH = 680;
export const PDF_CHART_HEIGHT = 240;
export const MAX_TABLE_ROWS_WITH_NOTES = 12;
export const MAX_TABLE_ROWS_NO_NOTES = 15;

export interface PdfTemplateLabels {
  appName: string;
  reportTitle: string;
  speciesLabel: string;
  periodText: string;
  periodLabel: string;
  thresholdLabel: string;
  thresholdLineLabel: string;
  generatedAtLabel: string;
  summaryCount: string;
  summaryAvg: string;
  summaryMin: string;
  summaryMax: string;
  summaryAbove: string;
  bpmUnit: string;
  countText: (count: number) => string;
  chartSectionTitle: string;
  chartEmpty: string;
  medNotesTitle: string;
  medChangeFallback: string;
  tableSectionTitle: (limit: number) => string;
  colDateTime: string;
  colBpm: string;
  colStatus: string;
  colTags: string;
  colMemo: string;
  colMeasuredBy: string;
  statusWithin: string;
  statusAbove: string;
  tableTruncatedNote: (shown: number, total: number) => string;
  tagLabel: (tag: ContextTag) => string;
  disclaimerShort: string;
  referenceSource: string;
  qrCaption: string;
}

export interface PdfTemplateInput {
  pet: PetRow;
  records: SrrRecordRow[];
  medications: MedicationRow[];
  range: { from: number; to: number };
  bucketMode: BucketMode;
  locale: 'ko' | 'en';
  generatedAtMs: number;
  labels: PdfTemplateLabels;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateTime(iso: string, locale: 'ko' | 'en'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat(locale === 'ko' ? 'ko-KR' : 'en-US', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
}

function formatDateOnly(epochMs: number, locale: 'ko' | 'en'): string {
  const date = new Date(epochMs);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat(locale === 'ko' ? 'ko-KR' : 'en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function buildVetReportHtml(input: PdfTemplateInput): string {
  const {
    pet,
    records,
    medications,
    range,
    bucketMode,
    locale,
    generatedAtMs,
    labels,
  } = input;

  const threshold = pet.alertThresholdBpm;
  const sortedDesc = [...records].sort(
    (a, b) => Date.parse(b.measuredAt) - Date.parse(a.measuredAt),
  );

  let sum = 0;
  let min = Infinity;
  let max = -Infinity;
  let aboveCount = 0;
  for (const r of sortedDesc) {
    sum += r.bpm;
    if (r.bpm < min) min = r.bpm;
    if (r.bpm > max) max = r.bpm;
    if (r.bpm > threshold) aboveCount += 1;
  }
  const hasRecords = sortedDesc.length > 0;
  const avg = hasRecords ? Math.round(sum / sortedDesc.length) : 0;

  const points = sortedDesc
    .map((r) => ({ t: Date.parse(r.measuredAt), bpm: r.bpm }))
    .filter((p) => Number.isFinite(p.t));

  const allMarkers = mergeMedicationMarkers(
    medications,
    sortedDesc,
    labels.medChangeFallback,
  );
  const markersInRange = allMarkers.filter(
    (m) => m.t >= range.from && m.t <= range.to,
  );

  const chartSvg = buildTrendSvg(points, markersInRange, {
    width: PDF_CHART_WIDTH,
    height: PDF_CHART_HEIGHT,
    threshold,
    range,
    bucketMode,
    theme: 'print',
    locale,
    thresholdLabel: labels.thresholdLineLabel,
    emptyLabel: labels.chartEmpty,
  });

  const rowLimit =
    markersInRange.length > 0
      ? MAX_TABLE_ROWS_WITH_NOTES
      : MAX_TABLE_ROWS_NO_NOTES;
  const tableRows = sortedDesc.slice(0, rowLimit);
  const isTruncated = sortedDesc.length > tableRows.length;

  const qrSvg = buildStaticAppQrSvg(54);
  const generatedDateStr = formatDateOnly(generatedAtMs, locale);
  const periodRangeStr = `${formatDateOnly(range.from, locale)} – ${formatDateOnly(range.to, locale)}`;

  const markerNotesHtml =
    markersInRange.length > 0
      ? `<div class="med-notes">
          <div class="med-notes-title">${escapeHtml(labels.medNotesTitle)}</div>
          <div class="med-notes-list">
            ${markersInRange
              .slice(0, 6)
              .map(
                (m, idx) =>
                  `<span class="med-note-item"><strong>${idx + 1}.</strong> ${escapeHtml(
                    toLocalCalendarDateKey(m.t),
                  )} · ${escapeHtml(m.label)}</span>`,
              )
              .join('')}
          </div>
        </div>`
      : '';

  const rowsHtml = tableRows
    .map((rec) => {
      const isAbove = rec.bpm > threshold;
      const tagsText = rec.contextTags
        .map((tag) => labels.tagLabel(tag))
        .join(', ');
      const memoText = rec.memo?.trim() ?? '';
      const byText = rec.measuredByName?.trim() ?? '';
      return `<tr class="${isAbove ? 'row-above' : ''}">
        <td class="col-date">${escapeHtml(formatDateTime(rec.measuredAt, locale))}</td>
        <td class="col-bpm"><strong>${rec.bpm}</strong> ${escapeHtml(labels.bpmUnit)}</td>
        <td class="col-status"><span class="badge ${isAbove ? 'badge-above' : 'badge-within'}">${escapeHtml(
          isAbove ? labels.statusAbove : labels.statusWithin,
        )}</span></td>
        <td class="col-tags">${escapeHtml(tagsText || '—')}</td>
        <td class="col-memo">${escapeHtml(memoText || '—')}</td>
        <td class="col-by">${escapeHtml(byText || '—')}</td>
      </tr>`;
    })
    .join('');

  const p = tokens.pdf;

  return `<!DOCTYPE html>
<html lang="${locale}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(labels.appName)} — ${escapeHtml(pet.name)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm;
    }
    * {
      box-sizing: border-box;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: ${p.bg};
      color: ${p.ink};
      font-family: -apple-system, 'Apple SD Gothic Neo', 'Noto Sans CJK KR', 'Malgun Gothic', sans-serif;
      font-size: 10px;
      line-height: 1.4;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page {
      width: 100%;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 1.5px solid ${p.border};
      padding-bottom: 8px;
      gap: 12px;
    }
    .brand {
      font-size: 10px;
      font-weight: 700;
      color: ${p.accentText};
      letter-spacing: 0.4px;
      text-transform: uppercase;
    }
    .report-title {
      font-size: 16px;
      font-weight: 700;
      margin: 2px 0 0 0;
      color: ${p.ink};
    }
    .pet-meta {
      text-align: right;
      font-size: 10px;
      color: ${p.inkSecondary};
    }
    .pet-name {
      font-size: 14px;
      font-weight: 700;
      color: ${p.ink};
    }
    .summary-grid {
      display: flex;
      gap: 8px;
    }
    .summary-card {
      flex: 1;
      background: ${p.surface};
      border: 1px solid ${p.borderLight};
      border-radius: 6px;
      padding: 6px 8px;
      text-align: center;
    }
    .summary-card-above {
      background: ${p.aboveBg};
      border-color: ${p.aboveText};
    }
    .summary-label {
      font-size: 9px;
      color: ${p.inkMuted};
    }
    .summary-value {
      font-size: 13px;
      font-weight: 700;
      color: ${p.ink};
      margin-top: 2px;
    }
    .summary-value-above {
      color: ${p.aboveText};
    }
    .section-title {
      font-size: 11px;
      font-weight: 700;
      color: ${p.ink};
      margin: 0 0 4px 0;
    }
    .chart-box {
      border: 1px solid ${p.borderLight};
      border-radius: 6px;
      padding: 6px;
      background: ${p.bg};
    }
    .chart-svg-wrap {
      width: 100%;
      aspect-ratio: 680 / 240;
    }
    .med-notes {
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px solid ${p.borderLight};
    }
    .med-notes-title {
      font-size: 9px;
      font-weight: 700;
      color: ${p.inkSecondary};
      margin-bottom: 3px;
    }
    .med-notes-list {
      display: flex;
      flex-wrap: wrap;
      gap: 4px 12px;
      font-size: 9px;
      color: ${p.inkSecondary};
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9px;
    }
    th {
      text-align: left;
      background: ${p.surface};
      color: ${p.inkSecondary};
      font-weight: 700;
      padding: 5px 6px;
      border-top: 1px solid ${p.border};
      border-bottom: 1px solid ${p.border};
    }
    td {
      padding: 4px 6px;
      border-bottom: 1px solid ${p.borderLight};
      color: ${p.ink};
      vertical-align: middle;
    }
    tr.row-above {
      background: ${p.aboveBg};
    }
    .col-date {
      white-space: nowrap;
      width: 16%;
    }
    .col-bpm {
      white-space: nowrap;
      width: 12%;
    }
    .col-status {
      white-space: nowrap;
      width: 12%;
    }
    .col-tags {
      width: 22%;
    }
    .col-memo {
      width: 26%;
    }
    .col-by {
      white-space: nowrap;
      width: 12%;
    }
    .badge {
      display: inline-block;
      padding: 1px 5px;
      border-radius: 999px;
      font-size: 8px;
      font-weight: 700;
    }
    .badge-within {
      background: ${p.surface};
      color: ${p.inkSecondary};
      border: 1px solid ${p.border};
    }
    .badge-above {
      background: ${p.bg};
      color: ${p.aboveText};
      border: 1px solid ${p.aboveText};
    }
    .truncated-note {
      font-size: 8.5px;
      color: ${p.inkMuted};
      margin-top: 4px;
      text-align: right;
    }
    .footer {
      margin-top: 6px;
      padding-top: 8px;
      border-top: 1px solid ${p.border};
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .legal-col {
      flex: 1;
      display: flex;
      flex-direction: column;
      gap: 3px;
    }
    .disclaimer {
      font-size: 8.5px;
      font-weight: 700;
      color: ${p.ink};
    }
    .reference {
      font-size: 8px;
      color: ${p.inkSecondary};
    }
    .generated-meta {
      font-size: 8px;
      color: ${p.inkMuted};
    }
    .qr-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 2px;
      flex-shrink: 0;
    }
    .qr-caption {
      font-size: 7.5px;
      color: ${p.inkMuted};
    }
  </style>
</head>
<body>
  <main class="page">
    <header class="header">
      <div>
        <div class="brand">${escapeHtml(labels.appName)}</div>
        <h1 class="report-title">${escapeHtml(labels.reportTitle)}</h1>
      </div>
      <div class="pet-meta">
        <div class="pet-name">${escapeHtml(pet.name)} (${escapeHtml(labels.speciesLabel)})</div>
        <div>${escapeHtml(labels.thresholdLabel)}: <strong>${threshold} ${escapeHtml(labels.bpmUnit)}</strong></div>
        <div>${escapeHtml(labels.periodLabel)}: ${escapeHtml(labels.periodText)} (${escapeHtml(periodRangeStr)})</div>
      </div>
    </header>

    <section class="summary-grid">
      <div class="summary-card">
        <div class="summary-label">${escapeHtml(labels.summaryCount)}</div>
        <div class="summary-value">${escapeHtml(labels.countText(sortedDesc.length))}</div>
      </div>
      <div class="summary-card">
        <div class="summary-label">${escapeHtml(labels.summaryAvg)}</div>
        <div class="summary-value">${hasRecords ? `${avg} ${escapeHtml(labels.bpmUnit)}` : '—'}</div>
      </div>
      <div class="summary-card">
        <div class="summary-label">${escapeHtml(labels.summaryMin)}</div>
        <div class="summary-value">${hasRecords ? `${min} ${escapeHtml(labels.bpmUnit)}` : '—'}</div>
      </div>
      <div class="summary-card">
        <div class="summary-label">${escapeHtml(labels.summaryMax)}</div>
        <div class="summary-value">${hasRecords ? `${max} ${escapeHtml(labels.bpmUnit)}` : '—'}</div>
      </div>
      <div class="summary-card ${aboveCount > 0 ? 'summary-card-above' : ''}">
        <div class="summary-label">${escapeHtml(labels.summaryAbove)}</div>
        <div class="summary-value ${aboveCount > 0 ? 'summary-value-above' : ''}">${escapeHtml(labels.countText(aboveCount))}</div>
      </div>
    </section>

    <section class="chart-box">
      <h2 class="section-title">${escapeHtml(labels.chartSectionTitle)}</h2>
      <div class="chart-svg-wrap">${chartSvg}</div>
      ${markerNotesHtml}
    </section>

    <section>
      <h2 class="section-title">${escapeHtml(labels.tableSectionTitle(rowLimit))}</h2>
      <table>
        <thead>
          <tr>
            <th>${escapeHtml(labels.colDateTime)}</th>
            <th>${escapeHtml(labels.colBpm)}</th>
            <th>${escapeHtml(labels.colStatus)}</th>
            <th>${escapeHtml(labels.colTags)}</th>
            <th>${escapeHtml(labels.colMemo)}</th>
            <th>${escapeHtml(labels.colMeasuredBy)}</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
      ${
        isTruncated
          ? `<div class="truncated-note">${escapeHtml(
              labels.tableTruncatedNote(tableRows.length, sortedDesc.length),
            )}</div>`
          : ''
      }
    </section>

    <footer class="footer">
      <div class="legal-col">
        <div class="disclaimer">${escapeHtml(labels.disclaimerShort)}</div>
        <div class="reference">${escapeHtml(labels.referenceSource)}</div>
        <div class="generated-meta">${escapeHtml(labels.generatedAtLabel)}: ${escapeHtml(generatedDateStr)}</div>
      </div>
      <div class="qr-col">
        ${qrSvg}
        <div class="qr-caption">${escapeHtml(labels.qrCaption)}</div>
      </div>
    </footer>
  </main>
</body>
</html>`;
}
