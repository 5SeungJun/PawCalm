import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import type { PetRow, Species } from '@/db/schema';
import { tokens } from '@/theme/tokens';

const MIN_THRESHOLD = 10;
const MAX_THRESHOLD = 80;

export interface PetFormPayload {
  name: string;
  species: Species;
  alertThresholdBpm: number;
}

interface PetFormCardProps {
  initial?: PetRow | null;
  onCancel: () => void;
  onSubmit: (payload: PetFormPayload) => void;
}

export function PetFormCard({ initial, onCancel, onSubmit }: PetFormCardProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(initial?.name ?? '');
  const [species, setSpecies] = useState<Species>(initial?.species ?? 'dog');
  const [threshold, setThreshold] = useState<number>(
    initial?.alertThresholdBpm ?? 30,
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSave = () => {
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      setErrorMsg(t('onboarding.nameRequired'));
      return;
    }
    if (trimmed.length > 20) {
      setErrorMsg(t('onboarding.nameTooLong'));
      return;
    }
    setErrorMsg(null);
    onSubmit({
      name: trimmed,
      species,
      alertThresholdBpm: threshold,
    });
  };

  return (
    <View style={styles.card}>
      <Text style={styles.heading}>
        {initial ? t('settings.petFormEditTitle') : t('settings.petFormAddTitle')}
      </Text>

      <View style={styles.field}>
        <Text style={styles.label}>{t('onboarding.nameLabel')}</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder={t('onboarding.namePlaceholder')}
          placeholderTextColor={tokens.app.textMuted}
          maxLength={20}
          style={styles.input}
        />
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('onboarding.speciesLabel')}</Text>
        <View style={styles.row}>
          {(['dog', 'cat'] as const).map((sp) => {
            const selected = species === sp;
            return (
              <Pressable
                key={sp}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => setSpecies(sp)}
                style={[styles.choiceBtn, selected && styles.choiceBtnActive]}
              >
                <Text
                  style={[
                    styles.choiceText,
                    selected && styles.choiceTextActive,
                  ]}
                >
                  {t(sp === 'dog' ? 'common.dog' : 'common.cat')}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={styles.field}>
        <Text style={styles.label}>{t('onboarding.thresholdLabel')}</Text>
        <View style={styles.stepperRow}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('onboarding.decreaseThreshold')}
            onPress={() => setThreshold((v) => Math.max(MIN_THRESHOLD, v - 1))}
            style={styles.stepBtn}
          >
            <Text style={styles.stepText}>−</Text>
          </Pressable>
          <Text style={styles.thresholdValue}>
            {`${threshold} ${t('common.bpmUnit')}`}
          </Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('onboarding.increaseThreshold')}
            onPress={() => setThreshold((v) => Math.min(MAX_THRESHOLD, v + 1))}
            style={styles.stepBtn}
          >
            <Text style={styles.stepText}>+</Text>
          </Pressable>
        </View>
        <Text style={styles.hint}>{t('onboarding.thresholdHint')}</Text>
      </View>

      {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}

      <View style={styles.row}>
        <Pressable
          accessibilityRole="button"
          onPress={onCancel}
          style={styles.cancelBtn}
        >
          <Text style={styles.cancelText}>{t('common.cancel')}</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={handleSave}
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
  row: {
    flexDirection: 'row',
    gap: tokens.spacing.sm,
  },
  choiceBtn: {
    flex: 1,
    minHeight: tokens.touchTarget.min,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.app.border,
    backgroundColor: tokens.app.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  choiceBtnActive: {
    backgroundColor: tokens.app.accentBg,
    borderColor: tokens.app.accent,
  },
  choiceText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.md,
    fontWeight: '600',
  },
  choiceTextActive: {
    color: tokens.app.accent,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: tokens.spacing.md,
  },
  stepBtn: {
    width: tokens.touchTarget.min,
    height: tokens.touchTarget.min,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.app.border,
    backgroundColor: tokens.app.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepText: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.xl,
    fontWeight: '600',
  },
  thresholdValue: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.lg,
    fontWeight: '700',
  },
  hint: {
    color: tokens.app.textMuted,
    fontSize: tokens.typography.xs,
  },
  errorText: {
    color: tokens.app.caution,
    fontSize: tokens.typography.sm,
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
