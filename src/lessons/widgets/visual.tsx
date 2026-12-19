/**
 * Picture-first explainers that replace line charts for younger players: things you can count
 * (cups of chai your note still buys) and things you can see fill up (jars of money, split into
 * what you put in and what it grew by).
 */
import { useEffect, useState } from 'react';
import { Animated, Text, View } from 'react-native';

import { Character } from '../../mascot/Character';
import { Card } from '../../ui/components';
import { colors, formatINR, radius, space, type } from '../../ui/theme';

const ITEM_EMOJI: Record<string, string> = { chai: '☕', samosa: '🥟', 'ice cream': '🍦', burger: '🍔' };

/**
 * Inflation as a shrinking basket: one note, and a row of the things it buys today. As the years
 * go by the price tag climbs and the things it can no longer buy melt away.
 */
export function ShrinkingBasket({ price, futurePrice, years, item, budget }: { price: number; futurePrice: number; years: number; item: string; budget: number }) {
  const emoji = ITEM_EMOJI[item] ?? '🛍️';
  const today = Math.max(1, Math.floor(budget / price));
  const nowBuys = budget / futurePrice;
  const melt = Math.min(1, years / 40);

  return (
    <Card style={{ gap: space(1.5) }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ alignItems: 'center', gap: 2 }}>
          <View style={{ backgroundColor: '#E8F5E9', borderColor: '#2E7D32', borderWidth: 2, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 6, transform: [{ rotate: '-3deg' }] }}>
            <Text style={[type.bodyBold, { color: '#2E7D32' }]}>₹{budget}</Text>
          </View>
          <Text style={type.tiny}>your note</Text>
        </View>
        <Text style={[type.title, { color: colors.inkSoft }]}>→</Text>
        <View style={{ alignItems: 'center', gap: 2 }}>
          <View style={{ backgroundColor: colors.surface, borderColor: colors.melt, borderWidth: 2, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 }}>
            <Text style={[type.bodyBold, { color: colors.meltDark }]}>
              {emoji} ₹{Math.round(futurePrice)}
            </Text>
          </View>
          <Text style={type.tiny}>{years === 0 ? 'price today' : `price in ${years} yrs`}</Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 6 }} accessibilityLabel={`₹${budget} buys ${nowBuys >= 1 ? Math.floor(nowBuys) : 'less than one'} ${item} instead of ${today}`}>
        {Array.from({ length: today }, (_, i) => {
          // Each slot: still yours (full), partly gone, or melted away.
          const left = Math.max(0, Math.min(1, nowBuys - i));
          return (
            <View key={i} style={{ width: 48, height: 56, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', backgroundColor: left > 0.99 ? colors.kipLight : left > 0 ? '#FFF4D6' : colors.meltLight, borderWidth: 2, borderColor: left > 0.99 ? colors.kip : left > 0 ? colors.shell : colors.melt }}>
              <Text style={{ fontSize: 30, opacity: 0.15 + 0.85 * left, transform: [{ scale: 0.6 + 0.4 * left }] }}>{left > 0 ? emoji : '🫠'}</Text>
            </View>
          );
        })}
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space(1) }}>
        <View style={{ opacity: 0.3 + 0.7 * melt }}>
          <Character name="melt" size={44 + 20 * melt} animate={false} />
        </View>
        <Text style={[type.bodyBold, { flex: 1 }]}>
          {years === 0
            ? `Today ₹${budget} buys ${today} ${item}.`
            : nowBuys >= 1
              ? `Same ₹${budget}, only ${Math.floor(nowBuys)} ${item}. The Melt ate ${today - Math.floor(nowBuys)}!`
              : `Same ₹${budget} can’t even buy one ${item} now!`}
        </Text>
      </View>
    </Card>
  );
}

export interface Jar {
  label: string;
  /** Kip's jar gets his colour; the other side gets a neutral one. */
  kip?: boolean;
  value: number;
  /** How much of `value` the saver put in themselves (the rest is growth). */
  putIn: number;
}

/**
 * Two jars of money side by side. Each fills from the bottom with what was put in (plain), then
 * what it grew by (gold). `scale` is the biggest value either jar reaches, so they fill up as the
 * slider moves.
 */
export function GrowthJars({ jars, scale, note }: { jars: [Jar, Jar]; scale: number; note?: string }) {
  const H = 150;
  const winner = jars[0].value === jars[1].value ? -1 : jars[0].value > jars[1].value ? 0 : 1;
  return (
    <Card style={{ gap: space(1) }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-around', alignItems: 'flex-end' }}>
        {jars.map((j, i) => (
          <JarView key={j.label} jar={j} height={H} scale={scale} winner={winner === i} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space(2) }}>
        <Legend color="#CBD5E1" label="You put in" />
        <Legend color={colors.coin} label="It grew by" />
      </View>
      {note ? <Text style={[type.small, { textAlign: 'center' }]}>{note}</Text> : null}
    </Card>
  );
}

function JarView({ jar, height, scale, winner }: { jar: Jar; height: number; scale: number; winner: boolean }) {
  const value = Math.max(0, jar.value);
  const putIn = Math.min(Math.max(0, jar.putIn), value);
  const grown = value - putIn;
  const [total] = useState(() => new Animated.Value(0));
  const [base] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const k = scale > 0 ? height / scale : 0;
    Animated.parallel([Animated.spring(total, { toValue: value * k, useNativeDriver: false, friction: 8 }), Animated.spring(base, { toValue: putIn * k, useNativeDriver: false, friction: 8 })]).start();
  }, [value, putIn, scale, height, total, base]);
  const edge = jar.kip ? colors.kip : colors.inkMuted;

  return (
    <View style={{ alignItems: 'center', gap: 4, width: '44%' }} accessible accessibilityLabel={`${jar.label}: ${formatINR(value)}. Put in ${formatINR(putIn)}, grew by ${formatINR(grown)}.`}>
      <Text style={[type.bodyBold, { color: colors.ink }]}>
        {formatINR(value)} {winner ? '👑' : ''}
      </Text>
      <Text style={[type.tiny, { color: colors.shellDark, fontWeight: '800' }]}>{grown > 0 ? `+${formatINR(grown)} growth` : 'no growth'}</Text>
      <View style={{ width: 86, height: height + 8, borderWidth: 3, borderTopWidth: 0, borderColor: edge, borderBottomLeftRadius: 22, borderBottomRightRadius: 22, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: 'rgba(255,255,255,0.7)' }}>
        <Animated.View style={{ height: total, backgroundColor: colors.coin, justifyContent: 'flex-end' }}>
          <Animated.View style={{ height: base, backgroundColor: '#CBD5E1' }} />
        </Animated.View>
      </View>
      <View style={{ width: 98, height: 8, borderRadius: 4, backgroundColor: edge, marginTop: -6 }} />
      <Text style={[type.small, { fontWeight: '800', textAlign: 'center', color: jar.kip ? colors.kipDark : colors.ink }]} numberOfLines={2}>
        {jar.label}
      </Text>
    </View>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <View style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: color }} />
      <Text style={type.tiny}>{label}</Text>
    </View>
  );
}
