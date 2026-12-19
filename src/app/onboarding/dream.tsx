/**
 * Onboarding 3/3 — our dream: one tap on a goal, then straight to Home. The price and target age
 * start from sensible defaults and can be changed any time in the plan.
 */
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Character } from '@/mascot/Character';
import { OnboardingFrame } from '@/onboarding/OnboardingFrame';
import { useGame } from '@/state/game';
import { Button } from '@/ui/components';
import { GOALS } from '@/ui/FutureYou';
import { TapHint } from '@/ui/TapHint';
import { colors, radius, space, type } from '@/ui/theme';

export default function Dream() {
  const profile = useGame((s) => s.profile);
  const setProfile = useGame((s) => s.setProfile);
  const grantStarterCards = useGame((s) => s.grantStarterCards);
  const completeOnboarding = useGame((s) => s.completeOnboarding);
  const [busy, setBusy] = useState(false);

  const start = () => {
    if (busy) return;
    setBusy(true);
    grantStarterCards();
    completeOnboarding(); // the protected route switches to the main app
  };

  return (
    <OnboardingFrame
      step={3}
      footer={
        <TapHint show={!!profile.goal && !busy}>
          <Button testID="dream-continue" title="Let’s go! 🐢" disabled={!profile.goal} onPress={start} />
        </TapHint>
      }>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(1.5) }}>
        <Character name="kip" pose="full" size={92} />
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={type.title}>Nice running, Coach {profile.name}!</Text>
          <Text style={type.body}>What are we saving up for? Pick one.</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space(1.5) }}>
        {GOALS.map((g, i) => {
          const active = profile.goal === g.id;
          return (
            <TapHint key={g.id} show={!profile.goal && i === 0} style={{ width: '47.5%' }} at={{ right: -10, bottom: -24 }}>
              <Pressable testID={`goal-${g.id}`} onPress={() => setProfile({ goal: g.id, goalPrice: g.price })} accessibilityRole="radio" accessibilityState={{ selected: active }} accessibilityLabel={g.label}>
                <View style={{ padding: space(2), borderRadius: radius.lg, borderWidth: 2.5, borderBottomWidth: 5, borderColor: active ? colors.kip : colors.line, backgroundColor: active ? colors.kipLight : colors.surface, alignItems: 'center', gap: 6 }}>
                  <Text style={{ fontSize: 36 }}>{g.emoji}</Text>
                  <Text style={type.bodyBold}>{g.label}</Text>
                </View>
              </Pressable>
            </TapHint>
          );
        })}
      </View>
      <Text style={[type.tiny, { textAlign: 'center' }]}>You can change the goal, its price and when you want it any time in your plan.</Text>
    </OnboardingFrame>
  );
}
