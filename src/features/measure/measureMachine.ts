import { calcBpm, type DurationSec } from './bpm';

export const TAP_GATE_MS = 300;
export const EDGE_DEAD_ZONE_DP = 16;

export type MeasureState =
  | { status: 'idle'; duration: DurationSec }
  | {
      status: 'running';
      duration: DurationSec;
      count: number;
      startedAt: number;
      lastTapAt: number;
    }
  | { status: 'done'; duration: DurationSec; count: number; bpm: number };

export type MeasureEvent =
  | { type: 'TAP'; now: number }
  | { type: 'TICK'; now: number }
  | { type: 'RESET' }
  | { type: 'SET_DURATION'; duration: DurationSec }
  | { type: 'APP_INACTIVE' }
  | { type: 'RETRY' }
  | { type: 'RETRY_30S' };

export type MeasureEffect = 'none' | 'tap-haptic' | 'done-haptic';

export interface TransitionResult {
  state: MeasureState;
  effect: MeasureEffect;
}

export function createInitialState(duration: DurationSec = 30): MeasureState {
  return { status: 'idle', duration };
}

export function transition(
  state: MeasureState,
  event: MeasureEvent,
): TransitionResult {
  switch (state.status) {
    case 'idle': {
      switch (event.type) {
        case 'TAP':
          return {
            state: {
              status: 'running',
              duration: state.duration,
              count: 1,
              startedAt: event.now,
              lastTapAt: event.now,
            },
            effect: 'tap-haptic',
          };
        case 'SET_DURATION':
          return {
            state: { status: 'idle', duration: event.duration },
            effect: 'none',
          };
        case 'RETRY_30S':
          return {
            state: { status: 'idle', duration: 30 },
            effect: 'none',
          };
        case 'TICK':
        case 'RESET':
        case 'APP_INACTIVE':
        case 'RETRY':
          return { state, effect: 'none' };
      }
    }

    case 'running': {
      switch (event.type) {
        case 'TAP': {
          const elapsed = event.now - state.startedAt;
          if (elapsed >= state.duration * 1000) {
            return {
              state: {
                status: 'done',
                duration: state.duration,
                count: state.count,
                bpm: calcBpm(state.count, state.duration),
              },
              effect: 'done-haptic',
            };
          }
          if (event.now - state.lastTapAt < TAP_GATE_MS) {
            return { state, effect: 'none' };
          }
          return {
            state: {
              ...state,
              count: state.count + 1,
              lastTapAt: event.now,
            },
            effect: 'tap-haptic',
          };
        }
        case 'TICK': {
          const elapsed = event.now - state.startedAt;
          if (elapsed >= state.duration * 1000) {
            return {
              state: {
                status: 'done',
                duration: state.duration,
                count: state.count,
                bpm: calcBpm(state.count, state.duration),
              },
              effect: 'done-haptic',
            };
          }
          return { state, effect: 'none' };
        }
        case 'RESET':
        case 'APP_INACTIVE':
        case 'RETRY':
          return {
            state: { status: 'idle', duration: state.duration },
            effect: 'none',
          };
        case 'SET_DURATION':
          return {
            state: { status: 'idle', duration: event.duration },
            effect: 'none',
          };
        case 'RETRY_30S':
          return {
            state: { status: 'idle', duration: 30 },
            effect: 'none',
          };
      }
    }

    case 'done': {
      switch (event.type) {
        case 'APP_INACTIVE':
        case 'TAP':
        case 'TICK':
          return { state, effect: 'none' };
        case 'RETRY':
        case 'RESET':
          return {
            state: { status: 'idle', duration: state.duration },
            effect: 'none',
          };
        case 'RETRY_30S':
          return {
            state: { status: 'idle', duration: 30 },
            effect: 'none',
          };
        case 'SET_DURATION':
          return {
            state: { status: 'idle', duration: event.duration },
            effect: 'none',
          };
      }
    }
  }
}

export function getElapsedMs(state: MeasureState, now: number): number {
  if (state.status === 'idle') return 0;
  if (state.status === 'done') return state.duration * 1000;
  return Math.max(0, now - state.startedAt);
}

export function getProgress(state: MeasureState, now: number): number {
  if (state.status === 'idle') return 0;
  if (state.status === 'done') return 1;
  const totalMs = state.duration * 1000;
  return Math.min(1, Math.max(0, (now - state.startedAt) / totalMs));
}

export function getRemainingSec(state: MeasureState, now: number): number {
  if (state.status === 'idle') return state.duration;
  if (state.status === 'done') return 0;
  const remainingMs = Math.max(0, state.duration * 1000 - (now - state.startedAt));
  return Math.ceil(remainingMs / 1000);
}

export function isWithinDeadZone(
  pageX: number,
  screenWidth: number,
  deadZone: number = EDGE_DEAD_ZONE_DP,
): boolean {
  if (screenWidth <= deadZone * 2) {
    return false;
  }
  return pageX < deadZone || pageX > screenWidth - deadZone;
}
