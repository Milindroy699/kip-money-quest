/**
 * A pointing hand that taps on whatever it wraps, to show a new player what to press next.
 * Purely visual: it never takes the touch. Reduced motion: the hand stays still.
 */
import type { ReactNode } from 'react';
import { useEffect } from 'react';
import { Text, View, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

export function TapHint({ show, children, style, at = { right: '18%', bottom: -22 } }: { show: boolean; children: ReactNode; style?: ViewStyle; at?: ViewStyle }) {
  return (
    <View style={style}>
      {children}
      {show ? <Hand at={at} /> : null}
    </View>
  );
}

function Hand({ at }: { at: ViewStyle }) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduce) return;
    // Reach in, press, lift; pause; repeat.
    p.set(
      withRepeat(
        withSequence(
          withTiming(1, { duration: 380, easing: Easing.out(Easing.quad) }),
          withTiming(0.8, { duration: 120 }),
          withTiming(1, { duration: 120 }),
          withTiming(0, { duration: 380, easing: Easing.in(Easing.quad) }),
          withDelay(500, withTiming(0, { duration: 1 })),
        ),
        -1,
      ),
    );
  }, [p, reduce]);
  const hand = useAnimatedStyle(() => {
    const v = p.get();
    return {
      transform: [{ translateX: 14 * (1 - v) }, { translateY: 18 * (1 - v) }, { scale: v > 0.9 ? 0.9 + (1 - v) : 1 }],
      opacity: reduce ? 1 : 0.35 + 0.65 * v,
    };
  });
  const ring = useAnimatedStyle(() => {
    const v = p.get();
    const pressed = v > 0.85 ? (v - 0.85) / 0.15 : 0;
    return {
      opacity: pressed * 0.7,
      transform: [{ scale: 0.6 + 0.6 * pressed }],
    };
  });
  return (
    <View pointerEvents="none" style={[{ position: 'absolute', width: 56, height: 56 }, at]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Animated.View
        style={[
          {
            position: 'absolute',
            left: -4,
            top: -10,
            width: 34,
            height: 34,
            borderRadius: 17,
            borderWidth: 3,
            borderColor: '#fff',
            backgroundColor: 'rgba(255,255,255,0.35)',
          },
          ring,
        ]}
      />
      <Animated.View style={hand}>
        <Text
          style={{
            fontSize: 42,
            textShadowColor: 'rgba(0,0,0,0.35)',
            textShadowRadius: 6,
            textShadowOffset: { width: 0, height: 2 },
          }}>
          👆
        </Text>
      </Animated.View>
    </View>
  );
}
