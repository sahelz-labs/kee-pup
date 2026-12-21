import React from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { Bell, Calendar, Sparkles } from 'lucide-react-native';
import { scheduleLocalReminder } from '../services/native';
import type { ThemePalette } from '../theme';
import type { SpecialOccasion } from '../types';
import { daysUntilMonthDay } from './DashboardTab';

interface Props {
  palette: ThemePalette;
  occasions: SpecialOccasion[];
  onOpenComposer: (occ: SpecialOccasion) => void;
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
        onNotice('Notification scheduled! It will appear in 3 seconds.', 'ok');
      } else {
        onNotice('Please enable Notifications permission in Android Settings.', 'err');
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
            Offline Local Notifications
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 12 }}>
            Your occasions are scheduled locally on Android.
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
              Draft AI Wish &amp; Send ({occ.preferredChannel.toUpperCase()})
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
    </ScrollView>
  );
};
