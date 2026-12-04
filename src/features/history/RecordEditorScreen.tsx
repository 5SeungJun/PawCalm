import { useMemo, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useActivePets } from '@/db/hooks/useActivePets';
import { getPetById } from '@/db/repositories/petsRepo';
import {
  createSrrRecord,
  getSrrRecordById,
  updateSrrRecord,
} from '@/db/repositories/srrRepo';
import {
  CONTEXT_TAGS,
  type ContextTag,
  type DurationSec,
} from '@/db/schema';
import {
  calcBpm,
  DURATION_OPTIONS,
  multiplierOf,
} from '@/features/measure/bpm';
import { formatShortTime } from '@/lib/time';
import { useAppPrefsStore } from '@/stores/useAppPrefsStore';
import { tokens } from '@/theme/tokens';

type EntryMode = 'direct' | 'taps';

interface RecordEditorScreenProps {
  recordId: string;
}

const MAX_MEMO_LENGTH = 100;

export function RecordEditorScreen({ recordId }: RecordEditorScreenProps) {
  const { t, i18n } = useTranslation();
  const locale: 'ko' | 'en' = i18n.language === 'ko' ? 'ko' : 'en';

  const { pets } = useActivePets();
  const storedPetId = useAppPrefsStore((s) => s.activePetId);
  const displayName = useAppPrefsStore((s) => s.displayName);
  const activePet = pets.find((p) => p.id === storedPetId) ?? pets[0] ?? null;

  const isNew = recordId === 'new';
  const existingRecord = useMemo(
    () => (isNew ? undefined : getSrrRecordById(recordId)),
    [isNew, recordId],
  );
  const existingPet = useMemo(
    () => (existingRecord ? getPetById(existingRecord.petId) : undefined),
    [existingRecord],
  );

  const [entryMode, setEntryMode] = useState<EntryMode>('direct');
  const [bpmText, setBpmText] = useState<string>(() =>
    existingRecord ? String(existingRecord.bpm) : '',
  );
  const [tapsText, setTapsText] = useState<string>(() =>
    existingRecord?.tapCount != null ? String(existingRecord.tapCount) : '',
  );
  const [durationSec, setDurationSec] = useState<DurationSec>(
    () =>
      existingRecord?.durationSec === 15 ||
      existingRecord?.durationSec === 30 ||
      existingRecord?.durationSec === 60
        ? existingRecord.durationSec
        : 30,
  );
  const [measuredDate, setMeasuredDate] = useState<Date>(() =>
    existingRecord ? new Date(existingRecord.measuredAt) : new Date(),
  );
  const [pickerMode, setPickerMode] = useState<'date' | 'time' | null>(null);
  const [selectedTags, setSelectedTags] = useState<ContextTag[]>(
    () => existingRecord?.contextTags ?? [],
  );
  const [memo, setMemo] = useState<string>(() => existingRecord?.memo ?? '');
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const targetPet = existingRecord
    ? existingPet ?? pets.find((p) => p.id === existingRecord.petId) ?? activePet
    : activePet;

  const isMemorial = targetPet?.isMemorial ?? false;

  const computedTapsBpm = useMemo(() => {
    const taps = Number(tapsText.trim());
    if (!tapsText.trim() || !Number.isInteger(taps) || taps < 1) {
      return null;
    }
    return calcBpm(taps, durationSec);
  }, [tapsText, durationSec]);

  const toggleTag = (tag: ContextTag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    );
  };

  const handlePickerChange = (
    event: DateTimePickerEvent,
    selected?: Date,
  ) => {
    if (Platform.OS === 'android') {
      setPickerMode(null);
    }
    if (event.type === 'dismissed' || !selected) {
      return;
    }
    setMeasuredDate((prev) => {
      const next = new Date(prev);
      if (pickerMode === 'date') {
        next.setFullYear(
          selected.getFullYear(),
          selected.getMonth(),
          selected.getDate(),
        );
      } else if (pickerMode === 'time') {
        next.setHours(selected.getHours(), selected.getMinutes(), 0, 0);
      }
      return next;
    });
  };

  const handleSave = () => {
    if (!targetPet || isMemorial) {
      return;
    }

    let finalBpm: number;
    let finalDuration: DurationSec | null = null;
    let finalTaps: number | null = null;

    if (entryMode === 'direct') {
      const parsed = Number(bpmText.trim());
      if (
        !bpmText.trim() ||
        !Number.isInteger(parsed) ||
        parsed < 1 ||
        parsed > 200
      ) {
        setErrorKey('recordEditor.bpmInvalid');
        return;
      }
      finalBpm = parsed;
    } else {
      const taps = Number(tapsText.trim());
      const bpm =
        tapsText.trim() && Number.isInteger(taps) && taps >= 1
          ? calcBpm(taps, durationSec)
          : 0;
      if (bpm < 1 || bpm > 200) {
        setErrorKey('recordEditor.bpmInvalid');
        return;
      }
      finalBpm = bpm;
      finalDuration = durationSec;
      finalTaps = taps;
    }

    setErrorKey(null);
    const measuredAtIso = measuredDate.toISOString();

    if (isNew) {
      createSrrRecord({
        petId: targetPet.id,
        bpm: finalBpm,
        durationSec: finalDuration,
        tapCount: finalTaps,
        source: 'manual',
        contextTags: selectedTags,
        memo: memo.trim() || null,
        measuredByName: displayName || null,
        measuredAt: measuredAtIso,
      });
    } else if (existingRecord) {
      if (entryMode === 'taps') {
        updateSrrRecord(existingRecord.id, {
          bpm: finalBpm,
          durationSec: finalDuration,
          tapCount: finalTaps,
          source: existingRecord.source === 'tap' ? 'tap' : 'manual',
          contextTags: selectedTags,
          memo: memo.trim() || null,
          measuredAt: measuredAtIso,
        });
      } else {
        const bpmChangedDirectly = finalBpm !== existingRecord.bpm;
        updateSrrRecord(existingRecord.id, {
          bpm: finalBpm,
          ...(bpmChangedDirectly
            ? { durationSec: null, tapCount: null, source: 'manual' as const }
            : {}),
          contextTags: selectedTags,
          memo: memo.trim() || null,
          measuredAt: measuredAtIso,
        });
      }
    }

    router.back();
  };

  if (!isNew && !existingRecord) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <Text style={styles.backText}>{t('common.close')}</Text>
          </Pressable>
        </View>
        <View style={styles.centerBox}>
          <Text style={styles.blockedText}>{t('recordEditor.notFound')}</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (isMemorial) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.back()}
            style={styles.backButton}
          >
            <Text style={styles.backText}>{t('common.close')}</Text>
          </Pressable>
        </View>
        <View style={styles.centerBox}>
          <Text style={styles.blockedText}>
            {t('recordEditor.memorialBlocked')}
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Text style={styles.backText}>{t('common.cancel')}</Text>
        </Pressable>
        <Text style={styles.headerTitle}>
          {isNew ? t('recordEditor.newTitle') : t('recordEditor.editTitle')}
        </Text>
        <View style={styles.topSpacer} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.field}>
            <Text style={styles.label}>{t('recordEditor.dateTimeLabel')}</Text>
            <Text style={styles.datePreview}>
              {formatShortTime(measuredDate.toISOString(), locale)}
            </Text>
            <View style={styles.row}>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  setPickerMode((m) => (m === 'date' ? null : 'date'))
                }
                style={styles.pickerButton}
              >
                <Text style={styles.pickerButtonText}>
                  {t('recordEditor.pickDate')}
                </Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  setPickerMode((m) => (m === 'time' ? null : 'time'))
                }
                style={styles.pickerButton}
              >
                <Text style={styles.pickerButtonText}>
                  {t('recordEditor.pickTime')}
                </Text>
              </Pressable>
            </View>
            {pickerMode ? (
              <DateTimePicker
                value={measuredDate}
                mode={pickerMode}
                display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                maximumDate={new Date()}
                onChange={handlePickerChange}
              />
            ) : null}
          </View>

          <View style={styles.row}>
            {(['direct', 'taps'] as const).map((mode) => {
              const selected = entryMode === mode;
              return (
                <Pressable
                  key={mode}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => {
                    setEntryMode(mode);
                    setErrorKey(null);
                  }}
                  style={[
                    styles.segmentBtn,
                    selected && styles.segmentBtnActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      selected && styles.segmentTextActive,
                    ]}
                  >
                    {mode === 'direct'
                      ? t('recordEditor.modeDirect')
                      : t('recordEditor.modeFromTaps')}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {entryMode === 'direct' ? (
            <View style={styles.field}>
              <Text style={styles.label}>{t('recordEditor.bpmLabel')}</Text>
              <TextInput
                value={bpmText}
                onChangeText={(text) => {
                  setBpmText(text.replace(/[^0-9]/g, ''));
                  if (errorKey) setErrorKey(null);
                }}
                keyboardType="number-pad"
                placeholder={t('recordEditor.bpmPlaceholder')}
                placeholderTextColor={tokens.app.textMuted}
                maxLength={3}
                style={styles.input}
                accessibilityLabel={t('recordEditor.bpmLabel')}
              />
            </View>
          ) : (
            <View style={styles.field}>
              <Text style={styles.label}>{t('recordEditor.durationLabel')}</Text>
              <View style={styles.row}>
                {DURATION_OPTIONS.map((opt) => {
                  const selected = durationSec === opt;
                  return (
                    <Pressable
                      key={opt}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => setDurationSec(opt)}
                      style={[
                        styles.segmentBtn,
                        selected && styles.segmentBtnActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.segmentText,
                          selected && styles.segmentTextActive,
                        ]}
                      >
                        {t('measure.durationOption', {
                          sec: opt,
                          mult: multiplierOf(opt),
                        })}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <Text style={styles.label}>{t('recordEditor.tapsLabel')}</Text>
              <TextInput
                value={tapsText}
                onChangeText={(text) => {
                  setTapsText(text.replace(/[^0-9]/g, ''));
                  if (errorKey) setErrorKey(null);
                }}
                keyboardType="number-pad"
                placeholder={t('recordEditor.tapsPlaceholder')}
                placeholderTextColor={tokens.app.textMuted}
                maxLength={3}
                style={styles.input}
                accessibilityLabel={t('recordEditor.tapsLabel')}
              />
              {computedTapsBpm !== null ? (
                <Text style={styles.calcHint}>
                  {t('recordEditor.calculatedBpm', { bpm: computedTapsBpm })}
                </Text>
              ) : null}
            </View>
          )}

          {errorKey ? (
            <Text style={styles.errorText}>{t(errorKey)}</Text>
          ) : null}

          <View style={styles.field}>
            <Text style={styles.label}>{t('result.tagsLabel')}</Text>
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

          <View style={styles.field}>
            <Text style={styles.label}>{t('result.memoLabel')}</Text>
            <TextInput
              value={memo}
              onChangeText={setMemo}
              placeholder={t('result.memoPlaceholder')}
              placeholderTextColor={tokens.app.textMuted}
              maxLength={MAX_MEMO_LENGTH}
              returnKeyType="done"
              style={styles.input}
              accessibilityLabel={t('result.memoLabel')}
            />
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={handleSave}
            style={styles.saveButton}
          >
            <Text style={styles.saveText}>{t('recordEditor.saveChanges')}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: tokens.app.bg,
  },
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: tokens.spacing.lg,
    paddingVertical: tokens.spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: tokens.app.border,
  },
  backButton: {
    minWidth: tokens.touchTarget.min,
    minHeight: tokens.touchTarget.min,
    justifyContent: 'center',
  },
  backText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  headerTitle: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
    fontWeight: '700',
  },
  topSpacer: {
    width: tokens.touchTarget.min,
  },
  centerBox: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: tokens.spacing.xl,
  },
  blockedText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.md,
    textAlign: 'center',
    lineHeight: 22,
  },
  scrollContent: {
    padding: tokens.spacing.lg,
    gap: tokens.spacing.lg,
    paddingBottom: tokens.spacing.xxl,
  },
  field: {
    gap: tokens.spacing.sm,
  },
  label: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  datePreview: {
    color: tokens.app.accent,
    fontSize: tokens.typography.md,
    fontWeight: '700',
  },
  row: {
    flexDirection: 'row',
    gap: tokens.spacing.sm,
  },
  pickerButton: {
    flex: 1,
    minHeight: tokens.touchTarget.min,
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pickerButtonText: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  segmentBtn: {
    flex: 1,
    minHeight: tokens.touchTarget.min,
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: tokens.spacing.sm,
  },
  segmentBtnActive: {
    backgroundColor: tokens.app.accentBg,
    borderColor: tokens.app.accent,
  },
  segmentText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: tokens.app.accent,
  },
  input: {
    minHeight: tokens.touchTarget.min,
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    paddingHorizontal: tokens.spacing.md,
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
  },
  calcHint: {
    color: tokens.app.accent,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  errorText: {
    color: tokens.app.danger,
    fontSize: tokens.typography.xs,
  },
  tagsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.spacing.sm,
  },
  tagChip: {
    minHeight: tokens.touchTarget.min,
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.pill,
    paddingHorizontal: tokens.spacing.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  tagChipActive: {
    backgroundColor: tokens.app.accentBg,
    borderColor: tokens.app.accent,
  },
  tagText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.sm,
  },
  tagTextActive: {
    color: tokens.app.accent,
    fontWeight: '600',
  },
  saveButton: {
    minHeight: tokens.touchTarget.ctaHeight,
    backgroundColor: tokens.app.accent,
    borderRadius: tokens.radius.lg,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: tokens.spacing.sm,
  },
  saveText: {
    color: tokens.app.accentText,
    fontSize: tokens.typography.lg,
    fontWeight: '700',
  },
});
