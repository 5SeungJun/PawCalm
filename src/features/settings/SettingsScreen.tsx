import { useMemo, useState } from 'react';
import {
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useActivePets } from '@/db/hooks/useActivePets';
import { createPet, updatePet } from '@/db/repositories/petsRepo';
import { listSrrRecordsByPet } from '@/db/repositories/srrRepo';
import type { ContextTag, DurationSec, PetRow } from '@/db/schema';
import type { CsvHeaderLabels } from '@/features/history/csv/csvCodec';
import {
  exportPetRecordsToCsv,
  pickAndImportCsvForPet,
} from '@/features/history/csv/csvFiles';
import { useEntitlements } from '@/features/paywall/entitlements';
import { activateMemorialMode } from '@/features/pets/memorial';
import { ACVIM_REFERENCE_URL, initI18n } from '@/i18n';
import {
  useAppPrefsStore,
  type LocaleOverride,
} from '@/stores/useAppPrefsStore';
import { tokens } from '@/theme/tokens';
import { PetFormCard, type PetFormPayload } from './PetFormCard';

const DURATIONS: readonly DurationSec[] = [15, 30, 60];
const LOCALES: readonly { value: LocaleOverride; labelKey: string }[] = [
  { value: '', labelKey: 'settings.languageSystem' },
  { value: 'ko', labelKey: 'settings.languageKo' },
  { value: 'en', labelKey: 'settings.languageEn' },
];

