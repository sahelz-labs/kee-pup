import React from 'react';
import { ScrollView, Share, Text, TouchableOpacity, View } from 'react-native';
import { Bell, Calendar, Share2, Sparkles } from 'lucide-react-native';
import { scheduleLocalReminder } from '../services/native';
import type { ThemePalette } from '../theme';
import type { SpecialOccasion } from '../types';
import { daysUntilMonthDay } from './DashboardTab';

export const OFFLINE_TEMPLATES = [
  {
    label: 'Warm Birthday',
    text: 'Happy Birthday, [Name]! Wishing you endless joy, vibrant health, and unforgettable memories in this new chapter.',
  },
  {
    label: 'Romantic Partner',
    text: 'Every single day with you feels like a gift, [Name]. Wishing you the happiest celebration filled with love.',
  },
  {
    label: 'Love & Affection',
    text: 'Just wanted to remind you how deeply appreciated you are, [Name]. You mean the world to me.',
  },
  {
    label: 'Wedding Day',
    text: 'Congratulations on your wedding, [Name]! May your marriage be blessed with lifelong laughter and harmony.',
  },
  {
    label: 'Anniversary',
    text: 'Happy Anniversary, [Name]! Celebrating another wonderful year filled with love, laughter, and shared wins.',
  },
  {
    label: 'Encouragement',
    text: 'Thinking of you today, [Name]. Wishing you strength, peace, and brighter days ahead — I am always in your corner.',
  },
  {
    label: 'Congratulations',
    text: 'Huge congratulations, [Name]! Your hard work and dedication truly paid off — so proud of this milestone!',
  },
  {
    label: 'Promotion',
    text: 'Congrats on the well-deserved promotion, [Name]! Excited to see everything you accomplish in this next chapter.',
  },
  {
    label: 'New Baby',
    text: 'Warmest welcome to your precious little one, [Name]! Wishing your growing family health and happiness.',
  },
  {
    label: 'Housewarming',
    text: 'Happy new home, [Name]! May your new space be filled with warmth, laughter, and wonderful memories.',
  },
  {
    label: 'Client Thank-You',
    text: 'Hi [Name], thank you for your continued trust and partnership. Wishing you and your team a stellar milestone!',
  },
  {
    label: 'Quick Check-In',
    text: 'Hey [Name]! Was just thinking about you and wanted to send a quick hello. Hope your week is going great!',
  },
];

interface Props {
  palette: ThemePalette;
  occasions: SpecialOccasion[];
  onOpenComposer: (occ: SpecialOccasion, presetText?: string) => void;
  onNotice: (msg: string, tone?: 'ok' | 'err') => void;
}

export const OccasionsTab: React.FC<Props> = ({
  palette,
  occasions,
  onOpenComposer,
  onNotice,
}) => {
  const sorted = [...occasions]
    .map((o) => ({ ...o, daysUntil: daysUntilMonthDay(o.monthDay) }))
    .sort((a, b) => a.daysUntil - b.daysUntil);

  const handleTestNotification = async () => {
    try {
      const ok = await scheduleLocalReminder(
        'Kee Pup Reminder Ready',
        'Local Android notifications are active even when you are offline!',
        3,
      );
      if (ok) {
        onNotice('Native Android notification scheduled! Appears in 3 seconds.', 'ok');
      } else {
        onNotice('Please allow Notifications in Android Settings for Kee Pup.', 'err');
      }
    } catch {
      onNotice('Unable to schedule local notification.', 'err');
    }
  };

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 16, paddingBottom: 28, gap: 12 }}
    >
      <View
        style={{
          backgroundColor: palette.card,
          borderColor: palette.cardBorder,
          borderWidth: 1,
          borderRadius: 18,
          padding: 15,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
        }}
      >
        <View style={{ flex: 1 }}>
          <Text style={{ color: palette.text, fontSize: 14, fontWeight: '800' }}>
            Native Android Notifications
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 12 }}>
            Reminders run natively on your phone — works 100% offline.
          </Text>
        </View>
        <TouchableOpacity
          onPress={handleTestNotification}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: palette.tealSoft,
            paddingHorizontal: 12,
            paddingVertical: 9,
            borderRadius: 11,
          }}
        >
          <Bell size={14} color={palette.teal} />
          <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '800' }}>Test</Text>
        </TouchableOpacity>
      </View>

      {sorted.map((occ) => (
        <View
          key={occ.id}
          style={{
            backgroundColor: palette.card,
            borderColor: occ.daysUntil <= 2 ? palette.teal : palette.cardBorder,
            borderWidth: occ.daysUntil <= 2 ? 1.5 : 1,
            borderRadius: 18,
            padding: 15,
            gap: 10,
          }}
        >
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flex: 1, paddingRight: 10 }}>
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>{occ.title}</Text>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                {occ.contactName} · {occ.category === 'business' ? 'Business' : 'Personal'} ·{' '}
                {occ.monthDay}
              </Text>
            </View>
            <View
              style={{
                backgroundColor: occ.daysUntil <= 2 ? palette.teal : palette.inputBg,
                paddingHorizontal: 10,
                paddingVertical: 5,
                borderRadius: 10,
              }}
            >
              <Text
                style={{
                  color: occ.daysUntil <= 2 ? '#fff' : palette.text,
                  fontSize: 11,
                  fontWeight: '800',
                }}
              >
                {occ.daysUntil === 0
                  ? 'Today'
                  : occ.daysUntil === 1
                    ? 'Tomorrow'
                    : `${occ.daysUntil}d`}
              </Text>
            </View>
          </View>

          <TouchableOpacity
            onPress={() => onOpenComposer(occ)}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              backgroundColor: palette.tealSoft,
              borderRadius: 12,
              paddingVertical: 10,
            }}
          >
            <Sparkles size={14} color={palette.teal} />
            <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '800' }}>
              Draft &amp; Send ({occ.preferredChannel.toUpperCase()} / Share)
            </Text>
          </TouchableOpacity>
        </View>
      ))}

      {sorted.length === 0 && (
        <View
          style={{
            backgroundColor: palette.card,
            borderColor: palette.cardBorder,
            borderWidth: 1,
            borderRadius: 18,
            padding: 24,
            alignItems: 'center',
            gap: 8,
          }}
        >
          <Calendar size={28} color={palette.teal} />
          <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
            No occasions tracked yet
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 12, textAlign: 'center' }}>
            Add a contact and Kee Pup automatically creates their birthday or milestone reminder.
          </Text>
        </View>
      )}

      {/* Offline Quick-Send Wish Templates */}
      <View
        style={{
          backgroundColor: palette.card,
          borderColor: palette.cardBorder,
          borderWidth: 1,
          borderRadius: 18,
          padding: 15,
          gap: 10,
          marginTop: 4,
        }}
      >
        <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '800', letterSpacing: 1 }}>
          OFFLINE WISH TEMPLATES (WORKS WITHOUT INTERNET)
        </Text>
        {OFFLINE_TEMPLATES.map((tpl) => (
          <View
            key={tpl.label}
            style={{
              backgroundColor: palette.inputBg,
              borderRadius: 12,
              padding: 12,
              gap: 8,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: palette.text, fontSize: 13, fontWeight: '800' }}>{tpl.label}</Text>
              <TouchableOpacity
                onPress={() => void Share.share({ message: tpl.text })}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
              >
                <Share2 size={13} color={palette.teal} />
                <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '700' }}>Share</Text>
              </TouchableOpacity>
            </View>
            <Text style={{ color: palette.textMuted, fontSize: 12, lineHeight: 17 }}>{tpl.text}</Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
};
