import { useAppPrefsStore } from '@/stores/useAppPrefsStore';

export interface Entitlements {
  isPro: boolean;
  canAddPet: (activePetCount: number) => boolean;
  canAddReminderSlot: (activeSlotCount: number) => boolean;
  canExportPdf: (pdfFreeUsed: boolean) => boolean;
  canUseFamily: () => boolean;
  canUseCloudBackup: () => boolean;
}

export function getEntitlements(isPro: boolean): Entitlements {
  return {
    isPro,
    canAddPet: (activePetCount: number) => isPro || activePetCount < 1,
    canAddReminderSlot: (activeSlotCount: number) => isPro || activeSlotCount < 2,
    canExportPdf: (pdfFreeUsed: boolean) => isPro || !pdfFreeUsed,
    canUseFamily: () => isPro,
    canUseCloudBackup: () => isPro,
  };
}

export function useEntitlements(): Entitlements {
  const devProOverride = useAppPrefsStore((s) => s.devProOverride);
  const isPro = typeof __DEV__ !== 'undefined' && __DEV__ && devProOverride;
  return getEntitlements(isPro);
}
