import { useEffect, useMemo, useState } from 'react';
import {
  AppState,
  Pressable,
  ScrollView,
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
import { RecordRowItem } from './RecordRowItem';

type PeriodKey = '7d' | '30d' | '90d' | 'all';

const PERIOD_OPTIONS: { key: PeriodKey; labelKey: string; days: number | null }[] = [
  { key: '7d', labelKey: 'history.period7d', days: 7 },
  { key: '30d', labelKey: 'history.period30d', days: 30 },
  { key: '90d', labelKey: 'history.period90d', days: 90 },
  { key: 'all', labelKey: 'history.periodAll', days: null },
];

const CHART_WIDTH = 640;
const CHART_HEIGHT = 240;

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
      const from = nowMs - selectedOpt.days * 86_400_000;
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
        range: { from: nowMs - 30 * 86_400_000, to: nowMs },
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
    const from = Number.isFinite(minT) ? minT : nowMs - 30 * 86_400_000;
    const to = Math.max(nowMs, Number.isFinite(maxT) ? maxT : nowMs);
    return {
      filteredRecords: records,
      range: { from, to },
      bucketMode: mode,
    };
  }, [records, period, nowMs]);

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
      threshold: activePet?.alertThresholdBpm ?? 30,
      range,
      bucketMode,
      theme: 'app-dark',
      locale,
      thresholdLabel: t('home.thresholdLineLabel', {
        threshold: activePet?.alertThresholdBpm ?? 30,
      }),
      emptyLabel: t('history.chartEmpty'),
    });
  }, [
    filteredRecords,
    markersInRange,
    activePet?.alertThresholdBpm,
    range,
    bucketMode,
    locale,
    t,
  ]);

  const groupedByDate = useMemo(() => {
    const groups = new Map<string, SrrRecordRow[]>();
    for (const rec of filteredRecords) {
      const ms = Date.parse(rec.measuredAt);
      const key = Number.isFinite(ms) ? toLocalCalendarDateKey(ms) : rec.measuredAt.slice(0, 10);
      const list = groups.get(key);
      if (list) {
        list.push(rec);
      } else {
        groups.set(key, [rec]);
      }
    }
    return [...groups.entries()];
  }, [filteredRecords]);

  if (!activePet) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.emptyCenter}>
          <Text style={styles.emptyTitle}>{t('history.emptyTitle')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  const isReadOnly = activePet.isMemorial;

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
      setStatusMessage(
        t('history.importSummary', {
          added: picked.summary.added,
          skipped: picked.summary.skippedDuplicate,
          errors: picked.summary.errors.length,
        }),
      );
    } catch {
      setStatusMessage(t('history.importError'));
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = (id: string) => {
    if (isReadOnly) return;
    softDeleteSrrRecord(id);
  };

  const handleEdit = (id: string) => {
    if (isReadOnly) return;
    router.push(`/record/${id}` as Href);
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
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
          <SvgXml xml={chartSvg} width="100%" height={220} />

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

        {groupedByDate.length === 0 ? (
          <View style={styles.emptyCard}>
            <Text style={styles.emptyTitle}>{t('history.emptyTitle')}</Text>
            <Text style={styles.emptyBody}>{t('history.emptyBody')}</Text>
          </View>
        ) : (
          groupedByDate.map(([dateKey, dayRecords]) => (
            <View key={dateKey} style={styles.dateGroup}>
              <Text style={styles.dateHeading}>
                {formatDateHeading(dateKey, locale)}
              </Text>
              {dayRecords.map((rec) => (
                <RecordRowItem
                  key={rec.id}
                  record={rec}
                  thresholdBpm={activePet.alertThresholdBpm}
                  locale={locale}
                  isReadOnly={isReadOnly}
                  onEdit={handleEdit}
                  onDelete={handleDelete}
                />
              ))}
            </View>
          ))
        )}
      </ScrollView>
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
    gap: tokens.spacing.lg,
    paddingBottom: tokens.spacing.xxl,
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
  dateGroup: {
    gap: tokens.spacing.sm,
  },
  dateHeading: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
    fontWeight: '700',
  },
});
