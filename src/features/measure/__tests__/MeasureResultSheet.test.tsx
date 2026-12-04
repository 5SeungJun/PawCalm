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
