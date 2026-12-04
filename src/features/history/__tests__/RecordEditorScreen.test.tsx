import { fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import { router } from 'expo-router';
import * as petsHook from '@/db/hooks/useActivePets';
import * as srrRepo from '@/db/repositories/srrRepo';
import type { PetRow } from '@/db/schema';
import i18n, { setAppLocale } from '@/i18n';
import { useAppPrefsStore } from '@/stores/useAppPrefsStore';
import { RecordEditorScreen } from '../RecordEditorScreen';

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    push: jest.fn(),
    replace: jest.fn(),
  },
}));

jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
}));

function makePet(overrides?: Partial<PetRow>): PetRow {
  return {
    id: 'pet-1',
    groupId: null,
    name: '보리',
    species: 'dog',
    alertThresholdBpm: 30,
    isMemorial: false,
    memorialAt: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    deletedAt: null,
    isSynced: false,
    ...overrides,
  };
}

describe('RecordEditorScreen', () => {
  beforeAll(async () => {
    await setAppLocale('ko');
  });

  beforeEach(() => {
    jest.clearAllMocks();
    useAppPrefsStore.setState({ activePetId: 'pet-1', displayName: '엄마' });
  });

  it('saves a manual past entry with direct BPM, fixed tag keys, and memo', async () => {
    jest.spyOn(petsHook, 'useActivePets').mockReturnValue({
      pets: [makePet()],
      isLoaded: true,
      error: undefined,
    });
    const createSpy = jest
      .spyOn(srrRepo, 'createSrrRecord')
      .mockReturnValue({} as never);

    await render(
      <I18nextProvider i18n={i18n}>
        <RecordEditorScreen recordId="new" />
      </I18nextProvider>,
    );

    await fireEvent.changeText(screen.getByPlaceholderText('예: 24'), '26');
    await fireEvent.press(screen.getByText('깊은 수면'));
    await fireEvent.changeText(
      screen.getByPlaceholderText('예: 깊은 잠, 난방 켠 직후'),
      '새벽 수기 기록',
    );
    await fireEvent.press(screen.getByText('저장하기'));

    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        petId: 'pet-1',
        bpm: 26,
        source: 'manual',
        contextTags: ['deep_sleep'],
        memo: '새벽 수기 기록',
        measuredByName: '엄마',
      }),
    );
    expect(router.back).toHaveBeenCalledTimes(1);
  });

  it('blocks entry when active pet is in Memorial Mode', async () => {
    jest.spyOn(petsHook, 'useActivePets').mockReturnValue({
      pets: [makePet({ isMemorial: true })],
      isLoaded: true,
      error: undefined,
    });

    await render(
      <I18nextProvider i18n={i18n}>
        <RecordEditorScreen recordId="new" />
      </I18nextProvider>,
    );

    expect(
      screen.getByText(
        '추억 보관 모드의 반려동물은 기록을 추가하거나 수정할 수 없어요.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('저장하기')).toBeNull();
  });

  it('clears stale tapCount and durationSec when directly overriding BPM on an existing tap record', async () => {
    const petsRepo = require('@/db/repositories/petsRepo');
    jest.spyOn(petsRepo, 'getPetById').mockReturnValue(makePet());
    jest.spyOn(petsHook, 'useActivePets').mockReturnValue({
      pets: [makePet()],
      isLoaded: true,
      error: undefined,
    });
    jest.spyOn(srrRepo, 'getSrrRecordById').mockReturnValue({
      id: 'rec-1',
      petId: 'pet-1',
      bpm: 24,
      durationSec: 30,
      tapCount: 12,
      source: 'tap',
      contextTags: [],
      memo: null,
      measuredByName: '엄마',
      measuredAt: '2026-11-20T10:00:00.000Z',
      createdAt: '2026-11-20T10:00:00.000Z',
      updatedAt: '2026-11-20T10:00:00.000Z',
      deletedAt: null,
      isSynced: false,
    });
    const updateSpy = jest
      .spyOn(srrRepo, 'updateSrrRecord')
      .mockReturnValue(undefined);

    await render(
      <I18nextProvider i18n={i18n}>
        <RecordEditorScreen recordId="rec-1" />
      </I18nextProvider>,
    );

    await fireEvent.changeText(screen.getByDisplayValue('24'), '28');
    await fireEvent.press(screen.getByText('저장하기'));

    expect(updateSpy).toHaveBeenCalledWith(
      'rec-1',
      expect.objectContaining({
        bpm: 28,
        durationSec: null,
        tapCount: null,
        source: 'manual',
      }),
    );
  });
});
