import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AppState,
  Pressable,
  SectionList,
  type SectionListRenderItemInfo,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SvgXml } from 'react-native-svg';
import { useTranslation } from 'react-i18next';
import { useActivePets } from '@/db/hooks/useActivePets';
import { usePetHistory } from '@/db/hooks/usePetHistory';
import { softDeleteSrrRecord } from '@/db/repositories/srrRepo';
import type { ContextTag, SrrRecordRow } from '@/db/schema';
import { useAppPrefsStore } from '@/stores/useAppPrefsStore';
import { tokens } from '@/theme/tokens';
import {
  mergeMedicationMarkers,
  toLocalCalendarDateKey,
  type BucketMode,
} from './chart/aggregateBuckets';
import { buildTrendSvg } from './chart/buildTrendSvg';
import type { CsvHeaderLabels } from './csv/csvCodec';
import {
  exportPetRecordsToCsv,
  pickAndImportCsvForPet,
} from './csv/csvFiles';
import { generateAndShareVetPdf } from '@/features/report/generatePdf';
import { RecordRowItem } from './RecordRowItem';

type PeriodKey = '7d' | '30d' | '90d' | 'all';

interface DateSection {
  dateKey: string;
  data: SrrRecordRow[];
}

const PERIOD_OPTIONS: { key: PeriodKey; labelKey: string; days: number | null }[] = [
  { key: '7d', labelKey: 'history.period7d', days: 7 },
  { key: '30d', labelKey: 'history.period30d', days: 30 },
  { key: '90d', labelKey: 'history.period90d', days: 90 },
  { key: 'all', labelKey: 'history.periodAll', days: null },
];

// Mobile-native logical viewport scale (eliminates 5px shrunken text & letterboxing)
const CHART_WIDTH = 360;
const CHART_HEIGHT = 196;
const HALF_DAY_MS = 12 * 3_600_000;
const ONE_DAY_MS = 24 * 3_600_000;

function formatDateHeading(dateKey: string, locale: 'ko' | 'en'): string {
  const parts = dateKey.split('-');
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const day = Number(parts[2]);
  if (!year || !month || !day) return dateKey;
  const date = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat(locale === 'ko' ? 'ko-KR' : 'en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    weekday: 'short',
  }).format(date);
}

