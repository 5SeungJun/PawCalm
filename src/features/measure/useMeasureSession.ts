import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AppState,
  type GestureResponderEvent,
  type LayoutChangeEvent,
  useWindowDimensions,
} from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import { useAppPrefsStore } from '@/stores/useAppPrefsStore';
import type { DurationSec } from './bpm';
import {
  cancelHapticPatterns,
  playDonePattern,
  triggerTapHaptic,
} from './hapticPatterns';
import {
  createInitialState,
  getProgress,
  getRemainingSec,
  isWithinDeadZone,
  transition,
  type MeasureEvent,
  type MeasureState,
} from './measureMachine';

export interface UseMeasureSessionOptions {
  initialDuration?: DurationSec;
  now?: () => number;
  screenWidthOverride?: number;
}

export interface MeasureSessionApi {
  state: MeasureState;
  progress: number;
  remainingSec: number;
  wasInterrupted: boolean;
  handleTouchStart: (e: GestureResponderEvent) => void;
  handleTapZoneLayout: (e: LayoutChangeEvent) => void;
  setDuration: (duration: DurationSec) => void;
  reset: () => void;
  retry: () => void;
  retry30s: () => void;
}

const TICK_INTERVAL_MS = 50;
const defaultNow = (): number => performance.now();

export function useMeasureSession(
  options?: UseMeasureSessionOptions,
): MeasureSessionApi {
  useKeepAwake();

  const storedDuration = useAppPrefsStore((s) => s.defaultDuration);
  const setStoredDuration = useAppPrefsStore((s) => s.setDefaultDuration);
  const { width: windowWidth } = useWindowDimensions();
  const [measuredWidth, setMeasuredWidth] = useState<number | null>(null);
  const effectiveWidth =
    options?.screenWidthOverride ?? measuredWidth ?? windowWidth;
  const nowFn = options?.now ?? defaultNow;

  const nowRef = useRef(nowFn);
  useEffect(() => {
    nowRef.current = nowFn;
  }, [nowFn]);

  useEffect(() => {
    return () => {
      cancelHapticPatterns();
    };
  }, []);

  const initialDuration = options?.initialDuration ?? storedDuration;
  const stateRef = useRef<MeasureState>(createInitialState(initialDuration));
  const [state, setState] = useState<MeasureState>(() =>
    createInitialState(initialDuration),
  );
  const [tickNow, setTickNow] = useState<number>(() => nowFn());
  const [wasInterrupted, setWasInterrupted] = useState(false);

  const dispatchSync = useCallback((event: MeasureEvent) => {
    const prev = stateRef.current;
    const { state: next, effect } = transition(prev, event);

    if (
      event.type === 'RESET' ||
      event.type === 'RETRY' ||
      event.type === 'RETRY_30S' ||
      event.type === 'SET_DURATION'
    ) {
      cancelHapticPatterns();
      setWasInterrupted(false);
    } else if (event.type === 'APP_INACTIVE' && prev.status === 'running') {
      cancelHapticPatterns();
      setWasInterrupted(true);
    }

    if (next === prev && effect === 'none') {
      return;
    }

    if (event.type === 'TAP' && next !== prev) {
      setWasInterrupted(false);
    }

    stateRef.current = next;
    setState(next);
    setTickNow(nowRef.current());

    if (effect === 'tap-haptic') {
      void triggerTapHaptic();
    } else if (effect === 'done-haptic') {
      void playDonePattern();
    }
  }, []);

  useEffect(() => {
    if (state.status !== 'running') {
      return;
    }
    const timer = setInterval(() => {
      const currentNow = nowRef.current();
      setTickNow(currentNow);
      dispatchSync({ type: 'TICK', now: currentNow });
    }, TICK_INTERVAL_MS);

    return () => {
      clearInterval(timer);
    };
  }, [state.status, dispatchSync]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextAppState) => {
      if (nextAppState !== 'active') {
        dispatchSync({ type: 'APP_INACTIVE' });
      }
    });
    return () => {
      sub.remove();
    };
  }, [dispatchSync]);

  const handleTapZoneLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0) {
      setMeasuredWidth(w);
    }
  }, []);

  const handleTouchStart = useCallback(
    (e: GestureResponderEvent) => {
      const touches = e.nativeEvent.touches;
      if (touches && touches.length > 1) {
        return;
      }
      const touchX = e.nativeEvent.locationX ?? e.nativeEvent.pageX;
      if (
        typeof touchX === 'number' &&
        isWithinDeadZone(touchX, effectiveWidth)
      ) {
        return;
      }
      dispatchSync({ type: 'TAP', now: nowRef.current() });
    },
    [dispatchSync, effectiveWidth],
  );

  const setDuration = useCallback(
    (duration: DurationSec) => {
      setStoredDuration(duration);
      dispatchSync({ type: 'SET_DURATION', duration });
    },
    [dispatchSync, setStoredDuration],
  );

  const reset = useCallback(() => {
    dispatchSync({ type: 'RESET' });
  }, [dispatchSync]);

  const retry = useCallback(() => {
    dispatchSync({ type: 'RETRY' });
  }, [dispatchSync]);

  const retry30s = useCallback(() => {
    setStoredDuration(30);
    dispatchSync({ type: 'RETRY_30S' });
  }, [dispatchSync, setStoredDuration]);

  return {
    state,
    progress: getProgress(state, tickNow),
    remainingSec: getRemainingSec(state, tickNow),
    wasInterrupted,
    handleTouchStart,
    handleTapZoneLayout,
    setDuration,
    reset,
    retry,
    retry30s,
  };
}
