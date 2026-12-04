import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import KvStore from 'expo-sqlite/kv-store';
import type { DurationSec } from '@/db/schema';

export type LocaleOverride = 'ko' | 'en' | '';

export interface AppPrefsState {
  onboardingCompleted: boolean;
  activePetId: string | null;
  displayName: string;
  defaultDuration: DurationSec;
  localeOverride: LocaleOverride;
  pdfFreeUsed: boolean;
  pulledAtByPet: Record<string, string>;
  devProOverride: boolean;
  _hasHydrated: boolean;
  setOnboardingCompleted: (completed: boolean) => void;
  setActivePetId: (petId: string | null) => void;
  setDisplayName: (name: string) => void;
  setDefaultDuration: (duration: DurationSec) => void;
  setLocaleOverride: (locale: LocaleOverride) => void;
  markPdfFreeUsed: () => void;
  setPulledAtForPet: (petId: string, isoUtc: string) => void;
  setDevProOverride: (enabled: boolean) => void;
  setHasHydrated: (hydrated: boolean) => void;
}

const kvStateStorage: StateStorage = {
  getItem: (name: string) => KvStore.getItemSync(name),
  setItem: (name: string, value: string) => {
    KvStore.setItemSync(name, value);
  },
  removeItem: (name: string) => {
    KvStore.removeItemSync(name);
  },
};

export const useAppPrefsStore = create<AppPrefsState>()(
  persist(
    (set) => ({
      onboardingCompleted: false,
      activePetId: null,
      displayName: '',
      defaultDuration: 30,
      localeOverride: '',
      pdfFreeUsed: false,
      pulledAtByPet: {},
      devProOverride: false,
      _hasHydrated: false,
      setOnboardingCompleted: (onboardingCompleted) => set({ onboardingCompleted }),
      setActivePetId: (activePetId) => set({ activePetId }),
      setDisplayName: (displayName) => set({ displayName }),
      setDefaultDuration: (defaultDuration) => set({ defaultDuration }),
      setLocaleOverride: (localeOverride) => set({ localeOverride }),
      markPdfFreeUsed: () => set({ pdfFreeUsed: true }),
      setPulledAtForPet: (petId, isoUtc) =>
        set((state) => ({
          pulledAtByPet: { ...state.pulledAtByPet, [petId]: isoUtc },
        })),
      setDevProOverride: (devProOverride) => set({ devProOverride }),
      setHasHydrated: (_hasHydrated) => set({ _hasHydrated }),
    }),
    {
      name: 'pawcalm:prefs',
      storage: createJSONStorage(() => kvStateStorage),
      partialize: (state) => ({
        onboardingCompleted: state.onboardingCompleted,
        activePetId: state.activePetId,
        displayName: state.displayName,
        defaultDuration: state.defaultDuration,
        localeOverride: state.localeOverride,
        pdfFreeUsed: state.pdfFreeUsed,
        pulledAtByPet: state.pulledAtByPet,
        devProOverride: state.devProOverride,
      }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);
