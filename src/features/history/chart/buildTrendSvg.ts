import { tokens } from '@/theme/tokens';
import {
  aggregateBuckets,
  type BucketMode,
  type TrendMarker,
  type TrendPoint,
} from './aggregateBuckets';

export type ChartTheme = 'app-dark' | 'print';

export interface TrendOptions {
  width: number;
  height: number;
  threshold: number;
  range: { from: number; to: number };
  bucketMode: BucketMode;
  theme: ChartTheme;
  locale: 'ko' | 'en';
  thresholdLabel?: string;
  emptyLabel?: string;
}

const PAD_TOP = 28;
const PAD_RIGHT = 18;
const PAD_BOTTOM = 28;
const PAD_LEFT = 36;

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function formatAxisDate(epochMs: number, locale: 'ko' | 'en'): string {
  const date = new Date(epochMs);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return new Intl.DateTimeFormat(locale === 'ko' ? 'ko-KR' : 'en-US', {
    month: 'numeric',
    day: 'numeric',
  }).format(date);
}

function diamondPoints(cx: number, cy: number, r: number): string {
  return `${round1(cx)},${round1(cy - r)} ${round1(cx + r)},${round1(cy)} ${round1(cx)},${round1(cy + r)} ${round1(cx - r)},${round1(cy)}`;
}

