import { useCallback, useEffect } from 'react';
import {
  Alert,
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useActivePets } from '@/db/hooks/useActivePets';
import { createSrrRecord } from '@/db/repositories/srrRepo';
import { useAppPrefsStore } from '@/stores/useAppPrefsStore';
import { tokens } from '@/theme/tokens';
import { DURATION_OPTIONS, multiplierOf } from './bpm';
import {
  MeasureResultSheet,
  type MeasureResultSavePayload,
} from './MeasureResultSheet';
import { useMeasureSession } from './useMeasureSession';

export function MeasureScreen() {
  const { t } = useTranslation();
  const { pets } = useActivePets();
  const activePetId = useAppPrefsStore((s) => s.activePetId);
  const displayName = useAppPrefsStore((s) => s.displayName);

  const activePet = pets.find((p) => p.id === activePetId) ?? pets[0] ?? null;

  const {
    state,
    progress,
    remainingSec,
    handleTouchStart,
    setDuration,
    reset,
    retry,
    retry30s,
  } = useMeasureSession();

  const handleClose = useCallback(() => {
    if (state.status === 'done') {
      Alert.alert(t('measure.discardTitle'), t('measure.discardMessage'), [
        { text: t('measure.keepEditing'), style: 'cancel' },
        {
          text: t('measure.discardConfirm'),
          style: 'destructive',
          onPress: () => router.back(),
        },
      ]);
      return;
    }
    router.back();
  }, [state.status, t]);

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
    if (!activePet || state.status !== 'done') {
      return;
    }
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

      {state.status === 'done' ? (
        <MeasureResultSheet
          bpm={state.bpm}
          taps={state.count}
          duration={state.duration}
          thresholdBpm={activePet?.alertThresholdBpm ?? 30}
          onSave={handleSave}
          onRetry={retry}
          onRetry30s={retry30s}
        />
      ) : (
        <>
          <View style={styles.deadZoneOuter}>
            <View
              style={styles.tapZoneInner}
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
                    {t('measure.breathHint')}
                  </Text>
                ) : null}
              </View>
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
  deadZoneOuter: {
    flex: 1,
    backgroundColor: tokens.measure.bg,
    paddingHorizontal: tokens.touchTarget.measureDeadZone,
  },
  tapZoneInner: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  centerContent: {
    width: '100%',
    alignItems: 'center',
    gap: tokens.spacing.lg,
    paddingHorizontal: tokens.spacing.lg,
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