export function HistoryScreen() {
  const { t, i18n } = useTranslation();
  const locale: 'ko' | 'en' = i18n.language === 'ko' ? 'ko' : 'en';

  const { pets } = useActivePets();
  const storedPetId = useAppPrefsStore((s) => s.activePetId);
  const activePet = pets.find((p) => p.id === storedPetId) ?? pets[0] ?? null;

  const { records, medications } = usePetHistory(activePet?.id ?? null);

  const [period, setPeriod] = useState<PeriodKey>('30d');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        setNowMs(Date.now());
      }
    });
    return () => {
      sub.remove();
    };
  }, []);

  const { filteredRecords, range, bucketMode } = useMemo(() => {
    const selectedOpt =
      PERIOD_OPTIONS.find((o) => o.key === period) ?? PERIOD_OPTIONS[1]!;
    const mode: BucketMode =
      period === '90d' || period === 'all' ? 'daily' : 'raw';

    if (selectedOpt.days !== null) {
      const from = nowMs - selectedOpt.days * ONE_DAY_MS;
      const to = nowMs;
      const filtered = records.filter((r) => {
        const ms = Date.parse(r.measuredAt);
        return Number.isFinite(ms) && ms >= from && ms <= to;
      });
      return { filteredRecords: filtered, range: { from, to }, bucketMode: mode };
    }

    if (records.length === 0) {
      return {
        filteredRecords: [],
        range: { from: nowMs - 30 * ONE_DAY_MS, to: nowMs },
        bucketMode: mode,
      };
    }

    let minT = Infinity;
    let maxT = -Infinity;
    for (const r of records) {
      const ms = Date.parse(r.measuredAt);
      if (Number.isFinite(ms)) {
        if (ms < minT) minT = ms;
        if (ms > maxT) maxT = ms;
      }
    }
    let from = Number.isFinite(minT) ? minT : nowMs - 30 * ONE_DAY_MS;
    let to = Math.max(nowMs, Number.isFinite(maxT) ? maxT : nowMs);

    // Ensure at least a 24h span (±12h around midpoint) so single-point charts never collide with Y-axis
    if (to - from < ONE_DAY_MS) {
      const mid = Math.round((from + to) / 2);
      from = mid - HALF_DAY_MS;
      to = Math.max(to, mid + HALF_DAY_MS);
    }

    return {
      filteredRecords: records,
      range: { from, to },
      bucketMode: mode,
    };
  }, [records, period, nowMs]);

  const thresholdBpm = activePet?.alertThresholdBpm ?? 30;

  const periodStats = useMemo(() => {
    if (filteredRecords.length === 0) {
      return null;
    }
    let sum = 0;
    let min = Infinity;
    let max = -Infinity;
    let above = 0;
    for (const r of filteredRecords) {
      sum += r.bpm;
      if (r.bpm < min) min = r.bpm;
      if (r.bpm > max) max = r.bpm;
      if (r.bpm > thresholdBpm) above += 1;
    }
    return {
      avg: Math.round(sum / filteredRecords.length),
      min,
      max,
      above,
    };
  }, [filteredRecords, thresholdBpm]);

  const allMarkers = useMemo(
    () =>
      mergeMedicationMarkers(
        medications,
        records,
        t('history.medChangeFallback'),
      ),
    [medications, records, t],
  );

  const markersInRange = useMemo(
    () => allMarkers.filter((m) => m.t >= range.from && m.t <= range.to),
    [allMarkers, range],
  );

  const chartSvg = useMemo(() => {
    const points = filteredRecords
      .map((r) => ({ t: Date.parse(r.measuredAt), bpm: r.bpm }))
      .filter((p) => Number.isFinite(p.t));

    return buildTrendSvg(points, markersInRange, {
      width: CHART_WIDTH,
      height: CHART_HEIGHT,
      threshold: thresholdBpm,
      range,
      bucketMode,
      theme: 'app-dark',
      locale,
      thresholdLabel: t('home.thresholdLineLabel', {
        threshold: thresholdBpm,
      }),
      emptyLabel: t('history.chartEmpty'),
    });
  }, [
    filteredRecords,
    markersInRange,
    thresholdBpm,
    range,
    bucketMode,
    locale,
    t,
  ]);

  const sections = useMemo<DateSection[]>(() => {
    const groups = new Map<string, SrrRecordRow[]>();
    for (const rec of filteredRecords) {
      const ms = Date.parse(rec.measuredAt);
      const key = Number.isFinite(ms)
        ? toLocalCalendarDateKey(ms)
        : rec.measuredAt.slice(0, 10);
      const list = groups.get(key);
      if (list) {
        list.push(rec);
      } else {
        groups.set(key, [rec]);
      }
    }
    return [...groups.entries()].map(([dateKey, data]) => ({ dateKey, data }));
  }, [filteredRecords]);

  const isReadOnly = activePet?.isMemorial ?? false;

  const handleDelete = useCallback(
    (id: string) => {
      if (isReadOnly) return;
      softDeleteSrrRecord(id);
    },
    [isReadOnly],
  );

  const handleEdit = useCallback(
    (id: string) => {
      if (isReadOnly) return;
      router.push(`/record/${id}` as Href);
    },
    [isReadOnly],
  );

  const renderRecordItem = useCallback(
    ({ item }: SectionListRenderItemInfo<SrrRecordRow, DateSection>) => (
      <View style={styles.itemRowWrap}>
        <RecordRowItem
          record={item}
          thresholdBpm={thresholdBpm}
          locale={locale}
          isReadOnly={isReadOnly}
          onEdit={handleEdit}
          onDelete={handleDelete}
        />
      </View>
    ),
    [handleDelete, handleEdit, isReadOnly, locale, thresholdBpm],
  );

  const renderSectionHeader = useCallback(
    ({ section }: { section: DateSection }) => (
      <Text style={styles.dateHeading}>
        {formatDateHeading(section.dateKey, locale)}
      </Text>
    ),
    [locale],
  );

  if (!activePet) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.emptyCenter}>
          <Text style={styles.emptyTitle}>{t('history.emptyTitle')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const handleExportCsv = async () => {
    if (busy) return;
    setBusy(true);
    setStatusMessage(null);
    try {
      const headers: CsvHeaderLabels = {
        id: t('csv.headers.id'),
        measured_at_local: t('csv.headers.measured_at_local'),
        measured_at_utc: t('csv.headers.measured_at_utc'),
        bpm: t('csv.headers.bpm'),
        duration_sec: t('csv.headers.duration_sec'),
        tap_count: t('csv.headers.tap_count'),
        context_tags: t('csv.headers.context_tags'),
        memo: t('csv.headers.memo'),
        measured_by: t('csv.headers.measured_by'),
        pet_name: t('csv.headers.pet_name'),
      };
      const res = await exportPetRecordsToCsv(
        activePet.name,
        records,
        headers,
        (tag: ContextTag) => t(`tags.${tag}`),
      );
      if (!res.exported) {
        setStatusMessage(t('history.exportEmpty'));
      }
    } catch {
      setStatusMessage(t('history.exportError'));
    } finally {
      setBusy(false);
    }
  };

  const handleImportCsv = async () => {
    if (busy || isReadOnly) return;
    setBusy(true);
    setStatusMessage(null);
    try {
      const picked = await pickAndImportCsvForPet(activePet.id);
      if (picked.canceled) return;

      if (!picked.summary.ok) {
        setStatusMessage(t('history.importMissingColumns'));
        return;
      }
      const { added, skippedDuplicate, errors } = picked.summary;
      if (errors.length > 0) {
        const rowPreview =
          errors
            .slice(0, 3)
            .map((e) => e.rowNumber)
            .join(', ') + (errors.length > 3 ? '…' : '');
        setStatusMessage(
          t('history.importSummaryWithRows', {
            added,
            skipped: skippedDuplicate,
            errors: errors.length,
            rows: rowPreview,
          }),
        );
      } else {
        setStatusMessage(
          t('history.importSummary', {
            added,
            skipped: skippedDuplicate,
            errors: 0,
          }),
        );
      }
    } catch {
      setStatusMessage(t('history.importError'));
    } finally {
      setBusy(false);
    }
  };

  const handleExportPdf = async () => {
    if (busy) return;
    setBusy(true);
    setStatusMessage(null);
    try {
      const selectedOpt =
        PERIOD_OPTIONS.find((o) => o.key === period) ?? PERIOD_OPTIONS[1]!;
      const res = await generateAndShareVetPdf({
        pet: activePet,
        records: filteredRecords,
        medications,
        range,
        bucketMode,
        locale,
        generatedAtMs: Date.now(),
        labels: {
          appName: t('common.appName'),
          reportTitle: t('pdf.reportTitle'),
          speciesLabel: t(activePet.species === 'cat' ? 'common.cat' : 'common.dog'),
          periodText: t(selectedOpt.labelKey),
          periodLabel: t('pdf.periodLabel'),
          thresholdLabel: t('pdf.thresholdLabel'),
          thresholdLineLabel: t('home.thresholdLineLabel', {
            threshold: thresholdBpm,
          }),
          generatedAtLabel: t('pdf.generatedAtLabel'),
          summaryCount: t('pdf.summaryCount'),
          summaryAvg: t('pdf.summaryAvg'),
          summaryMin: t('pdf.summaryMin'),
          summaryMax: t('pdf.summaryMax'),
          summaryAbove: t('pdf.summaryAbove'),
          bpmUnit: t('common.bpmUnit'),
          countText: (count) => t('pdf.countUnit', { count }),
          chartSectionTitle: t('pdf.chartSectionTitle'),
          chartEmpty: t('history.chartEmpty'),
          medNotesTitle: t('pdf.medNotesTitle'),
          medChangeFallback: t('history.medChangeFallback'),
          tableSectionTitle: (limit) => t('pdf.tableSectionTitle', { limit }),
          colDateTime: t('pdf.colDateTime'),
          colBpm: t('pdf.colBpm'),
          colStatus: t('pdf.colStatus'),
          colTags: t('pdf.colTags'),
          colMemo: t('pdf.colMemo'),
          colMeasuredBy: t('pdf.colMeasuredBy'),
          statusWithin: t('pdf.statusWithin'),
          statusAbove: t('pdf.statusAbove'),
          tableTruncatedNote: (shown, total) =>
            t('pdf.tableTruncatedNote', { shown, total }),
          tagLabel: (tag: ContextTag) => t(`tags.${tag}`),
          disclaimerShort: t('legal.disclaimerShort'),
          referenceSource: t('legal.referenceSource'),
          qrCaption: t('pdf.qrCaption'),
        },
      });
      if (res.status === 'empty') {
        setStatusMessage(t('pdf.exportEmpty'));
      } else if (res.status === 'gated') {
        setStatusMessage(`${t('pdf.proGateTitle')} — ${t('pdf.proGateMessage')}`);
      } else if (res.status === 'unavailable') {
        setStatusMessage(t('pdf.exportError'));
      }
    } catch {
      setStatusMessage(t('pdf.exportError'));
    } finally {
      setBusy(false);
    }
  };

  const listHeader = (
    <View style={styles.headerStack}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{t('history.title')}</Text>
        <Text style={styles.petName}>{activePet.name}</Text>
      </View>

      {isReadOnly ? (
        <View style={styles.memorialBanner}>
          <Text style={styles.memorialText}>
            {t('history.memorialReadOnly')}
          </Text>
        </View>
      ) : null}

      <View style={styles.periodBar}>
        {PERIOD_OPTIONS.map((opt) => {
          const selected = period === opt.key;
          return (
            <Pressable
              key={opt.key}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setPeriod(opt.key)}
              style={[styles.periodBtn, selected && styles.periodBtnActive]}
            >
              <Text
                style={[
                  styles.periodText,
                  selected && styles.periodTextActive,
                ]}
              >
                {t(opt.labelKey)}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.chartCard}>
        {periodStats ? (
          <View style={styles.periodStatsRow}>
            <View style={styles.statPill}>
              <Text style={styles.statLabel}>{t('home.avgLabel')}</Text>
              <Text style={styles.statValue}>{periodStats.avg}</Text>
            </View>
            <View style={styles.statPill}>
              <Text style={styles.statLabel}>{t('home.minLabel')}</Text>
              <Text style={styles.statValue}>{periodStats.min}</Text>
            </View>
            <View style={styles.statPill}>
              <Text style={styles.statLabel}>{t('home.maxLabel')}</Text>
              <Text style={styles.statValue}>{periodStats.max}</Text>
            </View>
            <View style={styles.statPill}>
              <Text style={styles.statLabel}>{t('history.aboveShort')}</Text>
              <Text
                style={[
                  styles.statValue,
                  periodStats.above > 0 && styles.statValueAbove,
                ]}
              >
                {periodStats.above}
              </Text>
            </View>
          </View>
        ) : null}

        <View style={styles.chartSvgWrap}>
          <SvgXml xml={chartSvg} width="100%" height="100%" />
        </View>

        {markersInRange.length > 0 ? (
          <View style={styles.markersBox}>
            <Text style={styles.markersTitle}>
              {t('history.medMarkersTitle')}
            </Text>
            {markersInRange.map((marker, idx) => (
              <Text key={`${marker.t}-${idx}`} style={styles.markerRow}>
                {`${idx + 1}. ${formatDateHeading(toLocalCalendarDateKey(marker.t), locale)} · ${marker.label}`}
              </Text>
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.actionsGrid}>
        {!isReadOnly ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/record/new' as Href)}
            style={styles.primaryAction}
          >
            <Ionicons
              name="add-circle-outline"
              size={18}
              color={tokens.app.accentText}
            />
            <Text style={styles.primaryActionText}>
              {t('history.addManualButton')}
            </Text>
          </Pressable>
        ) : null}

        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void handleExportPdf();
          }}
          disabled={busy}
          style={styles.secondaryAction}
        >
          <Ionicons
            name="document-text-outline"
            size={16}
            color={tokens.app.accent}
          />
          <Text style={styles.secondaryActionText}>
            {t('history.exportPdfButton')}
          </Text>
        </Pressable>

        <View style={styles.csvRow}>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void handleExportCsv();
            }}
            disabled={busy}
            style={styles.secondaryAction}
          >
            <Ionicons
              name="share-outline"
              size={16}
              color={tokens.app.textPrimary}
            />
            <Text style={styles.secondaryActionText}>
              {t('history.exportCsvButton')}
            </Text>
          </Pressable>

          {!isReadOnly ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void handleImportCsv();
              }}
              disabled={busy}
              style={styles.secondaryAction}
            >
              <Ionicons
                name="download-outline"
                size={16}
                color={tokens.app.textPrimary}
              />
              <Text style={styles.secondaryActionText}>
                {t('history.importCsvButton')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      {statusMessage ? (
        <View style={styles.statusBanner}>
          <Text style={styles.statusText}>{statusMessage}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => setStatusMessage(null)}
            style={styles.statusClose}
          >
            <Ionicons name="close" size={16} color={tokens.app.textSecondary} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  const emptyComponent = (
    <View style={styles.emptyCard}>
      <Text style={styles.emptyTitle}>{t('history.emptyTitle')}</Text>
      <Text style={styles.emptyBody}>{t('history.emptyBody')}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        renderItem={renderRecordItem}
        renderSectionHeader={renderSectionHeader}
        ListHeaderComponent={listHeader}
        ListEmptyComponent={emptyComponent}
        stickySectionHeadersEnabled={false}
        initialNumToRender={15}
        maxToRenderPerBatch={15}
        windowSize={7}
        contentContainerStyle={styles.scrollContent}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: tokens.app.bg,
  },
  scrollContent: {
    padding: tokens.spacing.lg,
    paddingBottom: tokens.spacing.xxl,
  },
  headerStack: {
    gap: tokens.spacing.lg,
    marginBottom: tokens.spacing.md,
  },
  emptyCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: tokens.spacing.xl,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
  },
  title: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.xl,
    fontWeight: '700',
  },
  petName: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.md,
    fontWeight: '600',
  },
  memorialBanner: {
    backgroundColor: tokens.app.memorialBg,
    borderColor: tokens.app.memorialBorder,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.md,
  },
  memorialText: {
    color: tokens.app.memorialText,
    fontSize: tokens.typography.sm,
    lineHeight: 20,
  },
  periodBar: {
    flexDirection: 'row',
    gap: tokens.spacing.xs,
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.xs,
  },
  periodBtn: {
    flex: 1,
    minHeight: tokens.touchTarget.min,
    borderRadius: tokens.radius.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  periodBtnActive: {
    backgroundColor: tokens.app.accentBg,
  },
  periodText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  periodTextActive: {
    color: tokens.app.accent,
  },
  chartCard: {
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.lg,
    padding: tokens.spacing.sm,
    gap: tokens.spacing.sm,
  },
  periodStatsRow: {
    flexDirection: 'row',
    gap: tokens.spacing.xs,
    paddingHorizontal: tokens.spacing.xs,
    paddingTop: tokens.spacing.xs,
  },
  statPill: {
    flex: 1,
    backgroundColor: tokens.app.surfaceElevated,
    borderRadius: tokens.radius.sm,
    paddingVertical: 6,
    alignItems: 'center',
  },
  statLabel: {
    color: tokens.app.textMuted,
    fontSize: tokens.typography.xs,
  },
  statValue: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  statValueAbove: {
    color: tokens.app.caution,
  },
  chartSvgWrap: {
    width: '100%',
    aspectRatio: CHART_WIDTH / CHART_HEIGHT,
  },
  markersBox: {
    borderTopWidth: 1,
    borderTopColor: tokens.app.border,
    paddingHorizontal: tokens.spacing.sm,
    paddingTop: tokens.spacing.sm,
    gap: tokens.spacing.xs,
  },
  markersTitle: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
    fontWeight: '700',
  },
  markerRow: {
    color: tokens.app.textMuted,
    fontSize: tokens.typography.xs,
    lineHeight: 17,
  },
  actionsGrid: {
    gap: tokens.spacing.sm,
  },
  primaryAction: {
    minHeight: tokens.touchTarget.min,
    backgroundColor: tokens.app.accent,
    borderRadius: tokens.radius.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: tokens.spacing.sm,
  },
  primaryActionText: {
    color: tokens.app.accentText,
    fontSize: tokens.typography.md,
    fontWeight: '700',
  },
  csvRow: {
    flexDirection: 'row',
    gap: tokens.spacing.sm,
  },
  secondaryAction: {
    flex: 1,
    minHeight: tokens.touchTarget.min,
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: tokens.spacing.xs,
    paddingHorizontal: tokens.spacing.sm,
  },
  secondaryActionText: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: tokens.app.surfaceElevated,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    paddingLeft: tokens.spacing.md,
    paddingRight: tokens.spacing.xs,
    paddingVertical: tokens.spacing.xs,
  },
  statusText: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.sm,
    flex: 1,
  },
  statusClose: {
    width: tokens.touchTarget.min,
    height: tokens.touchTarget.min,
    justifyContent: 'center',
    alignItems: 'center',
  },
  emptyCard: {
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.lg,
    padding: tokens.spacing.xl,
    gap: tokens.spacing.xs,
  },
  emptyTitle: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
    fontWeight: '700',
  },
  emptyBody: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.sm,
    lineHeight: 20,
  },
  dateHeading: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
    fontWeight: '700',
    marginTop: tokens.spacing.md,
    marginBottom: tokens.spacing.xs,
  },
  itemRowWrap: {
    marginBottom: tokens.spacing.sm,
  },
});
