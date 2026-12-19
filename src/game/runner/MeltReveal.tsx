/**
 * First run's opening shot: the camera whips 180° round from Kip's road to what's behind him,
 * The Melt (inflation) chasing and gobbling coins, then whips back and the run begins.
 * A tap skips it. Reduced motion: a plain fade instead of the turn.
 */
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';

import { playSfx } from '../../audio/sound';
import { BACKGROUNDS, PROPS } from '../../art';
import { ANIMS } from '../../art/anims';
import { AnimatedSprite } from '../../mascot/Character';
import { colors, radius, type } from '../../ui/theme';

const TURN_MS = 650;
const HOLD_MS = 3000;

/** 0 = looking ahead (the road), 1 = looking back (The Melt). Drives both faces of the turn. */
export function useMeltReveal(enabled: boolean, onDone: () => void) {
  const turn = useSharedValue(0);
  const reduce = useReducedMotion();
  const [active, setActive] = useState(enabled);
  const finish = () => {
    setActive(false);
    onDone();
  };
  useEffect(() => {
    if (!enabled) return;
    const ease = Easing.inOut(Easing.cubic);
    const ms = reduce ? 250 : TURN_MS;
    turn.set(
      withSequence(
        withDelay(500, withTiming(1, { duration: ms, easing: ease })),
        withDelay(
          HOLD_MS,
          withTiming(0, { duration: ms, easing: ease }, (ok) => ok && runOnJS(finish)()),
        ),
      ),
    );
    const id = setTimeout(() => playSfx('melt', 0.7), 500 + ms * 0.6);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);
  const skip = () => {
    turn.set(withTiming(0, { duration: 200 }, (ok) => ok && runOnJS(finish)()));
  };
  return { turn, active, skip, reduce };
}

/** The road side of the turn: wraps the game canvas. */
export function useRoadFace(turn: SharedValue<number>, reduce: boolean) {
  return useAnimatedStyle(() => {
    const t = turn.get();
    if (reduce) return { opacity: 1 - t };
    return {
      transform: [{ perspective: 900 }, { rotateY: `${Math.min(t * 2, 1) * 90}deg` }],
      opacity: t < 0.5 ? 1 : 0,
    };
  });
}

export function MeltRevealFace({ turn, reduce, onSkip, name }: { turn: SharedValue<number>; reduce: boolean; onSkip: () => void; name: string }) {
  const face = useAnimatedStyle(() => {
    const t = turn.get();
    if (reduce) return { opacity: t };
    return {
      transform: [{ perspective: 900 }, { rotateY: `${-90 + Math.max(t * 2 - 1, 0) * 90}deg` }],
      opacity: t > 0.5 ? 1 : 0,
    };
  });
  // The Melt lunges toward the camera, and the coins in front of it shrink away.
  const lunge = useSharedValue(0);
  useEffect(() => {
    lunge.set(withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true));
  }, [lunge]);
  const meltStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + 0.12 * lunge.get() }, { translateY: -6 * lunge.get() }],
  }));
  const coinStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 - 0.55 * lunge.get() }],
    opacity: 1 - 0.6 * lunge.get(),
  }));
  const w = 250;

  return (
    <Animated.View style={[StyleSheet.absoluteFill, face]} pointerEvents="box-none">
      <Pressable
        style={StyleSheet.absoluteFill}
        onPress={onSkip}
        accessibilityRole="button"
        accessibilityLabel={`The Melt is chasing Kip. The Melt is inflation: it shrinks coins left idle. Tap to start running, ${name}.`}>
        <Image source={BACKGROUNDS.moneyTown} style={StyleSheet.absoluteFill} contentFit="cover" accessible={false} />
        <View
          style={[
            StyleSheet.absoluteFill,
            {
              backgroundImage: 'linear-gradient(180deg, rgba(91,33,182,0.25) 0%, rgba(30,42,58,0.7) 100%)',
            },
          ]}
        />
        <View style={styles.road} />
        <View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: '16%',
            alignItems: 'center',
          }}>
          <Animated.View style={meltStyle}>
            <AnimatedSprite anim={ANIMS.meltChase} width={w} height={w / ANIMS.meltChase.aspect} label="The Melt" />
          </Animated.View>
          <View style={{ flexDirection: 'row', gap: 26, marginTop: -8 }}>
            {[0, 1, 2].map((i) => (
              <Animated.View key={i} style={coinStyle}>
                <Image source={PROPS.coin} style={{ width: 30, height: 30 }} contentFit="contain" accessible={false} />
              </Animated.View>
            ))}
          </View>
        </View>
        <View style={styles.caption}>
          <Text style={[type.tiny, { color: colors.melt, fontWeight: '900', letterSpacing: 1 }]}>⚠️ BEHIND YOU</Text>
          <Text style={[type.h2, { color: '#fff', textAlign: 'center' }]}>That’s The Melt: inflation.</Text>
          <Text style={[type.body, { color: 'rgba(255,255,255,0.92)', textAlign: 'center' }]}>It shrinks coins you leave idle. Bank them before it catches us!</Text>
        </View>
        <View style={styles.kipLine}>
          <Text style={[type.bodyBold, { color: colors.ink }]}>🐢 Coach {name}, help me outrun it!</Text>
        </View>
        <Text
          style={[
            type.tiny,
            {
              position: 'absolute',
              bottom: 16,
              alignSelf: 'center',
              color: 'rgba(255,255,255,0.8)',
            },
          ]}>
          Tap to skip
        </Text>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  road: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '30%',
    backgroundImage: 'linear-gradient(180deg, #D9B98A 0%, #F2DDB6 100%)',
  },
  caption: {
    position: 'absolute',
    top: '12%',
    left: 20,
    right: 20,
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(30,42,58,0.72)',
    borderRadius: radius.lg,
    padding: 14,
  },
  kipLine: {
    position: 'absolute',
    bottom: 44,
    alignSelf: 'center',
    backgroundColor: '#fff',
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
});
