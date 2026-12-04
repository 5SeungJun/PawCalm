import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { tokens } from '@/theme/tokens';

interface TabPlaceholderProps {
  titleKey: string;
  descKey: string;
}

export function TabPlaceholder({ titleKey, descKey }: TabPlaceholderProps) {
  const { t } = useTranslation();

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.card}>
        <Text style={styles.title}>{t(titleKey)}</Text>
        <Text style={styles.desc}>{t(descKey)}</Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: tokens.app.bg,
    justifyContent: 'center',
    padding: tokens.spacing.xl,
  },
  card: {
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.lg,
    padding: tokens.spacing.xl,
    gap: tokens.spacing.sm,
  },
  title: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.xl,
    fontWeight: '700',
  },
  desc: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.md,
    lineHeight: 22,
  },
});
