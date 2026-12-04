import { useCallback, useEffect, useState } from 'react';
import { BackHandler, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useActivePets } from '@/db/hooks/useActivePets';
import { createSrrRecord } from '@/db/repositories/srrRepo';
import { useAppPrefsStore } from '@/stores/useAppPrefsStore';
import { tokens } from '@/theme/tokens';
import { DURATION_OPTIONS, multiplierOf } from './bpm';
import { cancelHapticPatterns } from './hapticPatterns';
import {
  MeasureResultSheet,
  type MeasureResultSavePayload,
} from './MeasureResultSheet';
import { useMeasureSession } from './useMeasureSession';

export function MeasureScreen() {
  const { t } = useTranslation();
  const { pets, isLoaded, error } = useActivePets();
  const activePetId = useAppPrefsStore((s) => s.activePetId);
  const displayName = useAppPrefsStore((s) => s.displayName);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);

  const activePet = pets.find((p) => p.id === activePetId) ?? pets[0] ?? null;

  useEffect(() => {
    if (!isLoaded || error) {
      return;
    }
    if (!activePet) {
      router.replace('/onboarding');
      return;
    }
    if (activePet.isMemorial) {
      router.replace('/(tabs)');
    }
  }, [activePet, error, isLoaded]);

  const {
    state,
    progress,
    remainingSec,
    wasInterrupted,
    handleTouchStart,
    handleTapZoneLayout,
    setDuration,
    reset,
    retry,
    retry30s,
  } = useMeasureSession();

  const handleClose = useCallback(() => {
    if (state.status === 'done') {
      setConfirmingDiscard(true);
      return;
    }
    cancelHapticPatterns();
    router.back();
  }, [state.status]);

  const handleConfirmDiscard = useCallback(() => {
    cancelHapticPatterns();
    setConfirmingDiscard(false);
    router.back();
  }, []);

  const handleRetry = useCallback(() => {
    setConfirmingDiscard(false);
    retry();
  }, [retry]);

  const handleRetry30s = useCallback(() => {
    setConfirmingDiscard(false);
    retry30s();
  }, [retry30s]);

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      handleClose();
      return true;
    });
    return () => {
      sub.remove();
    };
  }, [handleClose]);

  const handleSave = (payload: MeasureResultSavePayload) => {
    if (!activePet || activePet.isMemorial || state.status !== 'done') {
      return;
    }
    cancelHapticPatterns();
    createSrrRecord({
      petId: activePet.id,
      bpm: state.bpm,
      durationSec: state.duration,
      tapCount: state.count,
      source: 'tap',
      contextTags: payload.contextTags,
      memo: payload.memo,
      measuredByName: displayName || null,
    });
    router.back();
  };

  const count = state.status === 'idle' ? 0 : state.count;
  const progressWidthPct = `${Math.round(progress * 100)}%` as const;

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar hidden />

      <View style={styles.topBar}>
        <Pressable
          accessibilityRole="button"
          onPress={handleClose}
          style={styles.closeButton}
        >
          <Text style={styles.closeText}>{t('measure.close')}</Text>
        </Pressable>

        {state.status !== 'done' ? (
          <View style={styles.durationGroup}>
            {DURATION_OPTIONS.map((option) => {
              const selected = state.duration === option;
              return (
                <Pressable
                  key={option}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  onPress={() => setDuration(option)}
                  style={[
                    styles.durationButton,
                    selected && styles.durationButtonActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.durationText,
                      selected && styles.durationTextActive,
                    ]}
                  >
                    {t('measure.durationOption', {
                      sec: option,
                      mult: multiplierOf(option),
                    })}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        ) : (
          <View />
        )}
      </View>

      {state.status === 'done' && confirmingDiscard ? (
        <View style={styles.discardBanner}>
          <View style={styles.discardCopy}>
            <Text style={styles.discardTitle}>{t('measure.discardTitle')}</Text>
            <Text style={styles.discardMessage}>
              {t('measure.discardMessage')}
            </Text>
          </View>
          <View style={styles.discardActions}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setConfirmingDiscard(false)}
              style={styles.keepButton}
            >
              <Text style={styles.keepText}>{t('measure.keepEditing')}</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={handleConfirmDiscard}
              style={styles.discardConfirmButton}
            >
              <Text style={styles.discardConfirmText}>
                {t('measure.discardConfirm')}
              </Text>
            </Pressable>
          </View>
        </View>
      ) : null}

      {state.status === 'done' ? (
        <MeasureResultSheet
          bpm={state.bpm}
          taps={state.count}
          duration={state.duration}
          thresholdBpm={activePet?.alertThresholdBpm ?? 30}
          onSave={handleSave}
          onRetry={handleRetry}
          onRetry30s={handleRetry30s}
        />
      ) : (
        <>
          <View
            style={styles.tapZone}
            onLayout={handleTapZoneLayout}
            onTouchStart={handleTouchStart}
            accessible
            accessibilityRole="button"
            accessibilityLabel={t('measure.tapAreaLabel', { count })}
          >
            <View style={styles.centerContent} pointerEvents="none">
              <Text style={styles.counter}>{count}</Text>

              <View style={styles.progressTrack}>
                <View
                  style={[styles.progressFill, { width: progressWidthPct }]}
                />
              </View>

              <Text style={styles.timerText}>
                {state.status === 'idle'
                  ? t('measure.tapReady')
                  : t('measure.remainingSeconds', { sec: remainingSec })}
              </Text>

              {state.status === 'idle' ? (
                <Text style={styles.breathHint}>
                  {wasInterrupted
                    ? t('measure.interruptedHint')
                    : t('measure.breathHint')}
                </Text>
              ) : null}
            </View>
          </View>

          <View style={styles.bottomBar}>
            <Pressable
              accessibilityRole="button"
              onPress={reset}
              style={styles.resetButton}
            >
              <Text style={styles.resetText}>{t('measure.reset')}</Text>
            </Pressable>
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: tokens.measure.bg,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: tokens.spacing.lg,
    paddingVertical: tokens.spacing.sm,
    backgroundColor: tokens.measure.bg,
  },
  closeButton: {
    minWidth: tokens.touchTarget.min,
    minHeight: tokens.touchTarget.min,
    justifyContent: 'center',
    alignItems: 'flex-start',
    paddingRight: tokens.spacing.sm,
  },
  closeText: {
    color: tokens.measure.secondary,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  durationGroup: {
    flexDirection: 'row',
    gap: tokens.spacing.xs,
  },
  durationButton: {
    minHeight: tokens.touchTarget.min,
    paddingHorizontal: tokens.spacing.md,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.measure.progressTrack,
    justifyContent: 'center',
    alignItems: 'center',
  },
  durationButtonActive: {
    backgroundColor: tokens.measure.toggleActiveBg,
    borderColor: tokens.measure.toggleBorder,
  },
  durationText: {
    color: tokens.measure.hint,
    fontSize: tokens.typography.xs,
    fontWeight: '600',
  },
  durationTextActive: {
    color: tokens.measure.counter,
  },
  discardBanner: {
    marginHorizontal: tokens.spacing.lg,
    marginTop: tokens.spacing.xs,
    padding: tokens.spacing.md,
    backgroundColor: tokens.measure.secondaryCtaBg,
    borderColor: tokens.measure.secondaryCtaBorder,
    borderWidth: 1,
    borderRadius: tokens.radius.lg,
    gap: tokens.spacing.sm,
  },
  discardCopy: {
    gap: 2,
  },
  discardTitle: {
    color: tokens.measure.counter,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  discardMessage: {
    color: tokens.measure.secondary,
    fontSize: tokens.typography.xs,
  },
  discardActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: tokens.spacing.sm,
  },
  keepButton: {
    minHeight: tokens.touchTarget.min,
    paddingHorizontal: tokens.spacing.md,
    borderRadius: tokens.radius.md,
    borderWidth: 1,
    borderColor: tokens.measure.secondaryCtaBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  keepText: {
    color: tokens.measure.counter,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  discardConfirmButton: {
    minHeight: tokens.touchTarget.min,
    paddingHorizontal: tokens.spacing.md,
    borderRadius: tokens.radius.md,
    backgroundColor: tokens.measure.aboveBg,
    borderWidth: 1,
    borderColor: tokens.measure.aboveBorder,
    justifyContent: 'center',
    alignItems: 'center',
  },
  discardConfirmText: {
    color: tokens.measure.aboveText,
    fontSize: tokens.typography.sm,
    fontWeight: '600',
  },
  tapZone: {
    flex: 1,
    backgroundColor: tokens.measure.bg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerContent: {
    width: '100%',
    alignItems: 'center',
    gap: tokens.spacing.lg,
    paddingHorizontal: tokens.spacing.xl,
  },
  counter: {
    color: tokens.measure.counter,
    fontSize: tokens.typography.measureCounter,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  progressTrack: {
    width: '72%',
    height: 4,
    backgroundColor: tokens.measure.progressTrack,
    borderRadius: tokens.radius.pill,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: tokens.measure.progressFill,
    borderRadius: tokens.radius.pill,
  },
  timerText: {
    color: tokens.measure.secondary,
    fontSize: tokens.typography.md,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  breathHint: {
    color: tokens.measure.hint,
    fontSize: tokens.typography.sm,
    textAlign: 'center',
    marginTop: tokens.spacing.sm,
  },
  bottomBar: {
    paddingHorizontal: tokens.spacing.xl,
    paddingBottom: tokens.spacing.md,
    alignItems: 'center',
    backgroundColor: tokens.measure.bg,
  },
  resetButton: {
    minHeight: tokens.touchTarget.min,
    minWidth: 120,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: tokens.spacing.xl,
  },
  resetText: {
    color: tokens.measure.resetText,
    fontSize: tokens.typography.md,
    fontWeight: '600',
  },
});
