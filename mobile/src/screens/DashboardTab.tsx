import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Share, Text, TouchableOpacity, View } from 'react-native';
import {
  Bell,
  BookOpen,
  Calendar,
  CalendarPlus,
  Camera,
  Check,
  Mic,
  Play,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react-native';
import { apiPost } from '../services/api';
import { exportCalendarEvent, playBase64Audio, triggerHapticPulse } from '../services/native';
import type { ThemePalette } from '../theme';
import type {
  BusinessContact,
  PersonalContact,
  SpecialOccasion,
  UserProfile,
  UserSubscription,
} from '../types';

export function daysUntilMonthDay(monthDay: string): number {
  const [mStr, dStr] = (monthDay || '').split('-');
  const m = Number(mStr);
  const d = Number(dStr);
  if (!m || !d) return 999;
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let target = new Date(now.getFullYear(), m - 1, d);
  if (target < today) {
    target = new Date(now.getFullYear() + 1, m - 1, d);
  }
  return Math.round((target.getTime() - today.getTime()) / 86_400_000);
}

interface Props {
  palette: ThemePalette;
  profile: UserProfile;
  subscription: UserSubscription | null;
  publicConfig?: {
    trialDays?: number;
    featureHighlights?: string[];
  } | null;
  personalContacts: PersonalContact[];
  businessContacts: BusinessContact[];
  occasions: SpecialOccasion[];
  onOpenComposer: (occ: SpecialOccasion) => void;
  onOpenAgent: () => void;
  onOpenOccasions: () => void;
  onOpenMessages: () => void;
  onOpenContacts: () => void;
  onOpenSpeakNote: () => void;
  onOpenPlans: () => void;
  onNotice: (msg: string, tone?: 'ok' | 'err') => void;
}

export const DashboardTab: React.FC<Props> = ({
  palette,
  profile,
  subscription,
  publicConfig,
  personalContacts,
  businessContacts,
  occasions,
  onOpenComposer,
  onOpenAgent,
  onOpenOccasions,
  onOpenMessages,
  onOpenContacts,
  onOpenSpeakNote,
  onOpenPlans,
  onNotice,
}) => {
  const [playingVoice, setPlayingVoice] = useState(false);
  const [ideasLoading, setIdeasLoading] = useState(false);
  const [insights, setInsights] = useState<
    Array<{ category: string; contactName: string; title: string; suggestion: string }>
  >([]);

  const hour = new Date().getHours();
  const partOfDay = hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const sortedOccasions = [...occasions]
    .map((o) => ({ ...o, daysUntil: daysUntilMonthDay(o.monthDay) }))
    .sort((a, b) => a.daysUntil - b.daysUntil);

  const due2d = sortedOccasions.filter((o) => o.daysUntil <= 2);
  const dueToday = sortedOccasions.filter((o) => o.daysUntil === 0);
  const next14d = sortedOccasions.filter((o) => o.daysUntil <= 14);
  const totalContacts = personalContacts.length + businessContacts.length;
  const spotlight = sortedOccasions[0];

  useEffect(() => {
    if (dueToday.length > 0) {
      triggerHapticPulse('celebrate');
    }
  }, [dueToday.length]);

  const handlePlayBriefing = async () => {
    setPlayingVoice(true);
    try {
      const occasionsSummary = sortedOccasions.slice(0, 6).map((o) => ({
        contactName: o.contactName,
        title: o.title,
        category: o.category,
        daysUntil: o.daysUntil,
      }));
      const res = await apiPost<{
        audioBase64?: string | null;
        mimeType?: string | null;
        script?: string;
      }>('/api/ai/voice-briefing', {
        userName: profile.displayName || 'Friend',
        partOfDay,
        occasionsSummary,
        voiceName: profile.voiceName || 'Kore',
      });
      if (res.audioBase64) {
        await playBase64Audio(res.audioBase64, res.mimeType || 'audio/mpeg');
        triggerHapticPulse('tap');
      } else if (res.script) {
        onNotice(res.script, 'ok');
      }
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Voice briefing requires internet.', 'err');
    } finally {
      setPlayingVoice(false);
    }
  };

  const handleLoadIdeas = async () => {
    if (totalContacts === 0) {
      onNotice('Add at least one contact first to unlock personalized follow-up ideas.', 'err');
      return;
    }
    setIdeasLoading(true);
    try {
      const res = await apiPost<{
        insights?: Array<{ category: string; contactName: string; title: string; suggestion: string }>;
      }>('/api/ai/relationship-insights', {
        personalContacts: personalContacts.slice(0, 10).map((c) => ({
          name: c.name,
          relationship: c.relationship,
          memories: c.memories || '',
        })),
        businessContacts: businessContacts.slice(0, 10).map((c) => ({
          name: c.name,
          businessName: c.businessName || '',
          relationship: c.relationship,
          businessNotes: c.businessNotes || '',
        })),
        upcomingOccasions: sortedOccasions.slice(0, 8).map((o) => ({
          title: o.title,
          category: o.category,
          daysUntil: o.daysUntil,
        })),
      });
      if (Array.isArray(res.insights) && res.insights.length > 0) {
        setInsights(res.insights);
      } else {
        onNotice('No new suggestions right now — try adding notes or dates to your contacts.', 'ok');
      }
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Could not load AI ideas.', 'err');
    } finally {
      setIdeasLoading(false);
    }
  };

  const planLabel =
    subscription?.plan === 'monthly'
      ? 'Pro Monthly'
      : subscription?.plan === 'annual'
        ? 'Pro Annual'
        : subscription?.plan === 'free_trial'
          ? `${publicConfig?.trialDays ?? 7}-Day Pro Trial`
          : 'Free Plan';

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 14 }}
    >
      {/* Hero Aurora Card */}
      <View
        style={{
          backgroundColor: palette.isDark ? '#072229' : '#0f766e',
          borderColor: palette.teal,
          borderWidth: 1,
          borderRadius: 22,
          padding: 20,
          gap: 12,
        }}
      >
        <Text style={{ color: '#99f6e4', fontSize: 11, fontWeight: '800', letterSpacing: 1.2 }}>
          VOICE BRIEFING · {(profile.voiceName || 'Kore').toUpperCase()}
        </Text>
        <Text style={{ color: '#ffffff', fontSize: 22, fontWeight: '900' }}>
          {greeting}, {profile.displayName || 'Friend'}
        </Text>
        <Text style={{ color: '#ccfbf1', fontSize: 13, lineHeight: 19 }}>
          {dueToday.length > 0
            ? `Celebrate! ${dueToday[0].title} is TODAY! Tap Draft below to send a wish right now.`
            : due2d.length > 0
              ? `You have ${due2d.length} priority occasion${due2d.length > 1 ? 's' : ''} due in the next 2 days.`
              : `${next14d.length} occasion${next14d.length === 1 ? '' : 's'} coming up in the next 14 days across ${totalContacts} contacts.`}
        </Text>

        <View style={{ flexDirection: 'row', gap: 10, marginTop: 4 }}>
          <TouchableOpacity
            activeOpacity={0.85}
            disabled={playingVoice}
            onPress={handlePlayBriefing}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              backgroundColor: '#14b8a6',
              paddingHorizontal: 16,
              paddingVertical: 11,
              borderRadius: 12,
            }}
          >
            {playingVoice ? (
              <ActivityIndicator size="small" color="#042f2e" />
            ) : (
              <Play size={15} color="#042f2e" />
            )}
            <Text style={{ color: '#042f2e', fontSize: 13, fontWeight: '800' }}>
              {playingVoice ? 'Playing...' : 'Play Briefing'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onOpenAgent}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              backgroundColor: 'rgba(255,255,255,0.14)',
              paddingHorizontal: 14,
              paddingVertical: 11,
              borderRadius: 12,
            }}
          >
            <Sparkles size={14} color="#ccfbf1" />
            <Text style={{ color: '#ffffff', fontSize: 13, fontWeight: '700' }}>AI Agent</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Mobile-Only Quick Action Shortcut Dock */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {[
          { label: 'Scan List', icon: Camera, onPress: onOpenContacts },
          { label: 'Speak Note', icon: Mic, onPress: onOpenSpeakNote },
          { label: '120 Wishes', icon: BookOpen, onPress: onOpenMessages },
          { label: 'AI Agent', icon: Sparkles, onPress: onOpenAgent },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <TouchableOpacity
              key={item.label}
              onPress={item.onPress}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 7,
                backgroundColor: palette.card,
                borderColor: palette.cardBorder,
                borderWidth: 1,
                borderRadius: 14,
                paddingHorizontal: 13,
                paddingVertical: 10,
              }}
            >
              <Icon size={15} color={palette.teal} />
              <Text style={{ color: palette.text, fontSize: 12, fontWeight: '800' }}>
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      {/* Mobile-Exclusive Spotlight Countdown Card */}
      {spotlight && (
        <View
          style={{
            backgroundColor: palette.card,
            borderColor: palette.teal,
            borderWidth: 1.5,
            borderRadius: 20,
            padding: 15,
            gap: 10,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View
              style={{
                width: 54,
                height: 54,
                borderRadius: 15,
                backgroundColor: spotlight.daysUntil === 0 ? palette.teal : palette.tealSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text
                style={{
                  color: spotlight.daysUntil === 0 ? '#fff' : palette.tealText,
                  fontSize: 16,
                  fontWeight: '900',
                }}
              >
                {spotlight.daysUntil === 0 ? 'TODAY' : `${spotlight.daysUntil}d`}
              </Text>
              <Text
                style={{
                  color: spotlight.daysUntil === 0 ? '#ccfbf1' : palette.textMuted,
                  fontSize: 9,
                  fontWeight: '700',
                }}
              >
                {spotlight.monthDay}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.tealText, fontSize: 10, fontWeight: '800', letterSpacing: 1 }}>
                NEXT SPOTLIGHT
              </Text>
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }} numberOfLines={1}>
                {spotlight.title}
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 12 }} numberOfLines={1}>
                {spotlight.contactName}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              onPress={() => onOpenComposer(spotlight)}
              style={{
                flex: 1,
                backgroundColor: palette.teal,
                borderRadius: 11,
                paddingVertical: 9,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>Send Wish</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() =>
                void exportCalendarEvent({
                  title: spotlight.title,
                  monthDay: spotlight.monthDay,
                  description: `Kee Pup Reminder for ${spotlight.contactName}`,
                })
              }
              style={{
                backgroundColor: palette.inputBg,
                borderRadius: 11,
                paddingHorizontal: 12,
                justifyContent: 'center',
              }}
            >
              <CalendarPlus size={16} color={palette.teal} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() =>
                void Share.share({
                  message: `Warm wishes for ${spotlight.title}, ${spotlight.contactName}!`,
                })
              }
              style={{
                backgroundColor: palette.inputBg,
                borderRadius: 11,
                paddingHorizontal: 12,
                justifyContent: 'center',
              }}
            >
              <Share2 size={16} color={palette.teal} />
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* Plan Strip */}
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={onOpenPlans}
        style={{
          backgroundColor: palette.card,
          borderColor: palette.cardBorder,
          borderWidth: 1,
          borderRadius: 16,
          paddingHorizontal: 16,
          paddingVertical: 12,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <Text style={{ color: palette.text, fontSize: 13, fontWeight: '700' }}>{planLabel}</Text>
        <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '800' }}>
          Manage Plan →
        </Text>
      </TouchableOpacity>

      {/* 4 KPI Tiles */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {[
          { label: 'Due in 2d', value: String(due2d.length), sub: 'Priority alerts', icon: Bell },
          { label: 'Next 14 Days', value: String(next14d.length), sub: 'Upcoming dates', icon: Calendar },
          {
            label: 'Relationships',
            value: String(totalContacts),
            sub: `${personalContacts.length} Personal · ${businessContacts.length} Business`,
            icon: Users,
          },
          { label: 'All Occasions', value: String(occasions.length), sub: 'Tracked dates', icon: Sparkles },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <View
              key={kpi.label}
              style={{
                width: '48.5%',
                backgroundColor: palette.card,
                borderColor: palette.cardBorder,
                borderWidth: 1,
                borderRadius: 16,
                padding: 14,
                gap: 4,
              }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '700' }}>
                  {kpi.label}
                </Text>
                <Icon size={14} color={palette.teal} />
              </View>
              <Text style={{ color: palette.text, fontSize: 22, fontWeight: '900' }}>{kpi.value}</Text>
              <Text style={{ color: palette.textMuted, fontSize: 11 }} numberOfLines={1}>
                {kpi.sub}
              </Text>
            </View>
          );
        })}
      </View>

      {/* Next Up on Your Radar */}
      <View
        style={{
          backgroundColor: palette.card,
          borderColor: palette.cardBorder,
          borderWidth: 1,
          borderRadius: 18,
          padding: 16,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: palette.text, fontSize: 14, fontWeight: '800' }}>
            Next Up on Your Radar
          </Text>
          <TouchableOpacity onPress={onOpenOccasions}>
            <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '700' }}>
              Calendar →
            </Text>
          </TouchableOpacity>
        </View>

        {sortedOccasions.slice(0, 4).map((occ) => (
          <View
            key={occ.id}
            style={{
              backgroundColor: palette.inputBg,
              borderRadius: 14,
              padding: 12,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 10,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.text, fontSize: 13, fontWeight: '700' }} numberOfLines={1}>
                {occ.title}
              </Text>
              <Text style={{ color: palette.textMuted, fontSize: 11 }}>
                {occ.monthDay} ·{' '}
                {occ.daysUntil === 0
                  ? 'Today!'
                  : occ.daysUntil === 1
                    ? 'Tomorrow'
                    : `In ${occ.daysUntil} days`}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => onOpenComposer(occ)}
              style={{
                backgroundColor: palette.tealSoft,
                paddingHorizontal: 12,
                paddingVertical: 7,
                borderRadius: 10,
              }}
            >
              <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '800' }}>Draft</Text>
            </TouchableOpacity>
          </View>
        ))}

        {sortedOccasions.length === 0 && (
          <Text style={{ color: palette.textMuted, fontSize: 12 }}>
            Add your first contact or import from your phone to start tracking special dates.
          </Text>
        )}
      </View>

      {/* AI Follow-Up Ideas */}
      <View
        style={{
          backgroundColor: palette.card,
          borderColor: palette.cardBorder,
          borderWidth: 1,
          borderRadius: 18,
          padding: 16,
          gap: 10,
        }}
      >
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: palette.text, fontSize: 14, fontWeight: '800' }}>
            AI Follow-Up Ideas
          </Text>
          <TouchableOpacity onPress={handleLoadIdeas} disabled={ideasLoading}>
            <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '800' }}>
              {ideasLoading ? 'Thinking...' : 'Generate'}
            </Text>
          </TouchableOpacity>
        </View>
        {insights.length > 0 ? (
          insights.map((item, idx) => (
            <View
              key={idx}
              style={{ backgroundColor: palette.inputBg, borderRadius: 12, padding: 11, gap: 3 }}
            >
              <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '800' }}>
                {item.contactName} · {item.title}
              </Text>
              <Text style={{ color: palette.text, fontSize: 12, lineHeight: 18 }}>
                {item.suggestion}
              </Text>
            </View>
          ))
        ) : (
          <Text style={{ color: palette.textMuted, fontSize: 12, lineHeight: 18 }}>
            Tap Generate for tailored relationship outreach prompts based on your saved contacts.
          </Text>
        )}
      </View>

      {/* Live Admin-Published Features */}
      {publicConfig?.featureHighlights && publicConfig.featureHighlights.length > 0 && (
        <View
          style={{
            backgroundColor: palette.card,
            borderColor: palette.cardBorder,
            borderWidth: 1,
            borderRadius: 18,
            padding: 16,
            gap: 8,
          }}
        >
          <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '800', letterSpacing: 1 }}>
            WHAT KEE PUP CAN DO FOR YOU
          </Text>
          {publicConfig.featureHighlights.map((feat) => (
            <View key={feat} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Check size={14} color={palette.teal} />
              <Text style={{ color: palette.text, fontSize: 12, flex: 1 }}>{feat}</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
};
