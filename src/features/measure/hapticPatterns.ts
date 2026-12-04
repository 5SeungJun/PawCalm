import * as Haptics from 'expo-haptics';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

let patternEpoch = 0;

export function cancelHapticPatterns(): void {
  patternEpoch += 1;
}

export async function triggerTapHaptic(): Promise<void> {
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Haptics may be unavailable on simulators or when disabled in OS settings.
  }
}

export async function playDonePattern(): Promise<void> {
  const activeEpoch = ++patternEpoch;
  try {
    for (let i = 0; i < 3; i += 1) {
      if (activeEpoch !== patternEpoch) {
        return;
      }
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      if (i < 2) {
        await sleep(150);
      }
    }
  } catch {
    // Ignore haptic hardware errors.
  }
}
