import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { CONTEXT_TAGS, type ContextTag } from '@/db/schema';
import { ACVIM_REFERENCE_URL } from '@/i18n';
import { tokens } from '@/theme/tokens';
import { multiplierOf, type DurationSec } from './bpm';

export interface MeasureResultSavePayload {
  contextTags: ContextTag[];
  memo: string;
}

interface MeasureResultSheetProps {
  bpm: number;
  taps: number;
  duration: DurationSec;
  thresholdBpm: number;
  onSave: (payload: MeasureResultSavePayload) => void;
  onRetry: () => void;
  onRetry30s: () => void;
}

const MAX_MEMO_LENGTH = 100;

export function MeasureResultSheet({
  bpm,
  taps,
  duration,
  thresholdBpm,
  onSave,
  onRetry,
  onRetry30s,
}: MeasureResultSheetProps) {
  const { t } = useTranslation();
  const [selectedTags, setSelectedTags] = useState<ContextTag[]>([]);
  const [memo, setMemo] = useState('');

  const isAboveThreshold = bpm > thresholdBpm;
  const showRetry30s = duration === 15 && isAboveThreshold;
  const multiplier = multiplierOf(duration);

  const toggleTag = (tag: ContextTag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  };

  const handleSave = () => {
    onSave({
      contextTags: selectedTags,
      memo: memo.trim(),
    });
  };

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.sheet}>
          <Text style={styles.sheetTitle}>{t('result.title')}</Text>

          <View style={styles.heroRow}>
            <Text style={styles.bpmValue}>{bpm}</Text>
            <Text style={styles.bpmUnit}>{t('common.bpmUnit')}</Text>
          </View>
          <Text style={styles.formula}>
            {t('result.formula', { taps, multiplier, sec: duration })}
          </Text>

          <View
            style={[
              styles.statusBanner,
              isAboveThreshold ? styles.aboveBanner : styles.withinBanner,
            ]}
          >
            <Ionicons
              name={
                isAboveThreshold
                  ? 'alert-circle-outline'
                  : 'checkmark-circle-outline'
              }
              size={18}
              color={
                isAboveThreshold
                  ? tokens.measure.aboveText
                  : tokens.measure.withinText
              }
              style={styles.statusIcon}
            />
            <Text
              style={[
                styles.statusText,
                isAboveThreshold ? styles.aboveText : styles.withinText,
              ]}
            >
              {isAboveThreshold
                ? t('result.aboveThreshold', { threshold: thresholdBpm })
                : t('result.withinThreshold', { threshold: thresholdBpm })}
            </Text>
          </View>

          {showRetry30s ? (
            <Pressable
              accessibilityRole="button"
              onPress={onRetry30s}
              style={styles.retry30Button}
            >
              <Text style={styles.retry30Text}>{t('result.retry30s')}</Text>
            </Pressable>
          ) : null}

          <Pressable
            accessibilityRole="link"
            onPress={() => {
              void Linking.openURL(ACVIM_REFERENCE_URL);
            }}
            style={styles.referenceButton}
          >
            <Text style={styles.referenceText}>{t('legal.referenceSource')}</Text>
          </Pressable>

          <View style={styles.section}>
            <Text style={styles.sectionLabel}>{t('result.tagsLabel')}</Text>
            <View style={styles.tagsWrap}>
              {CONTEXT_TAGS.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <Pressable
                    key={tag}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => toggleTag(tag)}
                    style={[styles.tagChip, active && styles.tagChipActive]}
                  >
                    <Text
                      style={[styles.tagText, active && styles.tagTextActive]}
                    >
                      {t(`tags.${tag}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionLabel}>{t('result.memoLabel')}</Text>
            <TextInput
              value={memo}
              onChangeText={setMemo}
              placeholder={t('result.memoPlaceholder')}
              placeholderTextColor={tokens.measure.inputPlaceholder}
              maxLength={MAX_MEMO_LENGTH}
              returnKeyType="done"
              style={styles.memoInput}
              accessibilityLabel={t('result.memoLabel')}
            />
          </View>

          <View style={styles.actions}>
            <Pressable
              accessibilityRole="button"
              onPress={handleSave}
              style={styles.saveButton}
            >
              <Text style={styles.saveText}>{t('result.saveButton')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={onRetry}
              style={styles.retryButton}
            >
              <Text style={styles.retryText}>{t('result.remeasureButton')}</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    padding: tokens.spacing.lg,
  },
  sheet: {
    backgroundColor: tokens.measure.sheetBg,
    borderColor: tokens.measure.sheetBorder,
    borderWidth: 1,
    borderRadius: tokens.radius.xl,
    padding: tokens.spacing.xl,
    gap: tokens.spacing.md,
  },
  sheetTitle: {
    color: tokens.measure.secondary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: tokens.spacing.sm,
  },
  bpmValue: {
    color: tokens.measure.counter,
    fontSize: tokens.typography.heroBpm,
    fontWeight: '700',
  },
  bpmUnit: {
    color: tokens.measure.secondary,
    fontSize: tokens.typography.lg,
    fontWeight: '600',
  },
  formula: {
    color: tokens.measure.secondary,
    fontSize: tokens.typography.sm,
  },
  statusBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: tokens.spacing.sm,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.md,
  },
  statusIcon: {
    marginTop: 1,
  },
  withinBanner: {
    backgroundColor: tokens.measure.withinBg,
    borderColor: tokens.measure.withinBorder,
  },
  aboveBanner: {
    backgroundColor: tokens.measure.aboveBg,
    borderColor: tokens.measure.aboveBorder,
  },
  statusText: {
    flex: 1,
    fontSize: tokens.typography.sm,
    lineHeight: 20,
  },
  withinText: {
    color: tokens.measure.withinText,
  },
  aboveText: {
    color: tokens.measure.aboveText,
  },
  retry30Button: {
    minHeight: tokens.touchTarget.min,
    backgroundColor: tokens.measure.secondaryCtaBg,
    borderColor: tokens.measure.aboveBorder,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: tokens.spacing.md,
  },
  retry30Text: {
    color: tokens.measure.aboveText,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  referenceButton: {
    paddingVertical: tokens.spacing.xs,
  },
  referenceText: {
    color: tokens.measure.hint,
    fontSize: tokens.typography.xs,
    textDecorationLine: 'underline',
    lineHeight: 16,
  },
  section: {
    gap: tokens.spacing.sm,
  },
  sectionLabel: {
    color: tokens.measure.secondary,
    fontSize: tokens.typography.xs,
    fontWeight: '600',
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.spacing.sm,
  },
  tagChip: {
    minHeight: tokens.touchTarget.min,
    backgroundColor: tokens.measure.tagBg,
    borderColor: tokens.measure.tagBorder,
    borderWidth: 1,
    borderRadius: tokens.radius.pill,
    paddingHorizontal: tokens.spacing.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tagChipActive: {
    backgroundColor: tokens.measure.tagActiveBg,
    borderColor: tokens.measure.tagActiveBorder,
  },
  tagText: {
    color: tokens.measure.tagText,
    fontSize: tokens.typography.sm,
  },
  tagTextActive: {
    color: tokens.measure.tagActiveText,
    fontWeight: '600',
  },
  memoInput: {
    minHeight: tokens.touchTarget.min,
    backgroundColor: tokens.measure.inputBg,
    borderColor: tokens.measure.inputBorder,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    paddingHorizontal: tokens.spacing.md,
    color: tokens.measure.inputText,
    fontSize: tokens.typography.sm,
  },
  actions: {
    gap: tokens.spacing.sm,
    marginTop: tokens.spacing.xs,
  },
  saveButton: {
    minHeight: tokens.touchTarget.ctaHeight,
    backgroundColor: tokens.measure.ctaBg,
    borderRadius: tokens.radius.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveText: {
    color: tokens.measure.ctaText,
    fontSize: tokens.typography.lg,
    fontWeight: '700',
  },
  retryButton: {
    minHeight: tokens.touchTarget.min,
    backgroundColor: tokens.measure.secondaryCtaBg,
    borderColor: tokens.measure.secondaryCtaBorder,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  retryText: {
    color: tokens.measure.secondaryCtaText,
    fontSize: tokens.typography.md,
    fontWeight: '600',
  },
});
