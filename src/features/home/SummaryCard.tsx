import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import type { Srr7DaySummary } from '@/db/repositories/srrRepo';
import { tokens } from '@/theme/tokens';

interface SummaryCardProps {
  summary: Srr7DaySummary;
  thresholdBpm: number;
}

const SPARKLINE_HEIGHT = 64;

export function SummaryCard({ summary, thresholdBpm }: SummaryCardProps) {
  const { t } = useTranslation();

  if (summary.count === 0) {
    return (
      <View style={styles.card}>
        <Text style={styles.cardTitle}>{t('home.summaryTitle')}</Text>
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTitle}>{t('home.emptySummaryTitle')}</Text>
          <Text style={styles.emptyBody}>{t('home.emptySummaryBody')}</Text>
        </View>
      </View>
    );
  }

  const maxScale = Math.max(
    thresholdBpm + 10,
    summary.maxBpm ?? thresholdBpm,
    40,
  );
  const thresholdBottom = Math.round(
    (thresholdBpm / maxScale) * SPARKLINE_HEIGHT,
  );

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <Text style={styles.cardTitle}>{t('home.summaryTitle')}</Text>
        <Text style={styles.thresholdBadge}>
          {t('home.thresholdLineLabel', { threshold: thresholdBpm })}
        </Text>
      </View>

      <View style={styles.metricsRow}>
        <View style={styles.metricItem}>
          <Text style={styles.metricValue}>{summary.avgBpm ?? '—'}</Text>
          <Text style={styles.metricLabel}>{t('home.avgLabel')}</Text>
        </View>
        <View style={styles.metricItem}>
          <Text style={styles.metricValue}>{summary.minBpm ?? '—'}</Text>
          <Text style={styles.metricLabel}>{t('home.minLabel')}</Text>
        </View>
        <View style={styles.metricItem}>
          <Text style={styles.metricValue}>{summary.maxBpm ?? '—'}</Text>
          <Text style={styles.metricLabel}>{t('home.maxLabel')}</Text>
        </View>
        <View style={styles.metricItem}>
          <Text style={styles.metricValue}>{summary.count}</Text>
          <Text style={styles.metricLabel}>{t('home.countLabel')}</Text>
        </View>
      </View>

      <View style={styles.sparklineWrap}>
        <View
          style={[styles.thresholdGuide, { bottom: thresholdBottom }]}
          pointerEvents="none"
        />
        <View style={styles.barsRow}>
          {summary.recentPoints.map((pt) => {
            const maxBarHeight = pt.isAboveThreshold
              ? SPARKLINE_HEIGHT - 10
              : SPARKLINE_HEIGHT;
            const height = Math.min(
              maxBarHeight,
              Math.max(6, Math.round((pt.bpm / maxScale) * SPARKLINE_HEIGHT)),
            );
            return (
              <View key={pt.id} style={styles.barColumn}>
                {pt.isAboveThreshold ? (
                  <View style={styles.diamondMarker} />
                ) : null}
                <View
                  style={[
                    styles.bar,
                    { height },
                    pt.isAboveThreshold ? styles.barAbove : styles.barNormal,
                  ]}
                />
              </View>
            );
          })}
        </View>
      </View>

      {summary.aboveThresholdCount > 0 ? (
        <View style={styles.aboveBanner}>
          <Ionicons
            name="alert-circle-outline"
            size={16}
            color={tokens.app.caution}
          />
          <Text style={styles.aboveText}>
            {t('home.aboveCount', { count: summary.aboveThresholdCount })}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.lg,
    padding: tokens.spacing.lg,
    gap: tokens.spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
    fontWeight: '700',
  },
  thresholdBadge: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
  },
  emptyBox: {
    paddingVertical: tokens.spacing.md,
    gap: tokens.spacing.xs,
  },
  emptyTitle: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
    fontWeight: '600',
  },
  emptyBody: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.sm,
    lineHeight: 20,
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: tokens.app.surfaceElevated,
    borderRadius: tokens.radius.md,
    paddingVertical: tokens.spacing.sm,
    marginHorizontal: 3,
  },
  metricValue: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.xl,
    fontWeight: '700',
  },
  metricLabel: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
    marginTop: 2,
  },
  sparklineWrap: {
    height: SPARKLINE_HEIGHT,
    position: 'relative',
    justifyContent: 'flex-end',
    paddingTop: tokens.spacing.xs,
  },
  thresholdGuide: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: tokens.app.caution,
    opacity: 0.5,
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 6,
    height: SPARKLINE_HEIGHT,
  },
  barColumn: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    height: SPARKLINE_HEIGHT,
  },
  diamondMarker: {
    width: 6,
    height: 6,
    backgroundColor: tokens.app.caution,
    transform: [{ rotate: '45deg' }],
    marginBottom: 4,
  },
  bar: {
    width: '100%',
    maxWidth: 14,
    borderRadius: 4,
  },
  barNormal: {
    backgroundColor: tokens.app.accent,
  },
  barAbove: {
    backgroundColor: tokens.app.caution,
  },
  aboveBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.sm,
    backgroundColor: tokens.app.cautionBg,
    borderColor: tokens.app.cautionBorder,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    paddingHorizontal: tokens.spacing.md,
    paddingVertical: tokens.spacing.sm,
  },
  aboveText: {
    color: tokens.app.caution,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
});
