import {
  createInitialState,
  getProgress,
  getRemainingSec,
  isWithinDeadZone,
  TAP_GATE_MS,
  transition,
} from '../measureMachine';

describe('measureMachine state transitions & 300ms leading-edge gate', () => {
  it('starts timer on first tap and counts it as 1 breath', () => {
    const idle = createInitialState(30);
    const res = transition(idle, { type: 'TAP', now: 1000 });

    expect(res.effect).toBe('tap-haptic');
    expect(res.state).toEqual({
      status: 'running',
      duration: 30,
      count: 1,
      startedAt: 1000,
      lastTapAt: 1000,
    });
  });

  it('rejects taps within 299ms and accepts taps at >= 300ms (leading-edge gate)', () => {
    const s1 = transition(createInitialState(30), { type: 'TAP', now: 1000 }).state;

    // 299ms later -> rejected, no haptic
    const rejected = transition(s1, { type: 'TAP', now: 1299 });
    expect(rejected.effect).toBe('none');
    expect(rejected.state).toBe(s1);

    // Exactly 300ms later -> accepted
    const accepted = transition(rejected.state, { type: 'TAP', now: 1300 });
    expect(accepted.effect).toBe('tap-haptic');
    expect(accepted.state).toMatchObject({ status: 'running', count: 2, lastTapAt: 1300 });

    // 100ms after the newly accepted tap -> rejected relative to lastTapAt=1300
    const rejectedAgain = transition(accepted.state, { type: 'TAP', now: 1400 });
    expect(rejectedAgain.effect).toBe('none');
    expect(rejectedAgain.state).toMatchObject({ count: 2 });
    expect(TAP_GATE_MS).toBe(300);
  });

  it('transitions to done on TICK when elapsed >= duration and calculates BPM', () => {
    let state = transition(createInitialState(15), { type: 'TAP', now: 0 }).state;
    for (let t = 2500; t <= 12500; t += 2500) {
      state = transition(state, { type: 'TAP', now: t }).state;
    }
    expect(state).toMatchObject({ status: 'running', count: 6 });

    const beforeEnd = transition(state, { type: 'TICK', now: 14999 });
    expect(beforeEnd.effect).toBe('none');
    expect(beforeEnd.state.status).toBe('running');

    const atEnd = transition(beforeEnd.state, { type: 'TICK', now: 15000 });
    expect(atEnd.effect).toBe('done-haptic');
    expect(atEnd.state).toEqual({
      status: 'done',
      duration: 15,
      count: 6,
      bpm: 24,
    });
  });

  it('immediately transitions TAP at elapsed >= duration to done WITHOUT counting late breath', () => {
    let state = transition(createInitialState(15), { type: 'TAP', now: 1000 }).state;
    state = transition(state, { type: 'TAP', now: 5000 }).state;
    expect(state).toMatchObject({ count: 2 });

    const lateTap = transition(state, { type: 'TAP', now: 16000 });
    expect(lateTap.effect).toBe('done-haptic');
    expect(lateTap.state).toEqual({
      status: 'done',
      duration: 15,
      count: 2,
      bpm: 8,
    });
  });

  it('ignores extra taps and ticks once done', () => {
    const done = { status: 'done' as const, duration: 30 as const, count: 11, bpm: 22 };
    expect(transition(done, { type: 'TAP', now: 50000 })).toEqual({
      state: done,
      effect: 'none',
    });
    expect(transition(done, { type: 'TICK', now: 50000 })).toEqual({
      state: done,
      effect: 'none',
    });
  });

  it('resets running session on RESET, SET_DURATION, and APP_INACTIVE without saving', () => {
    const running = transition(createInitialState(30), { type: 'TAP', now: 1000 }).state;

    expect(transition(running, { type: 'RESET' })).toEqual({
      state: { status: 'idle', duration: 30 },
      effect: 'none',
    });
    expect(transition(running, { type: 'SET_DURATION', duration: 15 })).toEqual({
      state: { status: 'idle', duration: 15 },
      effect: 'none',
    });
    expect(transition(running, { type: 'APP_INACTIVE' })).toEqual({
      state: { status: 'idle', duration: 30 },
      effect: 'none',
    });
  });

  it('preserves done result on APP_INACTIVE and supports RETRY / RETRY_30S', () => {
    const done = { status: 'done' as const, duration: 15 as const, count: 9, bpm: 36 };

    expect(transition(done, { type: 'APP_INACTIVE' })).toEqual({
      state: done,
      effect: 'none',
    });
    expect(transition(done, { type: 'RETRY' })).toEqual({
      state: { status: 'idle', duration: 15 },
      effect: 'none',
    });
    expect(transition(done, { type: 'RETRY_30S' })).toEqual({
      state: { status: 'idle', duration: 30 },
      effect: 'none',
    });
  });

  it('computes progress, remaining seconds, and 16dp edge dead-zone accurately', () => {
    const idle = createInitialState(30);
    expect(getProgress(idle, 5000)).toBe(0);
    expect(getRemainingSec(idle, 5000)).toBe(30);

    const running = transition(idle, { type: 'TAP', now: 1000 }).state;
    expect(getProgress(running, 16000)).toBeCloseTo(0.5);
    expect(getRemainingSec(running, 16000)).toBe(15);

    expect(isWithinDeadZone(5, 390)).toBe(true);
    expect(isWithinDeadZone(15.9, 390)).toBe(true);
    expect(isWithinDeadZone(16, 390)).toBe(false);
    expect(isWithinDeadZone(374, 390)).toBe(false);
    expect(isWithinDeadZone(374.1, 390)).toBe(true);
  });
});
