import React, { useRef, useState } from 'react';
import {
  Dimensions,
  FlatList,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { Bell, Camera, HeartHandshake, Sparkles } from 'lucide-react-native';
import type { ThemePalette } from '../theme';

const { width } = Dimensions.get('window');

const SLIDES = [
  {
    id: '1',
    tag: 'STAY CLOSE',
    title: 'Never Forget a Birthday or Client',
    body: 'Keep your friends and family in one list, and your customers in another—so you never mix them up.',
    icon: HeartHandshake,
  },
  {
    id: '2',
    tag: 'SAVE IN SECONDS',
    title: 'Add People Effortlessly',
    body: 'Import contacts straight from your phone, snap a photo of a written list, or just type a quick note.',
    icon: Camera,
  },
  {
    id: '3',
    tag: 'TIMELY WISHES',
    title: 'Get Reminded & Send in One Tap',
    body: 'Get notified ahead of every big day and send a warm WhatsApp, text, or email without starting from scratch.',
    icon: Bell,
  },
];

interface Props {
  palette: ThemePalette;
  onFinish: () => void;
}

export const OnboardingCarousel: React.FC<Props> = ({ palette, onFinish }) => {
  const listRef = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);

  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.round(e.nativeEvent.contentOffset.x / width);
    if (next !== index) setIndex(next);
  };

  const handleNext = () => {
    if (index < SLIDES.length - 1) {
      listRef.current?.scrollToIndex({ index: index + 1, animated: true });
    } else {
      onFinish();
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: palette.bg }]}>
      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          <Image
            source={require('../../assets/icon.png')}
            style={{ width: 28, height: 28, borderRadius: 8 }}
            resizeMode="cover"
          />
          <Text style={{ color: palette.tealText, fontSize: 13, fontWeight: '800', letterSpacing: 0.8 }}>
            KEE PUP
          </Text>
        </View>
        <TouchableOpacity onPress={onFinish} hitSlop={12}>
          <Text style={{ color: palette.textMuted, fontSize: 14, fontWeight: '600' }}>Skip</Text>
        </TouchableOpacity>
      </View>

      <FlatList
        ref={listRef}
        data={SLIDES}
        keyExtractor={(item) => item.id}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        renderItem={({ item }) => {
          const Icon = item.icon;
          return (
            <View style={[styles.slide, { width }]}>
              <View
                style={[
                  styles.iconCircle,
                  { backgroundColor: palette.tealSoft, borderColor: palette.cardBorder },
                ]}
              >
                <Icon size={46} color={palette.teal} />
              </View>
              <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '800', letterSpacing: 1.2 }}>
                {item.tag}
              </Text>
              <Text style={[styles.title, { color: palette.text }]}>{item.title}</Text>
              <Text style={[styles.body, { color: palette.textMuted }]}>{item.body}</Text>
            </View>
          );
        }}
      />

      <View style={styles.footer}>
        <View style={styles.dots}>
          {SLIDES.map((s, i) => (
            <View
              key={s.id}
              style={[
                styles.dot,
                {
                  width: i === index ? 24 : 8,
                  backgroundColor: i === index ? palette.teal : palette.cardBorder,
                },
              ]}
            />
          ))}
        </View>

        <TouchableOpacity
          activeOpacity={0.82}
          onPress={handleNext}
          style={[styles.cta, { backgroundColor: palette.teal }]}
        >
          <Text style={styles.ctaText}>
            {index === SLIDES.length - 1 ? 'Get Started' : 'Continue'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'space-between', paddingVertical: 20 },
  topRow: {
    paddingHorizontal: 24,
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  slide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 14,
  },
  iconCircle: {
    width: 108,
    height: 108,
    borderRadius: 34,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  title: { fontSize: 26, fontWeight: '800', textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 22, textAlign: 'center' },
  footer: { paddingHorizontal: 24, paddingBottom: 16, gap: 20 },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 8 },
  dot: { height: 8, borderRadius: 4 },
  cta: {
    borderRadius: 16,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  ctaText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
