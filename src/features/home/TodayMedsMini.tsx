import { useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { usePetMedications } from '@/db/hooks/usePetMedications';
import {
  logMedicationDose,
  undoMedicationDose,
} from '@/db/repositories/medsRepo';
import { buildTodayMedSlots, type TodayMedSlot } from '@/features/care/medSlots';
import { useAppPrefsStore } from '@/stores/useAppPrefsStore';
import { tokens } from '@/theme/tokens';

interface TodayMedsMiniProps {
  petId: string;
}

export function TodayMedsMini({ petId }: TodayMedsMiniProps) {
  const { t } = useTranslation();
  const displayName = useAppPrefsStore((s) => s.displayName);
  const { medications, medLogs } = usePetMedications(petId);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        setNowMs(Date.now());
      }
    });
    return () => {
      sub.remove();
    };
  }, []);

  const slots = useMemo(
    () => buildTodayMedSlots(medications, medLogs, nowMs),
    [medications, medLogs, nowMs],
  );

  const handleToggle = (slot: TodayMedSlot) => {
    if (slot.checkedLog) {
      undoMedicationDose(slot.checkedLog.id);
    } else {
      logMedicationDose({
        medicationId: slot.medicationId,
        petId: slot.petId,
        scheduledSlot: slot.scheduledSlot,
        checkedByName: displayName || null,
      });
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <Text style={styles.title}>{t('home.todayMedsTitle')}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/(tabs)/care')}
          style={styles.manageBtn}
        >
          <Text style={styles.linkText}>{t('care.manageLink')}</Text>
        </Pressable>
      </View>

      {slots.length === 0 ? (
        <>
          <Text style={styles.emptyText}>{t('home.todayMedsEmpty')}</Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push('/(tabs)/care')}
            style={styles.linkButton}
          >
            <Text style={styles.linkText}>{t('home.todayMedsLink')}</Text>
          </Pressable>
        </>
      ) : (
        <View style={styles.slotList}>
          {slots.map((slot) => {
            const checked = slot.checkedLog !== null;
            return (
              <Pressable
                key={slot.key}
                accessibilityRole="checkbox"
                accessibilityState={{ checked }}
                onPress={() => handleToggle(slot)}
                style={[styles.slotRow, checked && styles.slotRowChecked]}
              >
                <Ionicons
                  name={checked ? 'checkbox' : 'square-outline'}
                  size={22}
                  color={
                    checked ? tokens.app.success : tokens.app.textSecondary
                  }
                />
                <Text style={styles.slotTime}>{slot.time}</Text>
                <Text style={styles.slotName} numberOfLines={1}>
                  {slot.dosage
                    ? `${slot.medicationName} ${slot.dosage}`
                    : slot.medicationName}
                </Text>
              </Pressable>
            );
          })}
        </View>
      )}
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
    gap: tokens.spacing.sm,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
    fontWeight: '700',
  },
  manageBtn: {
    paddingVertical: tokens.spacing.xs,
    paddingHorizontal: tokens.spacing.xs,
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
  slotList: {
    gap: tokens.spacing.xs,
  },
  slotRow: {
    minHeight: tokens.touchTarget.min,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.sm,
    paddingHorizontal: tokens.spacing.md,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.app.bg,
    borderColor: tokens.app.border,
    borderWidth: 1,
  },
  slotRowChecked: {
    backgroundColor: tokens.app.successBg,
    borderColor: tokens.app.success,
  },
  slotTime: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  slotName: {
    flex: 1,
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
});
