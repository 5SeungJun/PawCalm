import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import type { PetRow } from '@/db/schema';
import { useEntitlements } from '@/features/paywall/entitlements';
import { tokens } from '@/theme/tokens';

interface PetSwitcherProps {
  pets: PetRow[];
  activePetId: string;
  onSelectPet: (petId: string) => void;
}

export function PetSwitcher({
  pets,
  activePetId,
  onSelectPet,
}: PetSwitcherProps) {
  const { t } = useTranslation();
  const entitlements = useEntitlements();

  const livingCount = pets.filter((p) => !p.isMemorial).length;

  const handleAddPress = () => {
    if (!entitlements.canAddPet(livingCount)) {
      Alert.alert(t('home.proMultiPetTitle'), t('home.proMultiPetMessage'), [
        { text: t('common.ok') },
      ]);
      return;
    }
    // Pro multi-pet creation screen opens in Phase 3/4.
    Alert.alert(t('home.proMultiPetTitle'), t('home.proMultiPetMessage'), [
      { text: t('common.ok') },
    ]);
  };

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
    >
      {pets.map((pet) => {
        const isSelected = pet.id === activePetId;
        return (
          <Pressable
            key={pet.id}
            accessibilityRole="button"
            accessibilityState={{ selected: isSelected }}
            onPress={() => onSelectPet(pet.id)}
            style={[
              styles.pill,
              isSelected && styles.pillSelected,
              pet.isMemorial && styles.pillMemorial,
            ]}
          >
            <Ionicons
              name={pet.species === 'cat' ? 'sparkles-outline' : 'paw-outline'}
              size={16}
              color={isSelected ? tokens.app.accent : tokens.app.textSecondary}
            />
            <Text
              style={[styles.pillText, isSelected && styles.pillTextSelected]}
              numberOfLines={1}
            >
              {pet.name}
            </Text>
            {pet.isMemorial ? (
              <View style={styles.memorialTag}>
                <Text style={styles.memorialTagText}>
                  {t('home.memorialBadge')}
                </Text>
              </View>
            ) : null}
          </Pressable>
        );
      })}

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('home.addPet')}
        onPress={handleAddPress}
        style={styles.addPill}
      >
        <Ionicons name="add" size={18} color={tokens.app.textSecondary} />
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.sm,
    paddingVertical: tokens.spacing.xs,
  },
  pill: {
    minHeight: tokens.touchTarget.min,
    flexDirection: 'row',
    alignItems: 'center',
    gap: tokens.spacing.sm,
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    borderRadius: tokens.radius.pill,
    paddingHorizontal: tokens.spacing.lg,
  },
  pillSelected: {
    backgroundColor: tokens.app.accentBg,
    borderColor: tokens.app.accent,
  },
  pillMemorial: {
    backgroundColor: tokens.app.memorialBg,
    borderColor: tokens.app.memorialBorder,
  },
  pillText: {
    color: tokens.app.textSecondary,
    fontSize: tokens.typography.md,
    fontWeight: '600',
    maxWidth: 140,
  },
  pillTextSelected: {
    color: tokens.app.textPrimary,
  },
  memorialTag: {
    backgroundColor: tokens.app.surfaceElevated,
    borderRadius: tokens.radius.sm,
    paddingHorizontal: tokens.spacing.sm,
    paddingVertical: 2,
  },
  memorialTagText: {
    color: tokens.app.memorialText,
    fontSize: tokens.typography.xs,
  },
  addPill: {
    width: tokens.touchTarget.min,
    height: tokens.touchTarget.min,
    borderRadius: tokens.radius.pill,
    backgroundColor: tokens.app.surface,
    borderColor: tokens.app.border,
    borderWidth: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
});
