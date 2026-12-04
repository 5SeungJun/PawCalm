import { fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import i18n, { setAppLocale } from '@/i18n';
import { MeasureResultSheet } from '../MeasureResultSheet';

describe('MeasureResultSheet component', () => {
  beforeAll(async () => {
    await setAppLocale('ko');
  });

  it('shows 30s retry button when 15s measurement exceeds threshold and invokes onRetry30s', async () => {
    const onRetry30s = jest.fn();
    await render(
      <I18nextProvider i18n={i18n}>
        <MeasureResultSheet
          bpm={32}
          taps={8}
          duration={15}
          thresholdBpm={30}
          onSave={jest.fn()}
          onRetry={jest.fn()}
          onRetry30s={onRetry30s}
        />
      </I18nextProvider>,
    );

    expect(screen.getByText(/설정한 기준치\(30 BPM\)를 초과했습니다/)).toBeTruthy();
    expect(screen.getByText(/ACVIM/)).toBeTruthy();

    const retry30Btn = screen.getByText('30초 모드로 다시 측정');
    await fireEvent.press(retry30Btn);
    expect(onRetry30s).toHaveBeenCalledTimes(1);
  });

  it('hides 30s retry button when duration is 30s or when 15s is within threshold', async () => {
    await render(
      <I18nextProvider i18n={i18n}>
        <MeasureResultSheet
          bpm={34}
          taps={17}
          duration={30}
          thresholdBpm={30}
          onSave={jest.fn()}
          onRetry={jest.fn()}
          onRetry30s={jest.fn()}
        />
      </I18nextProvider>,
    );
    expect(screen.queryByText('30초 모드로 다시 측정')).toBeNull();

    await render(
      <I18nextProvider i18n={i18n}>
        <MeasureResultSheet
          bpm={24}
          taps={6}
          duration={15}
          thresholdBpm={30}
          onSave={jest.fn()}
          onRetry={jest.fn()}
          onRetry30s={jest.fn()}
        />
      </I18nextProvider>,
    );
    expect(screen.getByText('설정한 기준치(30 BPM) 이내입니다.')).toBeTruthy();
    expect(screen.queryByText('30초 모드로 다시 측정')).toBeNull();
  });

  it('passes fixed context tag keys and trimmed memo to onSave', async () => {
    const onSave = jest.fn();
    await render(
      <I18nextProvider i18n={i18n}>
        <MeasureResultSheet
          bpm={24}
          taps={12}
          duration={30}
          thresholdBpm={30}
          onSave={onSave}
          onRetry={jest.fn()}
          onRetry30s={jest.fn()}
        />
      </I18nextProvider>,
    );

    await fireEvent.press(screen.getByText('깊은 수면'));
    await fireEvent.press(screen.getByText('기침/캑캑거림'));
    await fireEvent.changeText(
      screen.getByPlaceholderText('예: 깊은 잠, 난방 켠 직후'),
      '  안정적 수면  ',
    );
    await fireEvent.press(screen.getByText('기록 저장'));

    expect(onSave).toHaveBeenCalledWith({
      contextTags: ['deep_sleep', 'cough'],
      memo: '안정적 수면',
    });
  });
});

jest.mock('expo-router', () => ({
  router: {
    back: jest.fn(),
    replace: jest.fn(),
    push: jest.fn(),
  },
}));

jest.mock('@/db/hooks/useActivePets', () => ({
  useActivePets: () => ({
    pets: [
      {
        id: 'pet-1',
        groupId: null,
        name: '보리',
        species: 'dog',
        alertThresholdBpm: 30,
        isMemorial: false,
        memorialAt: null,
        createdAt: '2026-12-03T00:00:00.000Z',
        updatedAt: '2026-12-03T00:00:00.000Z',
        deletedAt: null,
        isSynced: false,
      },
    ],
    isLoaded: true,
    error: undefined,
  }),
}));

describe('MeasureScreen inline dark discard bar (AC-M9 — no OS Alert)', () => {
  it('shows inline dark confirmation instead of OS Alert.alert when closing in done state', async () => {
    const { Alert } = require('react-native');
    const alertSpy = jest.spyOn(Alert, 'alert');
    const { router } = require('expo-router');
    const { MeasureScreen } = require('../MeasureScreen');
    const measureHook = require('../useMeasureSession');

    jest.spyOn(measureHook, 'useMeasureSession').mockReturnValue({
      state: { status: 'done', duration: 30, count: 12, bpm: 24 },
      progress: 1,
      remainingSec: 0,
      wasInterrupted: false,
      handleTouchStart: jest.fn(),
      handleTapZoneLayout: jest.fn(),
      setDuration: jest.fn(),
      reset: jest.fn(),
      retry: jest.fn(),
      retry30s: jest.fn(),
    });

    await render(
      <I18nextProvider i18n={i18n}>
        <MeasureScreen />
      </I18nextProvider>,
    );

    await fireEvent.press(screen.getByText('닫기'));
    expect(alertSpy).not.toHaveBeenCalled();
    expect(screen.getByText('측정 결과를 닫을까요?')).toBeTruthy();

    await fireEvent.press(screen.getByText('저장 안 함'));
    expect(router.back).toHaveBeenCalled();

    jest.restoreAllMocks();
  });
});