export function SettingsScreen() {
  const { t } = useTranslation();
  const { pets } = useActivePets();
  const entitlements = useEntitlements();

  const storedPetId = useAppPrefsStore((s) => s.activePetId);
  const setActivePetId = useAppPrefsStore((s) => s.setActivePetId);
  const displayName = useAppPrefsStore((s) => s.displayName);
  const setDisplayName = useAppPrefsStore((s) => s.setDisplayName);
  const defaultDuration = useAppPrefsStore((s) => s.defaultDuration);
  const setDefaultDuration = useAppPrefsStore((s) => s.setDefaultDuration);
  const localeOverride = useAppPrefsStore((s) => s.localeOverride);
  const setLocaleOverride = useAppPrefsStore((s) => s.setLocaleOverride);

  const activePet = pets.find((p) => p.id === storedPetId) ?? pets[0] ?? null;
  const livingPets = useMemo(() => pets.filter((p) => !p.isMemorial), [pets]);
  const memorialPets = useMemo(() => pets.filter((p) => p.isMemorial), [pets]);

  const [nameDraft, setNameDraft] = useState(displayName);
  const [petFormMode, setPetFormMode] = useState<'closed' | 'add' | 'edit'>(
    'closed',
  );
  const [editingPet, setEditingPet] = useState<PetRow | null>(null);
  const [memorialTarget, setMemorialTarget] = useState<PetRow | null>(null);
  const [memorialStep, setMemorialStep] = useState<1 | 2>(1);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleAddPetPress = () => {
    setStatusMessage(null);
    if (!entitlements.canAddPet(livingPets.length)) {
      setStatusMessage(
        `${t('home.proMultiPetTitle')} — ${t('home.proMultiPetMessage')}`,
      );
      return;
    }
    setEditingPet(null);
    setPetFormMode('add');
  };

  const handlePetFormSubmit = (payload: PetFormPayload) => {
    if (petFormMode === 'edit' && editingPet) {
      updatePet(editingPet.id, {
        name: payload.name,
        species: payload.species,
        alertThresholdBpm: payload.alertThresholdBpm,
      });
    } else {
      const created = createPet({
        name: payload.name,
        species: payload.species,
        alertThresholdBpm: payload.alertThresholdBpm,
      });
      setActivePetId(created.id);
    }
    setPetFormMode('closed');
    setEditingPet(null);
  };

  const handleConfirmMemorial = async () => {
    if (!memorialTarget || busy) return;
    setBusy(true);
    try {
      const targetName = memorialTarget.name;
      await activateMemorialMode(memorialTarget.id);
      setMemorialTarget(null);
      setMemorialStep(1);
      setStatusMessage(t('memorial.completedNotice', { petName: targetName }));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveDisplayName = () => {
    setDisplayName(nameDraft.trim());
    setStatusMessage(t('settings.displayNameSaved'));
  };

  const handleSelectLocale = (next: LocaleOverride) => {
    setLocaleOverride(next);
    void initI18n(next);
  };

  const handleExportCsv = async () => {
    if (!activePet || busy) return;
    setBusy(true);
    setStatusMessage(null);
    try {
      const records = listSrrRecordsByPet(activePet.id);
      const headers: CsvHeaderLabels = {
        id: t('csv.headers.id'),
        measured_at_local: t('csv.headers.measured_at_local'),
        measured_at_utc: t('csv.headers.measured_at_utc'),
        bpm: t('csv.headers.bpm'),
        duration_sec: t('csv.headers.duration_sec'),
        tap_count: t('csv.headers.tap_count'),
        context_tags: t('csv.headers.context_tags'),
        memo: t('csv.headers.memo'),
        measured_by: t('csv.headers.measured_by'),
        pet_name: t('csv.headers.pet_name'),
      };
      const res = await exportPetRecordsToCsv(
        activePet.name,
        records,
        headers,
        (tag: ContextTag) => t(`tags.${tag}`),
      );
      if (!res.exported) {
        setStatusMessage(t('history.exportEmpty'));
      }
    } catch {
      setStatusMessage(t('history.exportError'));
    } finally {
      setBusy(false);
    }
  };

  const handleImportCsv = async () => {
    if (!activePet || activePet.isMemorial || busy) return;
    setBusy(true);
    setStatusMessage(null);
    try {
      const picked = await pickAndImportCsvForPet(activePet.id);
      if (picked.canceled) return;
      if (!picked.summary.ok) {
        setStatusMessage(t('history.importMissingColumns'));
        return;
      }
      const { added, skippedDuplicate, errors } = picked.summary;
      setStatusMessage(
        t('history.importSummary', {
          added,
          skipped: skippedDuplicate,
          errors: errors.length,
        }),
      );
    } catch {
      setStatusMessage(t('history.importError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={styles.title}>{t('settings.title')}</Text>

        {statusMessage ? (
          <View style={styles.statusBanner}>
            <Text style={styles.statusText}>{statusMessage}</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setStatusMessage(null)}
              style={styles.statusClose}
            >
              <Ionicons
                name="close"
                size={16}
                color={tokens.app.textSecondary}
              />
            </Pressable>
          </View>
        ) : null}

        <View style={styles.sectionCard}>
          <View style={styles.sectionHeaderRow}>
            <Text style={styles.sectionTitle}>
              {t('settings.petsSectionTitle')}
            </Text>
            {petFormMode === 'closed' ? (
              <Pressable
                accessibilityRole="button"
                onPress={handleAddPetPress}
                style={styles.smallAccentBtn}
              >
                <Ionicons name="add" size={16} color={tokens.app.accentText} />
                <Text style={styles.smallAccentBtnText}>
                  {t('settings.addPetButton')}
                </Text>
              </Pressable>
            ) : null}
          </View>

          {petFormMode !== 'closed' ? (
            <PetFormCard
              initial={editingPet}
              onCancel={() => {
                setPetFormMode('closed');
                setEditingPet(null);
              }}
              onSubmit={handlePetFormSubmit}
            />
          ) : null}

          {memorialTarget ? (
            <View style={styles.memorialConfirmCard}>
              <Text style={styles.memorialConfirmTitle}>
                {memorialStep === 1
                  ? t('memorial.step1Title', { petName: memorialTarget.name })
                  : t('memorial.step2Title')}
              </Text>
              <Text style={styles.memorialConfirmBody}>
                {memorialStep === 1
                  ? t('memorial.step1Body')
                  : t('memorial.step2Body')}
              </Text>
              <View style={styles.rowGap}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    setMemorialTarget(null);
                    setMemorialStep(1);
                  }}
                  style={styles.neutralBtn}
                >
                  <Text style={styles.neutralBtnText}>
                    {t('common.cancel')}
                  </Text>
                </Pressable>
                {memorialStep === 1 ? (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setMemorialStep(2)}
                    style={styles.memorialProceedBtn}
                  >
                    <Text style={styles.memorialProceedText}>
                      {t('memorial.step1Next')}
                    </Text>
                  </Pressable>
                ) : (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      void handleConfirmMemorial();
                    }}
                    disabled={busy}
                    style={styles.memorialProceedBtn}
                  >
                    <Text style={styles.memorialProceedText}>
                      {t('memorial.step2Confirm')}
                    </Text>
                  </Pressable>
                )}
              </View>
            </View>
          ) : null}

          {livingPets.length > 0 ? (
            <View style={styles.subGroup}>
              <Text style={styles.subLabel}>
                {t('settings.livingPetsLabel')}
              </Text>
              {livingPets.map((pet) => {
                const isSelected = activePet?.id === pet.id;
                return (
                  <View key={pet.id} style={styles.petRow}>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => setActivePetId(pet.id)}
                      style={styles.petMainPress}
                    >
                      <Text style={styles.petName}>
                        {pet.name}
                        {isSelected ? ` · ${t('settings.activeBadge')}` : ''}
                      </Text>
                      <Text style={styles.petMeta}>
                        {`${t(pet.species === 'cat' ? 'common.cat' : 'common.dog')} · ${t(
                          'settings.thresholdShort',
                          { threshold: pet.alertThresholdBpm },
                        )}`}
                      </Text>
                    </Pressable>
                    <View style={styles.petActions}>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          setEditingPet(pet);
                          setPetFormMode('edit');
                        }}
                        style={styles.smallBtn}
                      >
                        <Text style={styles.smallBtnText}>
                          {t('settings.editPetAction')}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          setMemorialTarget(pet);
                          setMemorialStep(1);
                        }}
                        style={styles.memorialTriggerBtn}
                      >
                        <Text style={styles.memorialTriggerText}>
                          {t('memorial.actionButton')}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}

          {memorialPets.length > 0 ? (
            <View style={styles.subGroup}>
              <Text style={styles.subLabel}>
                {t('settings.memorialPetsLabel')}
              </Text>
              {memorialPets.map((pet) => {
                const isSelected = activePet?.id === pet.id;
                return (
                  <Pressable
                    key={pet.id}
                    accessibilityRole="button"
                    onPress={() => setActivePetId(pet.id)}
                    style={styles.memorialPetRow}
                  >
                    <Text style={styles.memorialPetName}>
                      {pet.name}
                      {isSelected ? ` · ${t('settings.activeBadge')}` : ''}
                    </Text>
                    <Text style={styles.memorialPetMeta}>
                      {t('home.memorialBadge')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            {t('settings.profileSectionTitle')}
          </Text>

          <View style={styles.field}>
            <Text style={styles.label}>{t('settings.displayNameLabel')}</Text>
            <View style={styles.rowGap}>
              <TextInput
                value={nameDraft}
                onChangeText={setNameDraft}
                placeholder={t('settings.displayNamePlaceholder')}
                placeholderTextColor={tokens.app.textMuted}
                maxLength={20}
                style={[styles.input, styles.flex1]}
              />
              <Pressable
                accessibilityRole="button"
                onPress={handleSaveDisplayName}
                style={styles.saveSmallBtn}
              >
                <Text style={styles.saveSmallText}>{t('common.save')}</Text>
              </Pressable>
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>{t('settings.languageLabel')}</Text>
            <View style={styles.rowGap}>
              {LOCALES.map((opt) => {
                const selected = localeOverride === opt.value;
                return (
                  <Pressable
                    key={opt.value || 'system'}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => handleSelectLocale(opt.value)}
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
                      {t(opt.labelKey)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.field}>
            <Text style={styles.label}>
              {t('settings.defaultDurationLabel')}
            </Text>
            <View style={styles.rowGap}>
              {DURATIONS.map((sec) => {
                const selected = defaultDuration === sec;
                return (
                  <Pressable
                    key={sec}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setDefaultDuration(sec)}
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
                      {t('common.secondsShort', { sec })}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            {t('settings.dataSectionTitle')}
          </Text>
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              void handleExportCsv();
            }}
            disabled={busy || !activePet}
            style={styles.actionRowBtn}
          >
            <Ionicons
              name="share-outline"
              size={18}
              color={tokens.app.textPrimary}
            />
            <Text style={styles.actionRowText}>
              {t('settings.csvExportButton')}
            </Text>
          </Pressable>

          {activePet?.isMemorial ? (
            <Text style={styles.mutedNote}>
              {t('settings.csvImportBlocked')}
            </Text>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                void handleImportCsv();
              }}
              disabled={busy || !activePet}
              style={styles.actionRowBtn}
            >
              <Ionicons
                name="download-outline"
                size={18}
                color={tokens.app.textPrimary}
              />
              <Text style={styles.actionRowText}>
                {t('settings.csvImportButton')}
              </Text>
            </Pressable>
          )}
        </View>

        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>
            {t('settings.legalSectionTitle')}
          </Text>
          <Text style={styles.legalText}>{t('legal.disclaimerFull')}</Text>
          <Text style={styles.legalRef}>{t('legal.referenceSource')}</Text>
          <Pressable
            accessibilityRole="link"
            onPress={() => {
              void Linking.openURL(ACVIM_REFERENCE_URL);
            }}
            style={styles.linkBtn}
          >
            <Ionicons
              name="open-outline"
              size={16}
              color={tokens.app.accent}
            />
            <Text style={styles.linkText}>
              {t('settings.openAcvimButton')}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: tokens.app.bg,
  },
  scrollContent: {
    padding: tokens.spacing.lg,
    gap: tokens.spacing.lg,
    paddingBottom: tokens.spacing.xxl,
  },
  title: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.xl,
    fontWeight: '700',
  },
  statusBanner: {
    backgroundColor: tokens.app.surfaceElevated,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.sm,
  },
  statusText: {
    flex: 1,
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.sm,
    lineHeight: 20,
  },
  statusClose: {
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
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: tokens.spacing.sm,
  },
  sectionTitle: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
    fontWeight: '700',
  },
  smallAccentBtn: {
    minHeight: 38,
    paddingHorizontal: tokens.spacing.md,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.app.accent,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  smallAccentBtnText: {
    color: tokens.app.accentText,
    fontSize: tokens.typography.xs,
    fontWeight: '700',
  },
  subGroup: {
    gap: tokens.spacing.sm,
  },
  subLabel: {
    color: tokens.app.textMuted,
    fontSize: tokens.typography.xs,
    fontWeight: '600',
  },
  petRow: {
    backgroundColor: tokens.app.bg,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.md,
    gap: tokens.spacing.sm,
  },
  petMainPress: {
    gap: 2,
  },
  petName: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
    fontWeight: '700',
  },
  petMeta: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.xs,
  },
  petActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: tokens.spacing.sm,
  },
  smallBtn: {
    minHeight: 36,
    paddingHorizontal: tokens.spacing.md,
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
  memorialTriggerBtn: {
    minHeight: 36,
    paddingHorizontal: tokens.spacing.md,
    borderRadius: tokens.radius.sm,
    borderWidth: 1,
    borderColor: tokens.app.memorialBorder,
    backgroundColor: tokens.app.memorialBg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  memorialTriggerText: {
    color: tokens.app.memorialText,
    fontSize: tokens.typography.xs,
    fontWeight: '600',
  },
  memorialConfirmCard: {
    backgroundColor: tokens.app.memorialBg,
    borderColor: tokens.app.memorialBorder,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.md,
    gap: tokens.spacing.sm,
  },
  memorialConfirmTitle: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.md,
    fontWeight: '700',
  },
  memorialConfirmBody: {
    color: tokens.app.memorialText,
    fontSize: tokens.typography.sm,
    lineHeight: 20,
  },
  neutralBtn: {
    flex: 1,
    minHeight: tokens.touchTarget.min,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.app.border,
    backgroundColor: tokens.app.surface,
    justifyContent: 'center',
    alignItems: 'center',
  },
  neutralBtnText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  memorialProceedBtn: {
    flex: 1,
    minHeight: tokens.touchTarget.min,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.app.memorialBorder,
    backgroundColor: tokens.app.surfaceElevated,
    justifyContent: 'center',
    alignItems: 'center',
  },
  memorialProceedText: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  memorialPetRow: {
    backgroundColor: tokens.app.memorialBg,
    borderColor: tokens.app.memorialBorder,
    borderWidth: 1,
    borderRadius: tokens.radius.md,
    padding: tokens.spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  memorialPetName: {
    color: tokens.app.memorialText,
    fontSize: tokens.typography.md,
    fontWeight: '600',
  },
  memorialPetMeta: {
    color: tokens.app.textMuted,
    fontSize: tokens.typography.xs,
  },
  field: {
    gap: tokens.spacing.xs,
  },
  label: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  rowGap: {
    flexDirection: 'row',
    gap: tokens.spacing.sm,
    alignItems: 'center',
  },
  flex1: {
    flex: 1,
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
  saveSmallBtn: {
    minHeight: tokens.touchTarget.min,
    paddingHorizontal: tokens.spacing.md,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.app.accent,
    justifyContent: 'center',
    alignItems: 'center',
  },
  saveSmallText: {
    color: tokens.app.accentText,
    fontSize: tokens.typography.sm,
    fontWeight: '700',
  },
  segmentBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.app.border,
    backgroundColor: tokens.app.bg,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: tokens.spacing.xs,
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
  actionRowBtn: {
    minHeight: tokens.touchTarget.min,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.app.border,
    backgroundColor: tokens.app.bg,
    paddingHorizontal: tokens.spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.sm,
  },
  actionRowText: {
    color: tokens.app.textPrimary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  mutedNote: {
    color: tokens.app.textMuted,
    fontSize: tokens.typography.xs,
    lineHeight: 18,
  },
  legalText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.sm,
    lineHeight: 20,
  },
  legalRef: {
    color: tokens.app.textMuted,
    fontSize: tokens.typography.xs,
    lineHeight: 18,
  },
  linkBtn: {
    minHeight: tokens.touchTarget.min,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.xs,
    alignSelf: 'flex-start',
  },
  linkText: {
    color: tokens.app.accent,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
});
