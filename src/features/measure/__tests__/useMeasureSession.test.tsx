import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus, type GestureResponderEvent } from 'react-native';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { useMeasureSession } from '../useMeasureSession';
import { useAppPrefsStore } from '@/stores/useAppPrefsStore';

jest.mock('expo-keep-awake', () => ({
  useKeepAwake: jest.fn(),
}));

jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: {
    Light: 'light',
    Medium: 'medium',
    Heavy: 'heavy',
  },
}));

function makeTouchEvent(
  pageX: number,
  touchCount = 1,
): GestureResponderEvent {
  return {
    nativeEvent: {
      pageX,
      touches: Array.from({ length: touchCount }, () => ({})),
    },
  } as unknown as GestureResponderEvent;
}

describe('useMeasureSession hook (stale-closure protection & hardware bindings)', () => {
  let appStateListener: ((status: AppStateStatus) => void) | undefined;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    useAppPrefsStore.setState({ defaultDuration: 30 });
    appStateListener = undefined;
    jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, handler) => {
      appStateListener = handler;
      return { remove: jest.fn() };
    });
  });

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('activates expo-keep-awake while mounted', async () => {
    await renderHook(() => useMeasureSession());
    expect(useKeepAwake).toHaveBeenCalledTimes(1);
  });

  it('blocks rapid synchronous double taps within 300ms BEFORE React re-renders (stale-closure guard)', async () => {
    let clock = 1000;
    const { result } = await renderHook(() =>
      useMeasureSession({ now: () => clock, screenWidthOverride: 400 }),
    );

    await act(async () => {
      // Two touches fired synchronously inside the same event loop frame (50ms apart)
      result.current.handleTouchStart(makeTouchEvent(200));
      clock += 50;
      result.current.handleTouchStart(makeTouchEvent(200));
    });

    expect(result.current.state).toMatchObject({ status: 'running', count: 1 });
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);

    await act(async () => {
      clock += 300; // now at 1350ms (350ms after first accepted tap)
      result.current.handleTouchStart(makeTouchEvent(200));
    });

    expect(result.current.state).toMatchObject({ status: 'running', count: 2 });
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(2);
  });

  it('ignores multitouch and 16dp edge dead-zone touches', async () => {
    let clock = 1000;
    const { result } = await renderHook(() =>
      useMeasureSession({ now: () => clock, screenWidthOverride: 400 }),
    );

    await act(async () => {
      result.current.handleTouchStart(makeTouchEvent(200, 2)); // 2 fingers
      result.current.handleTouchStart(makeTouchEvent(10, 1)); // left edge
      result.current.handleTouchStart(makeTouchEvent(392, 1)); // right edge
    });

    expect(result.current.state.status).toBe('idle');
    expect(Haptics.impactAsync).not.toHaveBeenCalled();

    await act(async () => {
      clock += 100;
      result.current.handleTouchStart(makeTouchEvent(200, 1)); // valid inside zone
    });

    expect(result.current.state).toMatchObject({ status: 'running', count: 1 });
  });

  it('resets running session on AppState inactive, but preserves done result and supports retry30s', async () => {
    let clock = 0;
    const { result } = await renderHook(() =>
      useMeasureSession({
        initialDuration: 15,
        now: () => clock,
        screenWidthOverride: 400,
      }),
    );

    await act(async () => {
      result.current.handleTouchStart(makeTouchEvent(200));
    });
    expect(result.current.state.status).toBe('running');

    await act(async () => {
      appStateListener?.('inactive');
    });
    expect(result.current.state).toEqual({ status: 'idle', duration: 15 });
    expect(result.current.wasInterrupted).toBe(true);

    // Run full 15s session to done (next valid tap clears wasInterrupted)
    await act(async () => {
      clock = 1000;
      result.current.handleTouchStart(makeTouchEvent(200));
    });
    expect(result.current.wasInterrupted).toBe(false);

    await act(async () => {
      clock = 16000;
      jest.advanceTimersByTime(100);
    });
    expect(result.current.state).toEqual({
      status: 'done',
      duration: 15,
      count: 1,
      bpm: 4,
    });

    // AppState inactive during done MUST preserve result
    await act(async () => {
      appStateListener?.('background');
    });
    expect(result.current.state).toEqual({
      status: 'done',
      duration: 15,
      count: 1,
      bpm: 4,
    });

    // One-tap switch to 30s retry resets to idle with duration=30 and persists preference
    await act(async () => {
      result.current.retry30s();
    });
    expect(result.current.state).toEqual({ status: 'idle', duration: 30 });
    expect(useAppPrefsStore.getState().defaultDuration).toBe(30);
  });

  it('cancels remaining Heavy done-pattern haptics immediately if user retries mid-pattern', async () => {
    let clock = 0;
    const { result } = await renderHook(() =>
      useMeasureSession({
        initialDuration: 15,
        now: () => clock,
        screenWidthOverride: 400,
      }),
    );

    await act(async () => {
      result.current.handleTouchStart(makeTouchEvent(200));
    });
    (Haptics.impactAsync as jest.Mock).mockClear();

    await act(async () => {
      clock = 15000;
      jest.advanceTimersByTime(100);
    });
    // First Heavy haptic fired immediately upon reaching done
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
    expect(Haptics.impactAsync).toHaveBeenLastCalledWith('heavy');

    // User immediately taps retry before 150ms sleep completes
    await act(async () => {
      result.current.retry();
      jest.advanceTimersByTime(500);
    });

    // Remaining 2 Heavy pulses must NOT fire after retry
    expect(Haptics.impactAsync).toHaveBeenCalledTimes(1);
  });
});
