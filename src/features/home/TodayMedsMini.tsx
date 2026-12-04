import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { tokens } from '@/theme/tokens';

export function TodayMedsMini() {
  const { t } = useTranslation();

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{t('home.todayMedsTitle')}</Text>
      <Text style={styles.emptyText}>{t('home.todayMedsEmpty')}</Text>
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push('/(tabs)/care')}
        style={styles.linkButton}
      >
        <Text style={styles.linkText}>{t('home.todayMedsLink')}</Text>
      </Pressable>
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
    gap: tokens.spacing.xs,
  },
  title: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
    fontWeight: '700',
  },
  emptyText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.sm,
  },
  linkButton: {
    minHeight: tokens.touchTarget.min,
    justifyContent: 'center',
    alignSelf: 'flex-start',
  },
  linkText: {
    color: tokens.app.accent,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
});
