import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { rawDb, shareEmergencyCsv } from '@/db/client';
import { tokens } from '@/theme/tokens';

interface MigrationRecoveryScreenProps {
  errorMessage?: string;
}

export function MigrationRecoveryScreen({
  errorMessage,
}: MigrationRecoveryScreenProps) {
  const { t } = useTranslation();
  const [exporting, setExporting] = useState(false);

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const result = await shareEmergencyCsv(rawDb);
      if (!result.exported) {
        Alert.alert(t('common.ok'), t('recovery.emptyCsv'));
      }
    } catch {
      Alert.alert(t('common.error'), t('recovery.exportError'));
    } finally {
      setExporting(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.title}>{t('recovery.title')}</Text>
        <Text style={styles.subtitle}>{t('recovery.subtitle')}</Text>
        {errorMessage ? (
          <Text style={styles.errorDetail} numberOfLines={4}>
            {errorMessage}
          </Text>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            void handleExport();
          }}
          disabled={exporting}
          style={({ pressed }) => [
            styles.button,
            pressed && styles.buttonPressed,
          ]}
        >
          <Text style={styles.buttonText}>{t('recovery.exportButton')}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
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
    gap: tokens.spacing.md,
  },
  title: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.xl,
    fontWeight: '700',
  },
  subtitle: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.md,
    lineHeight: 22,
  },
  errorDetail: {
    color: tokens.app.textMuted,
    fontSize: tokens.typography.xs,
  },
  button: {
    marginTop: tokens.spacing.sm,
    minHeight: tokens.touchTarget.min,
    backgroundColor: tokens.app.accent,
    borderRadius: tokens.radius.md,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: tokens.spacing.lg,
  },
  buttonPressed: {
    opacity: 0.85,
  },
  buttonText: {
    color: tokens.app.accentText,
    fontSize: tokens.typography.md,
    fontWeight: '700',
  },
});
