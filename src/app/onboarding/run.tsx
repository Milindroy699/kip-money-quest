/**
 * Onboarding 2/3 — first run, straight in: the camera turns round to meet The Melt, then a
 * forgiving 45-second Inflation Chase that pauses on the first of each thing on the road to say
 * whether it's good or bad (skippable).
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { RunResult } from '@/game/runner/engine';
import { RunnerScene } from '@/game/runner/RunnerScene';
import { RunResults } from '@/game/runner/RunResults';
import { useGame, type Reward } from '@/state/game';
import { colors } from '@/ui/theme';

export default function FirstRun() {
  const [result, setResult] = useState<RunResult | null>(null);
  const [reward, setReward] = useState<Reward | null>(null);
  const completeRun = useGame((s) => s.completeRun);
  const name = useGame((s) => s.profile.name);
  const insets = useSafeAreaInsets();

  return (
    <View style={{ flex: 1, paddingTop: insets.top, backgroundColor: colors.cream }}>
      {result ? (
        <RunResults result={result} reward={reward ?? undefined} continueLabel="Next: pick our dream ▶" onContinue={() => router.push('/onboarding/dream')} />
      ) : (
        <RunnerScene
          mode="inflation"
          durationSec={45}
          seed={2026}
          tutorial
          intro
          walkthrough
          coachName={name}
          onFinish={(r) => {
            setReward(completeRun(r));
            setResult(r);
          }}
        />
      )}
    </View>
  );
}