export function buildTrendSvg(
  points: TrendPoint[],
  markers: TrendMarker[],
  options: TrendOptions,
): string {
  const {
    width,
    height,
    threshold,
    range,
    bucketMode,
    theme,
    locale,
    thresholdLabel,
    emptyLabel,
  } = options;

  const palette = theme === 'print' ? tokens.chart.print : tokens.chart.appDark;
  const plotLeft = PAD_LEFT;
  const plotRight = Math.max(plotLeft + 20, width - PAD_RIGHT);
  const plotTop = PAD_TOP;
  const plotBottom = Math.max(plotTop + 20, height - PAD_BOTTOM);
  const plotW = plotRight - plotLeft;
  const plotH = plotBottom - plotTop;

  const inRangePoints = points.filter(
    (p) => p.t >= range.from && p.t <= range.to,
  );
  const inRangeMarkers = markers.filter(
    (m) => m.t >= range.from && m.t <= range.to,
  );

  const series = aggregateBuckets(inRangePoints, threshold, bucketMode);

  let maxDataBpm = 0;
  for (const p of series.linePoints) {
    if (p.bpm > maxDataBpm) maxDataBpm = p.bpm;
  }
  for (const p of series.abovePoints) {
    if (p.bpm > maxDataBpm) maxDataBpm = p.bpm;
  }

  const yMin = 0;
  const rawYMax = Math.max(threshold + 10, maxDataBpm + 5, 40);
  const yMax = Math.ceil(rawYMax / 10) * 10;
  const yStep = yMax > 80 ? 20 : 10;

  const timeSpan = Math.max(1, range.to - range.from);
  const mapX = (t: number): number => {
    if (range.to <= range.from) {
      return round1(plotLeft + plotW / 2);
    }
    const ratio = Math.min(1, Math.max(0, (t - range.from) / timeSpan));
    return round1(plotLeft + ratio * plotW);
  };
  const mapY = (bpm: number): number => {
    const ratio = Math.min(1, Math.max(0, (bpm - yMin) / (yMax - yMin)));
    return round1(plotBottom - ratio * plotH);
  };

  const parts: string[] = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="100%" height="100%">`,
  );
  parts.push(
    `<rect x="0" y="0" width="${width}" height="${height}" rx="12" fill="${palette.bg}" />`,
  );

  // Horizontal gridlines & Y-axis labels
  for (let bpm = yMin; bpm <= yMax; bpm += yStep) {
    const y = mapY(bpm);
    parts.push(
      `<line x1="${plotLeft}" y1="${y}" x2="${plotRight}" y2="${y}" stroke="${palette.grid}" stroke-width="1" vector-effect="non-scaling-stroke" />`,
    );
    parts.push(
      `<text x="${plotLeft - 6}" y="${round1(y + 4)}" text-anchor="end" font-size="10" fill="${palette.axisText}">${bpm}</text>`,
    );
  }

  // X-axis date ticks (up to 4 evenly spaced ticks, skipping adjacent duplicate dates)
  const tickCount = 4;
  let prevTickLabel = '';
  for (let i = 0; i < tickCount; i += 1) {
    const ratio = i / (tickCount - 1);
    const t = Math.round(range.from + ratio * (range.to - range.from));
    const x = round1(plotLeft + ratio * plotW);
    const anchor = i === 0 ? 'start' : i === tickCount - 1 ? 'end' : 'middle';
    const rawLabel = formatAxisDate(t, locale);
    if (rawLabel && rawLabel !== prevTickLabel) {
      prevTickLabel = rawLabel;
      parts.push(
        `<text x="${x}" y="${height - 8}" text-anchor="${anchor}" font-size="10" fill="${palette.axisText}">${escapeXml(rawLabel)}</text>`,
      );
    }
  }

  // Horizontal dashed threshold line
  const thresholdY = mapY(threshold);
  parts.push(
    `<line data-role="threshold-line" x1="${plotLeft}" y1="${thresholdY}" x2="${plotRight}" y2="${thresholdY}" stroke="${palette.thresholdLine}" stroke-width="1.5" stroke-dasharray="4 4" vector-effect="non-scaling-stroke" />`,
  );
  if (thresholdLabel) {
    parts.push(
      `<text x="${plotRight - 2}" y="${round1(thresholdY - 4)}" text-anchor="end" font-size="10" font-weight="600" fill="${palette.thresholdText}">${escapeXml(thresholdLabel)}</text>`,
    );
  }

  // Vertical medication change markers with numbered badges
  inRangeMarkers.forEach((marker, idx) => {
    const x = mapX(marker.t);
    const badgeNum = idx + 1;
    parts.push(
      `<line data-role="med-marker" x1="${x}" y1="${plotTop}" x2="${x}" y2="${plotBottom}" stroke="${palette.markerLine}" stroke-width="1.2" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />`,
    );
    parts.push(
      `<circle cx="${x}" cy="${plotTop - 10}" r="8" fill="${palette.markerBadgeBg}" stroke="${palette.markerLine}" stroke-width="1" />`,
    );
    parts.push(
      `<text x="${x}" y="${plotTop - 6.5}" text-anchor="middle" font-size="9" font-weight="700" fill="${palette.markerBadgeText}">${badgeNum}</text>`,
    );
  });

  if (series.linePoints.length === 0) {
    if (emptyLabel) {
      parts.push(
        `<text x="${round1(plotLeft + plotW / 2)}" y="${round1(plotTop + plotH / 2)}" text-anchor="middle" font-size="12" fill="${palette.emptyText}">${escapeXml(emptyLabel)}</text>`,
      );
    }
    parts.push('</svg>');
    return parts.join('');
  }

  // Trend polyline
  if (series.linePoints.length >= 2) {
    const polyCoords = series.linePoints
      .map((p) => `${mapX(p.t)},${mapY(p.bpm)}`)
      .join(' ');
    parts.push(
      `<polyline data-role="trend-line" fill="none" stroke="${palette.line}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" points="${polyCoords}" />`,
    );
  }

  // Normal data points (circles)
  for (const p of series.normalPoints) {
    parts.push(
      `<circle data-role="point-normal" cx="${mapX(p.t)}" cy="${mapY(p.bpm)}" r="3.5" fill="${palette.pointNormal}" />`,
    );
  }

  // Above-threshold points & daily peaks (dual-encoded diamond markers)
  for (const p of series.abovePoints) {
    const role = p.isPeak ? 'point-above-peak' : 'point-above';
    parts.push(
      `<polygon data-role="${role}" points="${diamondPoints(mapX(p.t), mapY(p.bpm), 5)}" fill="${palette.pointAbove}" stroke="${palette.pointAboveStroke}" stroke-width="1" />`,
    );
  }

  parts.push('</svg>');
  return parts.join('');
}
