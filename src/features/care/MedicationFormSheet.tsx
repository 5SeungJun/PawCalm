import { useState } from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import type { MedicationRow } from '@/db/schema';
import { tokens } from '@/theme/tokens';
import { isValidTimeHHMM } from './medSlots';

const PRESET_TIMES = ['08:00', '12:00', '20:00'] as const;

export interface MedicationFormSubmitPayload {
  name: string;
  dosage: string | null;
  scheduleTimes: string[];
}

interface MedicationFormSheetProps {
  initial?: MedicationRow | null;
  onCancel: () => void;
  onSubmit: (payload: MedicationFormSubmitPayload) => Promise<string | null>;
}

export function MedicationFormSheet({
  initial,
  onCancel,
  onSubmit,
}: MedicationFormSheetProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial?.name ?? '');
  const [dosage, setDosage] = useState(initial?.dosage ?? '');
  const [times, setTimes] = useState<string[]>(initial?.scheduleTimes ?? []);
  const [timeInput, setTimeInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const addTime = (raw: string) => {
    const trimmed = raw.trim();
    if (!isValidTimeHHMM(trimmed)) {
      setErrorMsg(t('care.timeInvalid'));
      return;
    }
    setErrorMsg(null);
    setTimes((prev) =>
      prev.includes(trimmed) ? prev : [...prev, trimmed].sort(),
    );
    setTimeInput('');
  };

  const removeTime = (time: string) => {
    setTimes((prev) => prev.filter((item) => item !== time));
  };

  const handleSave = async () => {
    if (saving) return;
    const trimmedName = name.trim();
    if (trimmedName.length === 0) {
      setErrorMsg(t('care.nameRequired'));
      return;
    }
    setErrorMsg(null);
    setSaving(true);
    try {
      const submitErr = await onSubmit({
        name: trimmedName,
        dosage: dosage.trim() || null,
        scheduleTimes: times,
      });
      if (submitErr) {
        setErrorMsg(submitErr);
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.heading}>
        {initial ? t('care.formEditTitle') : t('care.formAddTitle')}
      </Text>

      <View style={styles.field}>
        <Text style={styles.label}>{t('care.nameLabel')}</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t('care.namePlaceholder')}
          placeholderTextColor={tokens.app.textMuted}
          maxLength={40}
          style={styles.input}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('care.dosageLabel')}</Text>
        <TextInput
          value={dosage}
          onChangeText={setDosage}
          placeholder={t('care.dosagePlaceholder')}
          placeholderTextColor={tokens.app.textMuted}
          maxLength={30}
          style={styles.input}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('care.timesLabel')}</Text>
        <View style={styles.presetRow}>
          {PRESET_TIMES.map((preset) => {
            const active = times.includes(preset);
            return (
              <Pressable
                key={preset}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                onPress={() => (active ? removeTime(preset) : addTime(preset))}
                style={[styles.presetChip, active && styles.presetChipActive]}
              >
                <Text
                  style={[
                    styles.presetText,
                    active && styles.presetTextActive,
                  ]}
                >
                  {preset}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.timeInputRow}>
          <TextInput
            value={timeInput}
            onChangeText={setTimeInput}
            placeholder={t('care.timePlaceholder')}
            placeholderTextColor={tokens.app.textMuted}
            keyboardType="numbers-and-punctuation"
            maxLength={5}
            style={[styles.input, styles.timeInput]}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => addTime(timeInput)}
            style={styles.addTimeBtn}
          >
            <Text style={styles.addTimeText}>{t('care.addTimeButton')}</Text>
          </Pressable>
        </View>

        {times.length > 0 ? (
          <View style={styles.selectedTimesRow}>
            {times.map((tm) => (
              <Pressable
                key={tm}
                accessibilityRole="button"
                onPress={() => removeTime(tm)}
                style={styles.selectedChip}
              >
                <Text style={styles.selectedChipText}>{tm}</Text>
                <Ionicons
                  name="close-circle"
                  size={16}
                  color={tokens.app.textSecondary}
                />
              </Pressable>
            ))}
          </View>
        ) : (
          <Text style={styles.hint}>{t('care.noTimesHint')}</Text>
        )}
      </View>

      {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

      <View style={styles.actionsRow}>
        <Pressable
          accessibilityRole="button"
          onPress={onCancel}
          style={styles.cancelBtn}
        >
          <Text style={styles.cancelText}>{t('common.cancel')}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void handleSave();
          }}
          disabled={saving}
          style={styles.saveBtn}
        >
          <Text style={styles.saveText}>{t('common.save')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: tokens.app.surfaceElevated,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.lg,
    padding: tokens.spacing.lg,
    gap: tokens.spacing.md,
  },
  heading: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.lg,
    fontWeight: '700',
  },
  field: {
    gap: tokens.spacing.xs,
  },
  label: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  input: {
    minHeight: tokens.touchTarget.min,
    backgroundColor: tokens.app.bg,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    paddingHorizontal: tokens.spacing.md,
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
  },
  presetRow: {
    flexDirection: 'row',
    gap: tokens.spacing.sm,
    flexWrap: 'wrap',
  },
  presetChip: {
    minHeight: 40,
    paddingHorizontal: tokens.spacing.md,
    borderRadius: tokens.radius.pill,
    borderWidth: 1,
    borderColor: tokens.app.border,
    backgroundColor: tokens.app.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  presetChipActive: {
    backgroundColor: tokens.app.accentBg,
    borderColor: tokens.app.accent,
  },
  presetText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  presetTextActive: {
    color: tokens.app.accent,
  },
  timeInputRow: {
    flexDirection: 'row',
    gap: tokens.spacing.sm,
    alignItems: 'center',
  },
  timeInput: {
    flex: 1,
  },
  addTimeBtn: {
    minHeight: tokens.touchTarget.min,
    paddingHorizontal: tokens.spacing.md,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  addTimeText: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  selectedTimesRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.spacing.sm,
    marginTop: tokens.spacing.xs,
  },
  selectedChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: tokens.spacing.md,
    paddingVertical: 6,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.accent,
    borderWidth: 1,
  },
  selectedChipText: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  hint: {
    color: tokens.app.textMuted,
    fontSize: tokens.typography.xs,
  },
  errorText: {
    color: tokens.app.caution,
    fontSize: tokens.typography.sm,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: tokens.spacing.sm,
    marginTop: tokens.spacing.xs,
  },
  cancelBtn: {
    flex: 1,
    minHeight: tokens.touchTarget.min,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.app.border,
    backgroundColor: tokens.app.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cancelText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.md,
    fontWeight: '600',
  },
  saveBtn: {
    flex: 1,
    minHeight: tokens.touchTarget.min,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.app.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveText: {
    color: tokens.app.accentText,
    fontSize: tokens.typography.md,
    fontWeight: '700',
  },
});
