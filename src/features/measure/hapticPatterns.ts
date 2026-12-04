import * as Haptics from 'expo-haptics';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function triggerTapHaptic(): Promise<void> {
  try {
    await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    // Haptics may be unavailable on simulators or when disabled in OS settings.
  }
}

export async function playDonePattern(): Promise<void> {
  try {
    for (let i = 0; i < 3; i += 1) {
      await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
      if (i < 2) {
        await sleep(150);
      }
    }
  } catch {
    // Ignore haptic hardware errors.
  }
}
