import { useEffect, useMemo, useState } from 'react';
import {
  AppState,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useActivePets } from '@/db/hooks/useActivePets';
import { usePetMedications } from '@/db/hooks/usePetMedications';
import {
  countActiveReminderSlots,
  createMedication,
  listAllActiveMedicationsForLivingPets,
  logMedicationDose,
  undoMedicationDose,
  updateMedication,
} from '@/db/repositories/medsRepo';
import type { MedicationRow } from '@/db/schema';
import { useEntitlements } from '@/features/paywall/entitlements';
import { useAppPrefsStore } from '@/stores/useAppPrefsStore';
import { tokens } from '@/theme/tokens';
import { buildTodayMedSlots, type TodayMedSlot } from './medSlots';
import {
  ensureNotificationPermission,
  isAndroidExpoGo,
  reconcileNotifications,
} from './notifications';
import {
  MedicationFormSheet,
  type MedicationFormSubmitPayload,
} from './MedicationFormSheet';

export function CareScreen() {
  const { t } = useTranslation();
  const { pets } = useActivePets();
  const storedPetId = useAppPrefsStore((s) => s.activePetId);
  const displayName = useAppPrefsStore((s) => s.displayName);
  const entitlements = useEntitlements();

  const activePet = pets.find((p) => p.id === storedPetId) ?? pets[0] ?? null;
  const { medications, medLogs } = usePetMedications(activePet?.id ?? null);

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [formMode, setFormMode] = useState<'closed' | 'add' | 'edit'>('closed');
  const [editingMed, setEditingMed] = useState<MedicationRow | null>(null);
  const [confirmStopId, setConfirmStopId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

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

  const isReadOnly = activePet?.isMemorial ?? false;

  const activeMeds = useMemo(
    () => medications.filter((m) => m.isActive),
    [medications],
  );
  const stoppedMeds = useMemo(
    () => medications.filter((m) => !m.isActive),
    [medications],
  );
  const todaySlots = useMemo(
    () => buildTodayMedSlots(medications, medLogs, nowMs),
    [medications, medLogs, nowMs],
  );

  const syncOsNotifications = async (requestPermissionIfNeeded: boolean) => {
    if (requestPermissionIfNeeded) {
      const perm = await ensureNotificationPermission();
      if (perm === 'unsupported_expo_go') {
        setNotice(t('care.expoGoNotifNotice'));
        return;
      }
      if (perm === 'denied') {
        setNotice(t('care.notifDeniedNotice'));
        return;
      }
    }

    const res = await reconcileNotifications(
      listAllActiveMedicationsForLivingPets(),
      {
        channelName: t('notif.channelName'),
        formatTitle: (petName) => t('notif.medTitle', { petName }),
        formatBody: (medName, dosage) =>
          t('notif.medBody', { medName, dosage }),
      },
    );

    if (res.status === 'skipped_expo_go') {
      setNotice(t('care.expoGoNotifNotice'));
    }
  };

  const handleToggleSlot = (slot: TodayMedSlot) => {
    if (isReadOnly) return;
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

  const handleFormSubmit = async (
    payload: MedicationFormSubmitPayload,
  ): Promise<string | null> => {
    if (!activePet || isReadOnly) return null;

    const currentTotalSlots = countActiveReminderSlots();
    const prevMedSlots = editingMed?.isActive
      ? editingMed.scheduleTimes.length
      : 0;
    const projectedTotalSlots =
      currentTotalSlots - prevMedSlots + payload.scheduleTimes.length;

    if (
      payload.scheduleTimes.length > prevMedSlots &&
      !entitlements.canAddReminderSlot(projectedTotalSlots - 1)
    ) {
      return `${t('care.proSlotLimitTitle')} — ${t('care.proSlotLimitMessage')}`;
    }

    if (editingMed) {
      updateMedication(editingMed.id, {
        name: payload.name,
        dosage: payload.dosage,
        scheduleTimes: payload.scheduleTimes,
      });
    } else {
      createMedication({
        petId: activePet.id,
        name: payload.name,
        dosage: payload.dosage,
        scheduleTimes: payload.scheduleTimes,
      });
    }

    setFormMode('closed');
    setEditingMed(null);

    await syncOsNotifications(payload.scheduleTimes.length > 0);
    return null;
  };

  const handleConfirmStop = async (medId: string) => {
    if (isReadOnly) return;
    updateMedication(medId, { isActive: false });
    setConfirmStopId(null);
    await syncOsNotifications(false);
  };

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
        <View style={styles.headerRow}>
          <View>
            <Text style={styles.title}>{t('care.title')}</Text>
            <Text style={styles.petName}>{activePet.name}</Text>
          </View>
          {!isReadOnly && formMode === 'closed' ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setEditingMed(null);
                setFormMode('add');
                setNotice(null);
              }}
              style={styles.addBtn}
            >
              <Ionicons name="add" size={18} color={tokens.app.accentText} />
              <Text style={styles.addBtnText}>{t('care.addMedButton')}</Text>
            </Pressable>
          ) : null}
        </View>

        {isReadOnly ? (
          <View style={styles.memorialBanner}>
            <Text style={styles.memorialText}>
              {t('care.memorialReadOnly')}
            </Text>
          </View>
        ) : null}

        {!isReadOnly && isAndroidExpoGo() ? (
          <View style={styles.noticeBanner}>
            <Text style={styles.noticeText}>{t('care.expoGoNotifNotice')}</Text>
          </View>
        ) : null}

        {notice ? (
          <View style={styles.noticeBanner}>
            <Text style={styles.noticeText}>{notice}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setNotice(null)}
              style={styles.noticeClose}
            >
              <Ionicons
                name="close"
                size={16}
                color={tokens.app.textSecondary}
              />
            </Pressable>
          </View>
        ) : null}

        {formMode !== 'closed' && !isReadOnly ? (
          <MedicationFormSheet
            initial={editingMed}
            onCancel={() => {
              setFormMode('closed');
              setEditingMed(null);
            }}
            onSubmit={handleFormSubmit}
          />
        ) : null}

        {!isReadOnly ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>{t('care.todayTitle')}</Text>
            {todaySlots.length === 0 ? (
              <Text style={styles.emptyText}>{t('care.todayEmpty')}</Text>
            ) : (
              <View style={styles.listGap}>
                {todaySlots.map((slot) => {
                  const checked = slot.checkedLog !== null;
                  return (
                    <Pressable
                      key={slot.key}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked }}
                      onPress={() => handleToggleSlot(slot)}
                      style={[
                        styles.slotRow,
                        checked && styles.slotRowChecked,
                      ]}
                    >
                      <Ionicons
                        name={checked ? 'checkbox' : 'square-outline'}
                        size={24}
                        color={
                          checked
                            ? tokens.app.success
                            : tokens.app.textSecondary
                        }
                      />
                      <View style={styles.slotInfo}>
                        <Text style={styles.slotName}>
                          {slot.dosage
                            ? `${slot.medicationName} · ${slot.dosage}`
                            : slot.medicationName}
                        </Text>
                        <Text style={styles.slotMeta}>
                          {slot.time}
                          {checked
                            ? ` · ${
                                slot.checkedLog?.checkedByName
                                  ? t('care.checkedBy', {
                                      name: slot.checkedLog.checkedByName,
                                    })
                                  : t('care.checkedDone')
                              }`
                            : ''}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        ) : null}

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>{t('care.activeMedsTitle')}</Text>
          {activeMeds.length === 0 ? (
            <Text style={styles.emptyText}>{t('care.activeMedsEmpty')}</Text>
          ) : (
            <View style={styles.listGap}>
              {activeMeds.map((med) => (
                <View key={med.id} style={styles.medItem}>
                  <View style={styles.medTopRow}>
                    <View style={styles.medInfo}>
                      <Text style={styles.medName}>
                        {med.dosage ? `${med.name} · ${med.dosage}` : med.name}
                      </Text>
                      <Text style={styles.medTimes}>
                        {med.scheduleTimes.length > 0
                          ? med.scheduleTimes.join(', ')
                          : '—'}
                      </Text>
                    </View>
                    {!isReadOnly ? (
                      <View style={styles.medActions}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            setEditingMed(med);
                            setFormMode('edit');
                            setConfirmStopId(null);
                          }}
                          style={styles.smallBtn}
                        >
                          <Text style={styles.smallBtnText}>
                            {t('care.editAction')}
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() =>
                            setConfirmStopId(
                              confirmStopId === med.id ? null : med.id,
                            )
                          }
                          style={styles.smallBtn}
                        >
                          <Text style={styles.stopBtnText}>
                            {t('care.stopAction')}
                          </Text>
                        </Pressable>
                      </View>
                    ) : null}
                  </View>

                  {confirmStopId === med.id ? (
                    <View style={styles.confirmBox}>
                      <Text style={styles.confirmText}>
                        {t('care.stopConfirmMessage')}
                      </Text>
                      <View style={styles.confirmActions}>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => setConfirmStopId(null)}
                          style={styles.smallBtn}
                        >
                          <Text style={styles.smallBtnText}>
                            {t('common.cancel')}
                          </Text>
                        </Pressable>
                        <Pressable
                          accessibilityRole="button"
                          onPress={() => {
                            void handleConfirmStop(med.id);
                          }}
                          style={styles.confirmStopBtn}
                        >
                          <Text style={styles.confirmStopText}>
                            {t('care.stopConfirmButton')}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
          )}
        </View>

        {stoppedMeds.length > 0 ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>
              {t('care.stoppedMedsTitle')}
            </Text>
            <View style={styles.listGap}>
              {stoppedMeds.map((med) => (
                <View key={med.id} style={styles.stoppedRow}>
                  <Text style={styles.stoppedName}>
                    {med.dosage ? `${med.name} · ${med.dosage}` : med.name}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>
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
    paddingBottom: tokens.spacing.xxl,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.xl,
    fontWeight: '700',
  },
  petName: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.sm,
    marginTop: 2,
  },
  addBtn: {
    minHeight: tokens.touchTarget.min,
    paddingHorizontal: tokens.spacing.md,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.app.accent,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.xs,
  },
  addBtnText: {
    color: tokens.app.accentText,
    fontSize: tokens.typography.sm,
    fontWeight: '700',
  },
  memorialBanner: {
    backgroundColor: tokens.app.memorialBg,
    borderColor: tokens.app.memorialBorder,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.md,
  },
  memorialText: {
    color: tokens.app.memorialText,
    fontSize: tokens.typography.sm,
    lineHeight: 20,
  },
  noticeBanner: {
    backgroundColor: tokens.app.cautionBg,
    borderColor: tokens.app.cautionBorder,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.sm,
  },
  noticeText: {
    flex: 1,
    color: tokens.app.caution,
    fontSize: tokens.typography.sm,
    lineHeight: 20,
  },
  noticeClose: {
    padding: tokens.spacing.xs,
  },
  sectionCard: {
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.lg,
    padding: tokens.spacing.lg,
    gap: tokens.spacing.md,
  },
  sectionTitle: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
    fontWeight: '700',
  },
  emptyText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.sm,
    lineHeight: 20,
  },
  listGap: {
    gap: tokens.spacing.sm,
  },
  slotRow: {
    minHeight: tokens.touchTarget.min,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.md,
    padding: tokens.spacing.md,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.app.bg,
    borderColor: tokens.app.border,
    borderWidth: 1,
  },
  slotRowChecked: {
    backgroundColor: tokens.app.successBg,
    borderColor: tokens.app.success,
  },
  slotInfo: {
    flex: 1,
    gap: 2,
  },
  slotName: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
    fontWeight: '600',
  },
  slotMeta: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
  },
  medItem: {
    backgroundColor: tokens.app.bg,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.md,
    gap: tokens.spacing.sm,
  },
  medTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: tokens.spacing.sm,
  },
  medInfo: {
    flex: 1,
    gap: 2,
  },
  medName: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
    fontWeight: '600',
  },
  medTimes: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
  },
  medActions: {
    flexDirection: 'row',
    gap: tokens.spacing.xs,
  },
  smallBtn: {
    minHeight: 36,
    paddingHorizontal: tokens.spacing.sm,
    borderRadius: tokens.radius.sm,
    borderWidth: 1,
    borderColor: tokens.app.border,
    backgroundColor: tokens.app.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  smallBtnText: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.xs,
    fontWeight: '600',
  },
  stopBtnText: {
    color: tokens.app.caution,
    fontSize: tokens.typography.xs,
    fontWeight: '600',
  },
  confirmBox: {
    borderTopWidth: 1,
    borderTopColor: tokens.app.border,
    paddingTop: tokens.spacing.sm,
    gap: tokens.spacing.sm,
  },
  confirmText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
    lineHeight: 18,
  },
  confirmActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: tokens.spacing.sm,
  },
  confirmStopBtn: {
    minHeight: 36,
    paddingHorizontal: tokens.spacing.md,
    borderRadius: tokens.radius.sm,
    backgroundColor: tokens.app.cautionBg,
    borderColor: tokens.app.cautionBorder,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  confirmStopText: {
    color: tokens.app.caution,
    fontSize: tokens.typography.xs,
    fontWeight: '700',
  },
  stoppedRow: {
    paddingVertical: tokens.spacing.xs,
  },
  stoppedName: {
    color: tokens.app.textMuted,
    fontSize: tokens.typography.sm,
  },
});
