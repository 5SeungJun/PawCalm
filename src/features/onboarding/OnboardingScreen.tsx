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
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { createPet } from '@/db/repositories/petsRepo';
import type { Species } from '@/db/schema';
import { ACVIM_REFERENCE_URL } from '@/i18n';
import { useAppPrefsStore } from '@/stores/useAppPrefsStore';
import { tokens } from '@/theme/tokens';

const MIN_THRESHOLD_BPM = 10;
const MAX_THRESHOLD_BPM = 80;
const DEFAULT_THRESHOLD_BPM = 30;
const MAX_NAME_LEN = 20;

export function OnboardingScreen() {
  const { t } = useTranslation();
  const setActivePetId = useAppPrefsStore((s) => s.setActivePetId);
  const setOnboardingCompleted = useAppPrefsStore(
    (s) => s.setOnboardingCompleted,
  );

  const [name, setName] = useState('');
  const [species, setSpecies] = useState<Species>('dog');
  const [thresholdBpm, setThresholdBpm] = useState(DEFAULT_THRESHOLD_BPM);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const handleSubmit = () => {
    const trimmed = name.trim();
    if (trimmed.length === 0) {
      setErrorKey('onboarding.nameRequired');
      return;
    }
    if (trimmed.length > MAX_NAME_LEN) {
      setErrorKey('onboarding.nameTooLong');
      return;
    }
    setErrorKey(null);

    const pet = createPet({
      name: trimmed,
      species,
      alertThresholdBpm: thresholdBpm,
    });
    setActivePetId(pet.id);
    setOnboardingCompleted(true);
    router.replace('/(tabs)');
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <Text style={styles.title}>{t('onboarding.title')}</Text>
            <Text style={styles.subtitle}>{t('onboarding.subtitle')}</Text>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>{t('onboarding.nameLabel')}</Text>
            <TextInput
              value={name}
              onChangeText={(text) => {
                setName(text);
                if (errorKey) setErrorKey(null);
              }}
              placeholder={t('onboarding.namePlaceholder')}
              placeholderTextColor={tokens.app.textMuted}
              maxLength={MAX_NAME_LEN}
              returnKeyType="done"
              onSubmitEditing={() => {
                if (name.trim().length > 0) {
                  handleSubmit();
                }
              }}
              style={styles.input}
              accessibilityLabel={t('onboarding.nameLabel')}
            />
            {errorKey ? (
              <Text style={styles.errorText}>{t(errorKey)}</Text>
            ) : null}
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>{t('onboarding.speciesLabel')}</Text>
            <View style={styles.segmentRow}>
              {(['dog', 'cat'] as const).map((option) => {
                const selected = species === option;
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setSpecies(option)}
                    style={[
                      styles.segmentButton,
                      selected && styles.segmentButtonActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.segmentText,
                        selected && styles.segmentTextActive,
                      ]}
                    >
                      {t(`common.${option}`)}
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
                onPress={() =>
                  setThresholdBpm((v) => Math.max(MIN_THRESHOLD_BPM, v - 1))
                }
                style={styles.stepperButton}
              >
                <Text style={styles.stepperSymbol}>−</Text>
              </Pressable>
              <View style={styles.stepperValueWrap}>
                <Text style={styles.stepperValue}>{thresholdBpm}</Text>
                <Text style={styles.stepperUnit}>{t('common.bpmUnit')}</Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('onboarding.increaseThreshold')}
                onPress={() =>
                  setThresholdBpm((v) => Math.min(MAX_THRESHOLD_BPM, v + 1))
                }
                style={styles.stepperButton}
              >
                <Text style={styles.stepperSymbol}>+</Text>
              </Pressable>
            </View>
            <Text style={styles.hint}>{t('onboarding.thresholdHint')}</Text>
            <Pressable
              accessibilityRole="link"
              onPress={() => {
                void Linking.openURL(ACVIM_REFERENCE_URL);
              }}
              style={styles.referenceLink}
            >
              <Text style={styles.referenceText}>
                {t('legal.referenceSource')}
              </Text>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            onPress={handleSubmit}
            style={({ pressed }) => [
              styles.submitButton,
              pressed && styles.submitPressed,
            ]}
          >
            <Text style={styles.submitText}>{t('onboarding.submit')}</Text>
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
  scrollContent: {
    flexGrow: 1,
    padding: tokens.spacing.xl,
    gap: tokens.spacing.xl,
    justifyContent: 'center',
  },
  header: {
    gap: tokens.spacing.sm,
  },
  title: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.xxl,
    fontWeight: '700',
  },
  subtitle: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.md,
    lineHeight: 22,
  },
  field: {
    gap: tokens.spacing.sm,
  },
  label: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  input: {
    minHeight: tokens.touchTarget.min,
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    paddingHorizontal: tokens.spacing.lg,
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
  },
  errorText: {
    color: tokens.app.danger,
    fontSize: tokens.typography.xs,
  },
  segmentRow: {
    flexDirection: 'row',
    gap: tokens.spacing.md,
  },
  segmentButton: {
    flex: 1,
    minHeight: tokens.touchTarget.min,
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    justifyContent: 'center',
    alignItems: 'center',
  },
  segmentButtonActive: {
    backgroundColor: tokens.app.accentBg,
    borderColor: tokens.app.accent,
  },
  segmentText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.md,
    fontWeight: '600',
  },
  segmentTextActive: {
    color: tokens.app.accent,
  },
  stepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.xs,
  },
  stepperButton: {
    width: tokens.touchTarget.min,
    height: tokens.touchTarget.min,
    borderRadius: tokens.radius.sm,
    backgroundColor: tokens.app.surfaceElevated,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepperSymbol: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.xl,
    fontWeight: '600',
  },
  stepperValueWrap: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: tokens.spacing.xs,
  },
  stepperValue: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.xl,
    fontWeight: '700',
  },
  stepperUnit: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.sm,
  },
  hint: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
  },
  referenceLink: {
    paddingVertical: tokens.spacing.xs,
  },
  referenceText: {
    color: tokens.app.textMuted,
    fontSize: tokens.typography.xs,
    textDecorationLine: 'underline',
    lineHeight: 17,
  },
  submitButton: {
    marginTop: tokens.spacing.sm,
    minHeight: tokens.touchTarget.ctaHeight,
    backgroundColor: tokens.app.accent,
    borderRadius: tokens.radius.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  submitPressed: {
    opacity: 0.85,
  },
  submitText: {
    color: tokens.app.accentText,
    fontSize: tokens.typography.lg,
    fontWeight: '700',
  },
});
