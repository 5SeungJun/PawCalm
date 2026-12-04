import { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useActivePets } from '@/db/hooks/useActivePets';
import { usePet7DaySummary } from '@/db/hooks/usePet7DaySummary';
import { useAppPrefsStore } from '@/stores/useAppPrefsStore';
import { tokens } from '@/theme/tokens';
import { PetSwitcher } from './PetSwitcher';
import { SummaryCard } from './SummaryCard';
import { TodayMedsMini } from './TodayMedsMini';

export function HomeScreen() {
  const { t } = useTranslation();
  const { pets, isLoaded, error } = useActivePets();
  const storedPetId = useAppPrefsStore((s) => s.activePetId);
  const setActivePetId = useAppPrefsStore((s) => s.setActivePetId);
  const setOnboardingCompleted = useAppPrefsStore(
    (s) => s.setOnboardingCompleted,
  );

  const activePet = pets.find((p) => p.id === storedPetId) ?? pets[0] ?? null;

  useEffect(() => {
    if (activePet && activePet.id !== storedPetId) {
      setActivePetId(activePet.id);
    }
  }, [activePet, storedPetId, setActivePetId]);

  useEffect(() => {
    if (isLoaded && !error && pets.length === 0) {
      setActivePetId(null);
      setOnboardingCompleted(false);
      router.replace('/onboarding');
    }
  }, [error, isLoaded, pets.length, setActivePetId, setOnboardingCompleted]);

  const summary = usePet7DaySummary(
    activePet?.id ?? null,
    activePet?.alertThresholdBpm ?? 30,
  );

  if (!activePet) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top']}>
        <View style={styles.emptyWrap} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <PetSwitcher
          pets={pets}
          activePetId={activePet.id}
          onSelectPet={setActivePetId}
        />

        {activePet.isMemorial ? (
          <View style={styles.memorialBanner}>
            <Text style={styles.memorialBannerText}>
              {t('home.memorialNotice')}
            </Text>
          </View>
        ) : null}

        <SummaryCard
          summary={summary}
          thresholdBpm={activePet.alertThresholdBpm}
        />

        {!activePet.isMemorial ? <TodayMedsMini petId={activePet.id} /> : null}
      </ScrollView>

      <View style={styles.ctaDock}>
        {activePet.isMemorial ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/(tabs)/history')}
            style={({ pressed }) => [
              styles.memorialCta,
              pressed && styles.ctaPressed,
            ]}
          >
            <Text style={styles.memorialCtaText}>
              {t('home.viewHistoryCta')}
            </Text>
          </Pressable>
        ) : (
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/measure' as Href)}
            style={({ pressed }) => [
              styles.ctaButton,
              pressed && styles.ctaPressed,
            ]}
          >
            <Ionicons
              name="pulse-outline"
              size={22}
              color={tokens.app.accentText}
            />
            <Text style={styles.ctaText}>{t('home.startMeasureCta')}</Text>
          </Pressable>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: tokens.app.bg,
  },
  emptyWrap: {
    flex: 1,
    backgroundColor: tokens.app.bg,
  },
  scrollContent: {
    padding: tokens.spacing.lg,
    gap: tokens.spacing.lg,
    paddingBottom: tokens.spacing.xl,
  },
  memorialBanner: {
    backgroundColor: tokens.app.memorialBg,
    borderColor: tokens.app.memorialBorder,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.md,
  },
  memorialBannerText: {
    color: tokens.app.memorialText,
    fontSize: tokens.typography.sm,
    lineHeight: 20,
  },
  ctaDock: {
    paddingHorizontal: tokens.spacing.lg,
    paddingTop: tokens.spacing.sm,
    paddingBottom: tokens.spacing.md,
    backgroundColor: tokens.app.bg,
    borderTopWidth: 1,
    borderTopColor: tokens.app.tabBarBorder,
  },
  ctaButton: {
    minHeight: tokens.touchTarget.ctaHeight,
    backgroundColor: tokens.app.accent,
    borderRadius: tokens.radius.lg,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: tokens.spacing.sm,
  },
  ctaPressed: {
    opacity: 0.85,
  },
  ctaText: {
    color: tokens.app.accentText,
    fontSize: tokens.typography.lg,
    fontWeight: '700',
  },
  memorialCta: {
    minHeight: tokens.touchTarget.ctaHeight,
    backgroundColor: tokens.app.memorialBg,
    borderColor: tokens.app.memorialBorder,
    borderWidth: 1,
    borderRadius: tokens.radius.lg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  memorialCtaText: {
    color: tokens.app.memorialText,
    fontSize: tokens.typography.md,
    fontWeight: '600',
  },
});
