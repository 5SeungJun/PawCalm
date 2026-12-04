import {
  aggregateBuckets,
  mergeMedicationMarkers,
  type TrendPoint,
} from '../aggregateBuckets';
import { buildTrendSvg } from '../buildTrendSvg';

describe('aggregateBuckets & mergeMedicationMarkers', () => {
  it('returns raw points unchanged in raw mode and splits normal vs above threshold', () => {
    const pts: TrendPoint[] = [
      { t: 2000, bpm: 34 },
      { t: 1000, bpm: 24 },
      { t: 3000, bpm: 30 },
    ];
    const res = aggregateBuckets(pts, 30, 'raw');
    expect(res.linePoints.map((p) => p.bpm)).toEqual([24, 34, 30]);
    expect(res.normalPoints.map((p) => p.bpm)).toEqual([24, 30]);
    expect(res.abovePoints.map((p) => p.bpm)).toEqual([34]);
  });

  it('aggregates daily averages in daily mode while preserving daily max above-threshold peak', () => {
    const day1Morning = new Date(2026, 10, 10, 8, 0, 0).getTime();
    const day1Noon = new Date(2026, 10, 10, 12, 0, 0).getTime();
    const day1Night = new Date(2026, 10, 10, 22, 0, 0).getTime();
    const day2Morning = new Date(2026, 10, 11, 8, 0, 0).getTime();

    // Day 1 average is (20 + 22 + 36) / 3 = 26 (<= 30), YET peak 36 > 30 MUST be preserved!
    const res = aggregateBuckets(
      [
        { t: day1Morning, bpm: 20 },
        { t: day1Noon, bpm: 22 },
        { t: day1Night, bpm: 36 },
        { t: day2Morning, bpm: 24 },
      ],
      30,
      'daily',
    );

    expect(res.linePoints).toHaveLength(2);
    expect(res.linePoints[0]?.bpm).toBe(26);
    expect(res.linePoints[1]?.bpm).toBe(24);
    expect(res.abovePoints).toEqual([
      { t: day1Night, bpm: 36, isPeak: true },
    ]);
    expect(res.normalPoints).toHaveLength(1);
    expect(res.normalPoints[0]?.bpm).toBe(24);
  });

  it('merges medications.changeHistory and srr_records med_change tags chronologically', () => {
    const merged = mergeMedicationMarkers(
      [
        {
          deletedAt: null,
          changeHistory: [
            { at: '2026-11-12T08:00:00.000Z', type: 'dose_change', label: 'Pimobendan 2.5mg' },
            { at: '2026-11-01T08:00:00.000Z', type: 'start', label: 'Pimobendan 1.25mg' },
          ],
        },
        {
          deletedAt: '2026-11-15T00:00:00.000Z',
          changeHistory: [
            { at: '2026-11-05T08:00:00.000Z', type: 'start', label: 'Deleted Med' },
          ],
        },
      ],
      [
        {
          deletedAt: null,
          measuredAt: '2026-11-08T10:00:00.000Z',
          contextTags: ['deep_sleep', 'med_change'],
          memo: '이뇨제 증량',
        },
        {
          deletedAt: null,
          measuredAt: '2026-11-09T10:00:00.000Z',
          contextTags: ['deep_sleep'],
          memo: 'ignored non-med-change',
        },
        {
          deletedAt: null,
          measuredAt: '2026-11-14T10:00:00.000Z',
          contextTags: ['med_change'],
          memo: null,
        },
      ],
      '약 변경',
    );

    expect(merged.map((m) => m.label)).toEqual([
      'Pimobendan 1.25mg',
      '이뇨제 증량',
      'Pimobendan 2.5mg',
      '약 변경',
    ]);
  });
});

