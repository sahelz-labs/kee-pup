import React, { useState } from 'react';
import { ActivityIndicator, ScrollView, Switch, Text, TouchableOpacity, View } from 'react-native';
import { Briefcase, Heart, Layers } from 'lucide-react-native';
import type { ThemePalette } from '../theme';
import type { CategoryMode } from '../types';

interface Props {
  palette: ThemePalette;
  displayName: string;
  onComplete: (opts: {
    categoryMode: CategoryMode;
    reminderDaysBefore: number;
    voiceBriefingEnabled: boolean;
  }) => Promise<void>;
}

export const SetupScreen: React.FC<Props> = ({ palette, displayName, onComplete }) => {
  const [categoryMode, setCategoryMode] = useState<'personal' | 'business' | 'both'>('both');
  const [reminderDays, setReminderDays] = useState(2);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [saving, setSaving] = useState(false);

  const handleFinish = async () => {
    setSaving(true);
    try {
      await onComplete({
        categoryMode,
        reminderDaysBefore: reminderDays,
        voiceBriefingEnabled: voiceEnabled,
      });
    } finally {
      setSaving(false);
    }
  };

  const modes: Array<{
    id: 'personal' | 'business' | 'both';
    title: string;
    desc: string;
    icon: typeof Heart;
  }> = [
    {
      id: 'personal',
      title: 'Personal Only',
      desc: 'Birthdays, anniversaries, family & close friends.',
      icon: Heart,
    },
    {
      id: 'business',
      title: 'Business Only',
      desc: 'VIP clients, partners & customer milestones.',
      icon: Briefcase,
    },
    {
      id: 'both',
      title: 'Both (Recommended)',
      desc: 'Keep personal & business lists cleanly separated.',
      icon: Layers,
    },
  ];

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: palette.bg }}
      contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 18 }}
    >
      <View style={{ gap: 6 }}>
        <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '800', letterSpacing: 1.4 }}>
          WORKSPACE SETUP
        </Text>
        <Text style={{ color: palette.text, fontSize: 23, fontWeight: '900' }}>
          Welcome, {displayName}!
        </Text>
        <Text style={{ color: palette.textMuted, fontSize: 13, lineHeight: 19 }}>
          Choose how you want to organize your relationships in Kee Pup. You can change this anytime in Settings.
        </Text>
      </View>

      <View style={{ gap: 10 }}>
        {modes.map((m) => {
          const Icon = m.icon;
          const active = categoryMode === m.id;
          return (
            <TouchableOpacity
              key={m.id}
              activeOpacity={0.85}
              onPress={() => setCategoryMode(m.id)}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 14,
                backgroundColor: active ? palette.tealSoft : palette.card,
                borderColor: active ? palette.teal : palette.cardBorder,
                borderWidth: active ? 1.8 : 1,
                borderRadius: 18,
                padding: 16,
              }}
            >
              <View
                style={{
                  width: 42,
                  height: 42,
                  borderRadius: 12,
                  backgroundColor: palette.inputBg,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon size={20} color={palette.teal} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
                  {m.title}
                </Text>
                <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 2 }}>{m.desc}</Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </View>

      <View
        style={{
          backgroundColor: palette.card,
          borderColor: palette.cardBorder,
          borderWidth: 1,
          borderRadius: 18,
          padding: 16,
          gap: 14,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: palette.text, fontSize: 14, fontWeight: '700' }}>
            Default Reminder Lead
          </Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {[1, 2, 5, 7].map((d) => (
              <TouchableOpacity
                key={d}
                onPress={() => setReminderDays(d)}
                style={{
                  paddingHorizontal: 11,
                  paddingVertical: 6,
                  borderRadius: 10,
                  backgroundColor: reminderDays === d ? palette.teal : palette.inputBg,
                }}
              >
                <Text
                  style={{
                    color: reminderDays === d ? '#fff' : palette.text,
                    fontSize: 12,
                    fontWeight: '700',
                  }}
                >
                  {d}d
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <View style={{ flex: 1, paddingRight: 12 }}>
            <Text style={{ color: palette.text, fontSize: 14, fontWeight: '700' }}>
              Morning Voice Briefings
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 12 }}>
              Listen to upcoming occasions in one tap.
            </Text>
          </View>
          <Switch
            value={voiceEnabled}
            onValueChange={setVoiceEnabled}
            trackColor={{ false: palette.inputBg, true: palette.teal }}
            thumbColor="#fff"
          />
        </View>
      </View>

      <TouchableOpacity
        activeOpacity={0.85}
        disabled={saving}
        onPress={handleFinish}
        style={{
          backgroundColor: palette.teal,
          borderRadius: 14,
          paddingVertical: 15,
          alignItems: 'center',
        }}
      >
        {saving ? (
          <ActivityIndicator size="small" color="#fff" />
        ) : (
          <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800' }}>
            Enter My Workspace
          </Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
};
