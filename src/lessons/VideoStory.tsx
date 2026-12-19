/**
 * A lesson's story clip: plays inline with captions over the bottom, never blocks the lesson
 * (Skip any time), and offers Replay and Continue at the end.
 */
import { useEvent } from 'expo';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { VIDEOS } from '../art/videos';
import type { StepT } from '../content/schema';
import { Button } from '../ui/components';
import { colors, radius, space, type } from '../ui/theme';

type VideoStepT = Extract<StepT, { type: 'video' }>;

export function VideoStory({ step, onNext, bottomInset }: { step: VideoStepT; onNext: () => void; bottomInset: number }) {
  const player = useVideoPlayer(VIDEOS[step.video], (p) => {
    p.timeUpdateEventInterval = 0.25;
    p.play();
  });
  const [ended, setEnded] = useState(false);
  const { currentTime } = useEvent(player, 'timeUpdate', { currentTime: 0, currentLiveTimestamp: null, currentOffsetFromLive: null, bufferedPosition: 0 });
  useEffect(() => {
    const sub = player.addListener('playToEnd', () => setEnded(true));
    return () => sub.remove();
  }, [player]);

  const caption = [...step.captions].reverse().find((c) => currentTime >= c.at)?.text ?? step.captions[0].text;
  const skip = () => {
    player.pause();
    onNext();
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, padding: space(2), paddingBottom: 0, alignItems: 'center' }}>
        <View style={{ flex: 1, aspectRatio: 9 / 16, maxWidth: '100%', borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.ink }}>
          <VideoView player={player} style={{ flex: 1 }} contentFit="cover" nativeControls={false} allowsVideoFrameAnalysis={false} accessibilityLabel={`${step.title}. ${step.captions.map((c) => c.text).join(' ')}`} />
          <View style={{ position: 'absolute', left: 12, right: 12, bottom: 14, backgroundColor: 'rgba(30,42,58,0.78)', borderRadius: radius.md, paddingHorizontal: 12, paddingVertical: 10 }} accessibilityLiveRegion="polite">
            <Text style={[type.bodyBold, { color: '#fff', textAlign: 'center' }]}>{caption}</Text>
          </View>
          {!ended ? (
            <Pressable testID="video-skip" onPress={skip} hitSlop={10} accessibilityRole="button" accessibilityLabel="Skip the story" style={{ position: 'absolute', top: 12, right: 12, backgroundColor: 'rgba(30,42,58,0.6)', borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 6 }}>
              <Text style={[type.small, { color: '#fff', fontWeight: '800' }]}>Skip ⏭</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <View style={{ padding: space(2.5), paddingBottom: Math.max(bottomInset, space(2.5)), flexDirection: 'row', gap: space(1) }}>
        {ended ? (
          <View style={{ flex: 1 }}>
            <Button
              title="↻ Replay"
              variant="secondary"
              onPress={() => {
                setEnded(false);
                player.replay();
              }}
            />
          </View>
        ) : null}
        <View style={{ flex: 2 }}>
          <Button testID="video-next" title={ended ? 'Continue' : 'Watching…'} disabled={!ended} onPress={onNext} />
        </View>
      </View>
    </View>
  );
}
