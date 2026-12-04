import { render, fireEvent, screen } from '@testing-library/react-native';
import { initI18n } from '@/i18n';
import type { PetRow } from '@/db/schema';
import { useAppPrefsStore } from '@/stores/useAppPrefsStore';

const mockPets: PetRow[] = [
  {
    id: 'pet-1',
    groupId: null,
    name: '보리',
    species: 'dog',
    alertThresholdBpm: 30,
    isMemorial: false,
    memorialAt: null,
    createdAt: '2026-04-01T00:00:00.000Z',
    updatedAt: '2026-04-01T00:00:00.000Z',
    deletedAt: null,
    isSynced: false,
  },
];

const mockActivateMemorial = jest.fn(async (_petId: string) => ({
  pet: { ...mockPets[0]!, isMemorial: true },
  stoppedMedicationCount: 1,
  cancelledNotifications: 2,
}));

jest.mock('@/db/hooks/useActivePets', () => ({
  useActivePets: () => ({
    pets: mockPets,
    isLoaded: true,
    error: undefined,
  }),
}));

jest.mock('@/features/pets/memorial', () => ({
  activateMemorialMode: (petId: string) => mockActivateMemorial(petId),
}));

import { SettingsScreen } from '../SettingsScreen';

describe('SettingsScreen', () => {
  beforeEach(async () => {
    await initI18n('ko');
    mockActivateMemorial.mockClear();
    useAppPrefsStore.setState({
      activePetId: 'pet-1',
      displayName: '',
      defaultDuration: 30,
      localeOverride: '',
      devProOverride: false,
    });
  });

  it('renders legal disclaimer, ACVIM reference, and saves display name and default duration', async () => {
    await render(<SettingsScreen />);

    expect(screen.getByText(/의료기기가 아니고/)).toBeTruthy();
    expect(screen.getByText(/ACVIM 합의 가이드라인/)).toBeTruthy();

    await fireEvent.changeText(
      screen.getByPlaceholderText('예: 엄마, 아빠, 승준'),
      '엄마',
    );
    await fireEvent.press(screen.getByText('저장'));
    expect(useAppPrefsStore.getState().displayName).toBe('엄마');

    await fireEvent.press(screen.getByText('60초'));
    expect(useAppPrefsStore.getState().defaultDuration).toBe(60);
  });

  it('requires 2-step calm confirmation before activating Memorial Mode', async () => {
    await render(<SettingsScreen />);

    await fireEvent.press(screen.getByText('추억 보관 모드로 전환'));
    expect(mockActivateMemorial).not.toHaveBeenCalled();

    await fireEvent.press(screen.getByText('다음 단계'));
    expect(mockActivateMemorial).not.toHaveBeenCalled();

    const confirmButtons = screen.getAllByText('추억 보관 모드로 전환');
    await fireEvent.press(confirmButtons[0]!);

    expect(mockActivateMemorial).toHaveBeenCalledWith('pet-1');
  });

  it('gates adding a second pet on free tier when 1 living pet already exists', async () => {
    await render(<SettingsScreen />);

    await fireEvent.press(screen.getByText('반려동물 추가'));
    expect(screen.getByText(/여러 반려동물 관리 \(Pro\)/)).toBeTruthy();
  });
});