describe('buildTrendSvg', () => {
  const from = Date.UTC(2026, 10, 1, 0, 0, 0);
  const to = Date.UTC(2026, 10, 8, 0, 0, 0);

  it('renders threshold line at exact Y coordinate, med markers, and dual-encoded diamonds', () => {
    const svg = buildTrendSvg(
      [
        { t: Date.UTC(2026, 10, 2, 12, 0, 0), bpm: 22 },
        { t: Date.UTC(2026, 10, 4, 12, 0, 0), bpm: 36 },
        { t: Date.UTC(2026, 10, 6, 12, 0, 0), bpm: 26 },
      ],
      [{ t: Date.UTC(2026, 10, 3, 12, 0, 0), label: 'Pimobendan 2.5mg' }],
      {
        width: 640,
        height: 240,
        threshold: 30,
        range: { from, to },
        bucketMode: 'raw',
        theme: 'app-dark',
        locale: 'en',
        thresholdLabel: 'Ref 30',
      },
    );

    // yMax = ceil(max(30+10, 36+5, 40) / 10) * 10 = 50
    // plotTop = 28, plotBottom = 212 -> plotH = 184
    // threshold 30 -> y = 212 - (30/50)*184 = 212 - 110.4 = 101.6
    expect(svg).toContain('data-role="threshold-line" x1="36" y1="101.6" x2="622" y2="101.6"');
    expect(svg).toContain('data-role="med-marker"');
    expect(svg).toContain('data-role="trend-line"');
    expect(svg).toContain('data-role="point-normal"');
    expect(svg).toContain('data-role="point-above"');
    expect(svg).toContain('Ref 30');
    expect(svg).toMatchSnapshot();
  });

  it('supports print theme for future PDF sharing', () => {
    const svg = buildTrendSvg(
      [
        { t: Date.UTC(2026, 10, 2, 12, 0, 0), bpm: 24 },
        { t: Date.UTC(2026, 10, 5, 12, 0, 0), bpm: 28 },
      ],
      [],
      {
        width: 640,
        height: 220,
        threshold: 30,
        range: { from, to },
        bucketMode: 'raw',
        theme: 'print',
        locale: 'ko',
        thresholdLabel: '기준 30',
      },
    );

    expect(svg).toContain('fill="#FFFFFF"');
    expect(svg).toContain('기준 30');
    expect(svg.startsWith('<svg ')).toBe(true);
    expect(svg.endsWith('</svg>')).toBe(true);
  });

  it('builds 90-day 500-record seed SVG in well under 300ms while preserving peaks (AC-HI1)', () => {
    const endMs = Date.UTC(2026, 11, 4, 0, 0, 0);
    const startMs = endMs - 90 * 86_400_000;
    const seedPoints: TrendPoint[] = [];

    for (let i = 0; i < 500; i += 1) {
      const t = startMs + Math.floor((i / 499) * 90 * 86_400_000);
      const bpm = i % 37 === 0 ? 38 : 20 + (i % 8);
      seedPoints.push({ t, bpm });
    }

    const t0 = performance.now();
    const svg = buildTrendSvg(seedPoints, [], {
      width: 640,
      height: 240,
      threshold: 30,
      range: { from: startMs, to: endMs },
      bucketMode: 'daily',
      theme: 'app-dark',
      locale: 'ko',
    });
    const elapsedMs = performance.now() - t0;

    expect(elapsedMs).toBeLessThan(300);
    expect(svg).toContain('data-role="point-above-peak"');
    expect(svg).toContain('data-role="trend-line"');
  });

  it('suppresses duplicate adjacent X-axis date labels on narrow same-day ranges', () => {
    const sameDayStart = new Date(2026, 11, 4, 9, 0, 0).getTime();
    const sameDayEnd = new Date(2026, 11, 4, 15, 0, 0).getTime();
    const svg = buildTrendSvg(
      [{ t: new Date(2026, 11, 4, 12, 0, 0).getTime(), bpm: 24 }],
      [],
      {
        width: 360,
        height: 196,
        threshold: 30,
        range: { from: sameDayStart, to: sameDayEnd },
        bucketMode: 'daily',
        theme: 'app-dark',
        locale: 'en',
      },
    );

    const matches = svg.match(/>12\/4<\/text>/g) ?? [];
    expect(matches).toHaveLength(1);
  });
});
