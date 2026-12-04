import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import type { SrrRecordRow } from '@/db/schema';
import { tokens } from '@/theme/tokens';

interface RecordRowItemProps {
  record: SrrRecordRow;
  thresholdBpm: number;
  locale: 'ko' | 'en';
  isReadOnly: boolean;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
}

function formatTimeOnly(isoUtc: string, locale: 'ko' | 'en'): string {
  const date = new Date(isoUtc);
  if (Number.isNaN(date.getTime())) return isoUtc;
  return new Intl.DateTimeFormat(locale === 'ko' ? 'ko-KR' : 'en-US', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

export function RecordRowItem({
  record,
  thresholdBpm,
  locale,
  isReadOnly,
  onEdit,
  onDelete,
}: RecordRowItemProps) {
  const { t } = useTranslation();
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const isAbove = record.bpm > thresholdBpm;
  const sourceLabel =
    record.source === 'manual'
      ? t('history.sourceManual')
      : record.source === 'csv'
        ? t('history.sourceCsv')
        : record.durationSec
          ? t('common.secondsShort', { sec: record.durationSec })
          : null;

  return (
    <View style={styles.card}>
      <View style={styles.topRow}>
        <View style={styles.bpmCluster}>
          {isAbove ? (
            <Ionicons
              name="diamond"
              size={14}
              color={tokens.app.caution}
              accessibilityLabel={t('home.thresholdLineLabel', {
                threshold: thresholdBpm,
              })}
            />
          ) : null}
          <Text style={[styles.bpmValue, isAbove && styles.bpmAbove]}>
            {record.bpm}
          </Text>
          <Text style={styles.bpmUnit}>{t('common.bpmUnit')}</Text>
          {sourceLabel ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{sourceLabel}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.metaCluster}>
          <Text style={styles.timeText}>
            {formatTimeOnly(record.measuredAt, locale)}
          </Text>
          {record.measuredByName ? (
            <Text style={styles.authorText} numberOfLines={1}>
              {record.measuredByName}
            </Text>
          ) : null}
        </View>
      </View>

      {record.contextTags.length > 0 ? (
        <View style={styles.tagsRow}>
          {record.contextTags.map((tag) => (
            <View key={tag} style={styles.tagChip}>
              <Text style={styles.tagText}>{t(`tags.${tag}`)}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {record.memo ? (
        <Text style={styles.memoText}>{record.memo}</Text>
      ) : null}

      {!isReadOnly ? (
        confirmingDelete ? (
          <View style={styles.confirmRow}>
            <Text style={styles.confirmText}>
              {t('history.deleteConfirmMessage')}
            </Text>
            <View style={styles.confirmButtons}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setConfirmingDelete(false)}
                style={styles.cancelButton}
              >
                <Text style={styles.cancelText}>{t('common.cancel')}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setConfirmingDelete(false);
                  onDelete(record.id);
                }}
                style={styles.confirmDeleteButton}
              >
                <Text style={styles.confirmDeleteText}>
                  {t('history.deleteConfirmButton')}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={styles.actionsRow}>
            <Pressable
              accessibilityRole="button"
              onPress={() => onEdit(record.id)}
              style={styles.actionButton}
            >
              <Ionicons
                name="create-outline"
                size={15}
                color={tokens.app.textSecondary}
              />
              <Text style={styles.actionText}>{t('history.editAction')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setConfirmingDelete(true)}
              style={styles.actionButton}
            >
              <Ionicons
                name="trash-outline"
                size={15}
                color={tokens.app.danger}
              />
              <Text style={styles.deleteText}>{t('history.deleteAction')}</Text>
            </Pressable>
          </View>
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.md,
    gap: tokens.spacing.sm,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bpmCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.xs,
  },
  bpmValue: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.xl,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  bpmAbove: {
    color: tokens.app.caution,
  },
  bpmUnit: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
    fontWeight: '600',
  },
  badge: {
    backgroundColor: tokens.app.surfaceElevated,
    borderRadius: tokens.radius.sm,
    paddingHorizontal: tokens.spacing.sm,
    paddingVertical: 2,
    marginLeft: tokens.spacing.xs,
  },
  badgeText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
  },
  metaCluster: {
    alignItems: 'flex-end',
    gap: 2,
  },
  timeText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
    fontVariant: ['tabular-nums'],
  },
  authorText: {
    color: tokens.app.textMuted,
    fontSize: tokens.typography.xs,
    maxWidth: 100,
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.spacing.xs,
  },
  tagChip: {
    backgroundColor: tokens.app.surfaceElevated,
    borderRadius: tokens.radius.pill,
    paddingHorizontal: tokens.spacing.sm,
    paddingVertical: 3,
  },
  tagText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
  },
  memoText: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.sm,
    lineHeight: 19,
  },
  actionsRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: tokens.spacing.md,
    borderTopWidth: 1,
    borderTopColor: tokens.app.border,
    paddingTop: tokens.spacing.xs,
  },
  actionButton: {
    minHeight: tokens.touchTarget.min,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.xs,
    paddingHorizontal: tokens.spacing.sm,
  },
  actionText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
    fontWeight: '600',
  },
  deleteText: {
    color: tokens.app.danger,
    fontSize: tokens.typography.xs,
    fontWeight: '600',
  },
  confirmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: tokens.app.border,
    paddingTop: tokens.spacing.sm,
    gap: tokens.spacing.sm,
  },
  confirmText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
    flex: 1,
  },
  confirmButtons: {
    flexDirection: 'row',
    gap: tokens.spacing.sm,
  },
  cancelButton: {
    minHeight: tokens.touchTarget.min,
    justifyContent: 'center',
    paddingHorizontal: tokens.spacing.md,
    borderRadius: tokens.radius.sm,
    backgroundColor: tokens.app.surfaceElevated,
  },
  cancelText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
    fontWeight: '600',
  },
  confirmDeleteButton: {
    minHeight: tokens.touchTarget.min,
    justifyContent: 'center',
    paddingHorizontal: tokens.spacing.md,
    borderRadius: tokens.radius.sm,
    backgroundColor: tokens.app.dangerBg,
  },
  confirmDeleteText: {
    color: tokens.app.danger,
    fontSize: tokens.typography.xs,
    fontWeight: '700',
  },
});
