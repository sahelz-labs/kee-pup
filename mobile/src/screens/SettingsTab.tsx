import React, { useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  ScrollView,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Bell, Crown, LifeBuoy, LogOut, RotateCcw, Send } from 'lucide-react-native';
import { API_BASE_URL } from '../config';
import { apiPost, startMobileFlutterwaveCheckout } from '../services/api';
import { triggerHapticPulse } from '../services/native';
import type { ThemePalette } from '../theme';
import type { CategoryMode, UserProfile, UserSubscription, VoiceName } from '../types';

export interface MobileSupportTicket {
  id: string;
  subject: string;
  message: string;
  status: 'open' | 'replied' | 'closed';
  adminReply: string;
  userReadReply: boolean;
  createdAtIso: string;
}

interface Props {
  palette: ThemePalette;
  profile: UserProfile;
  subscription: UserSubscription | null;
  publicConfig?: {
    trialDays?: number;
    monthlyPriceUsd?: number;
    annualPriceUsd?: number;
  } | null;
  expoPushToken: string | null;
  supportTickets: MobileSupportTicket[];
  onSaveProfile: (updates: Partial<UserProfile>) => Promise<void>;
  onRefreshWorkspace: () => Promise<void>;
  onRegisterPush: () => Promise<void>;
  onRefreshSupport: () => Promise<void>;
  onMarkTicketRead: (id: string) => Promise<void>;
  onReplayOnboarding: () => void;
  onSignOut: () => Promise<void>;
  onNotice: (msg: string, tone?: 'ok' | 'err') => void;
}

const VOICES: VoiceName[] = ['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr'];

export const SettingsTab: React.FC<Props> = ({
  palette,
  profile,
  subscription,
  publicConfig,
  expoPushToken,
  supportTickets,
  onSaveProfile,
  onRefreshWorkspace,
  onRegisterPush,
  onRefreshSupport,
  onMarkTicketRead,
  onReplayOnboarding,
  onSignOut,
  onNotice,
}) => {
  const [categoryMode, setCategoryMode] = useState<CategoryMode>(profile.categoryMode);
  const [voiceEnabled, setVoiceEnabled] = useState(profile.voiceBriefingEnabled);
  const [voiceName, setVoiceName] = useState<VoiceName>(profile.voiceName || 'Kore');
  const [savingPrefs, setSavingPrefs] = useState(false);

  const [promoCode, setPromoCode] = useState('');
  const [redeeming, setRedeeming] = useState(false);
  const [upgrading, setUpgrading] = useState(false);

  const [supSubject, setSupSubject] = useState('');
  const [supMessage, setSupMessage] = useState('');
  const [supSending, setSupSending] = useState(false);

  const trialDays = publicConfig?.trialDays ?? 7;
  const monthlyPrice = publicConfig?.monthlyPriceUsd ?? 1.5;
  const annualPrice = publicConfig?.annualPriceUsd ?? 12;

  const handleSavePrefs = async () => {
    setSavingPrefs(true);
    try {
      await onSaveProfile({
        categoryMode,
        voiceBriefingEnabled: voiceEnabled,
        voiceName,
      });
      onNotice('Preferences saved!', 'ok');
    } catch {
      onNotice('Could not save preferences.', 'err');
    } finally {
      setSavingPrefs(false);
    }
  };

  const handleRedeemPromo = async () => {
    if (!promoCode.trim()) return;
    setRedeeming(true);
    try {
      const res = await apiPost<{ bonusDays: number }>('/api/subscription/redeem-promo', {
        code: promoCode.trim(),
      });
      setPromoCode('');
      await onRefreshWorkspace();
      triggerHapticPulse('celebrate');
      onNotice(`Promo applied! Added ${res.bonusDays} Pro days.`, 'ok');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Invalid promo code.', 'err');
    } finally {
      setRedeeming(false);
    }
  };

  const handleFlutterwaveUpgrade = async (plan: 'monthly' | 'annual', mode: 'paid' | 'trial') => {
    setUpgrading(true);
    try {
      const res = await startMobileFlutterwaveCheckout({
        plan,
        mode,
        autoRenew: true,
      });
      if (res.upgraded) {
        await onRefreshWorkspace();
        triggerHapticPulse('celebrate');
        onNotice(res.message, 'ok');
      } else {
        onNotice(res.message, 'err');
      }
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Checkout unavailable right now.', 'err');
    } finally {
      setUpgrading(false);
    }
  };

  const handleSendSupport = async () => {
    if (!supSubject.trim() || !supMessage.trim()) return;
    setSupSending(true);
    try {
      await apiPost('/api/support/tickets', {
        subject: supSubject.trim(),
        message: supMessage.trim(),
        displayName: profile.displayName,
      });
      setSupSubject('');
      setSupMessage('');
      await onRefreshSupport();
      triggerHapticPulse('tap');
      onNotice('Message sent to Sahelz Labs Support!', 'ok');
    } catch (err) {
      onNotice(err instanceof Error ? err.message : 'Could not send support message.', 'err');
    } finally {
      setSupSending(false);
    }
  };

  return (
    <ScrollView
      style={{ flex: 1 }}
      contentContainerStyle={{ padding: 16, paddingBottom: 32, gap: 14 }}
    >
      {/* Profile & Preferences */}
      <View
        style={{
          backgroundColor: palette.card,
          borderColor: palette.cardBorder,
          borderWidth: 1,
          borderRadius: 18,
          padding: 16,
          gap: 12,
        }}
      >
        <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
          {profile.displayName}
        </Text>
        <Text style={{ color: palette.textMuted, fontSize: 12 }}>{profile.email}</Text>

        <Text style={{ color: palette.textMuted, fontSize: 11, fontWeight: '700', marginTop: 4 }}>
          WORKSPACE MODE
        </Text>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {(['personal', 'business', 'both'] as CategoryMode[]).map((m) => (
            <TouchableOpacity
              key={m}
              onPress={() => setCategoryMode(m)}
              style={{
                flex: 1,
                paddingVertical: 8,
                borderRadius: 10,
                alignItems: 'center',
                backgroundColor: categoryMode === m ? palette.teal : palette.inputBg,
              }}
            >
              <Text
                style={{
                  color: categoryMode === m ? '#fff' : palette.text,
                  fontSize: 12,
                  fontWeight: '700',
                  textTransform: 'capitalize',
                }}
              >
                {m}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ color: palette.text, fontSize: 13, fontWeight: '700' }}>
            Voice Briefings
          </Text>
          <Switch
            value={voiceEnabled}
            onValueChange={setVoiceEnabled}
            trackColor={{ false: palette.inputBg, true: palette.teal }}
            thumbColor="#fff"
          />
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {VOICES.map((v) => (
            <TouchableOpacity
              key={v}
              onPress={() => setVoiceName(v)}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 6,
                borderRadius: 9,
                backgroundColor: voiceName === v ? palette.teal : palette.inputBg,
              }}
            >
              <Text
                style={{
                  color: voiceName === v ? '#fff' : palette.text,
                  fontSize: 11,
                  fontWeight: '700',
                }}
              >
                {v}
              </Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity
          disabled={savingPrefs}
          onPress={handleSavePrefs}
          style={{
            backgroundColor: palette.teal,
            borderRadius: 12,
            paddingVertical: 12,
            alignItems: 'center',
          }}
        >
          <Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>
            {savingPrefs ? 'Saving...' : 'Save Preferences'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Native Push Notifications */}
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
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
            <Bell size={17} color={palette.teal} />
            <Text style={{ color: palette.text, fontSize: 14, fontWeight: '800' }}>
              Android Push Alerts
            </Text>
          </View>
          <Text style={{ color: expoPushToken ? palette.tealText : palette.textMuted, fontSize: 11, fontWeight: '800' }}>
            {expoPushToken ? 'ACTIVE' : 'LOCAL ONLY'}
          </Text>
        </View>
        <Text style={{ color: palette.textMuted, fontSize: 12, lineHeight: 18 }}>
          Receive automatic notifications for upcoming occasions, Support replies, and auto-triggers even when Kee Pup is closed.
        </Text>
        <TouchableOpacity
          onPress={() => void onRegisterPush()}
          style={{
            backgroundColor: palette.tealSoft,
            borderRadius: 11,
            paddingVertical: 10,
            alignItems: 'center',
          }}
        >
          <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '800' }}>
            {expoPushToken ? 'Refresh Device Push Token' : 'Enable Cloud Push Notifications'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Subscription & Verified Web-to-App Flutterwave Checkout */}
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Crown size={17} color={palette.teal} />
          <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
            Subscription ({subscription?.plan?.toUpperCase() || 'FREE'})
          </Text>
        </View>
        <Text style={{ color: palette.textMuted, fontSize: 12, lineHeight: 18 }}>
          Tapping upgrade opens secure Flutterwave checkout and returns straight back to Kee Pup to unlock all 120 templates, unlimited contacts &amp; AI tools.
        </Text>

        <TouchableOpacity
          disabled={upgrading}
          onPress={() => void handleFlutterwaveUpgrade('monthly', 'trial')}
          style={{
            backgroundColor: palette.tealSoft,
            borderColor: palette.teal,
            borderWidth: 1,
            borderRadius: 12,
            paddingVertical: 11,
            alignItems: 'center',
          }}
        >
          <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '800' }}>
            {upgrading ? 'Opening Checkout...' : `Start ${trialDays}-Day Pro Trial ($0.50 card check)`}
          </Text>
        </TouchableOpacity>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity
            disabled={upgrading}
            onPress={() => void handleFlutterwaveUpgrade('monthly', 'paid')}
            style={{
              flex: 1,
              backgroundColor: palette.teal,
              borderRadius: 12,
              paddingVertical: 11,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>
              {`Pro Monthly ($${monthlyPrice.toFixed(2)})`}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            disabled={upgrading}
            onPress={() => void handleFlutterwaveUpgrade('annual', 'paid')}
            style={{
              flex: 1,
              backgroundColor: palette.tealSoft,
              borderRadius: 12,
              paddingVertical: 11,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '800' }}>
              {`Pro Annual ($${annualPrice.toFixed(0)})`}
            </Text>
          </TouchableOpacity>
        </View>

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 4 }}>
          <TextInput
            value={promoCode}
            onChangeText={setPromoCode}
            placeholder="Promo code..."
            placeholderTextColor={palette.textMuted}
            autoCapitalize="characters"
            style={{
              flex: 1,
              backgroundColor: palette.inputBg,
              color: palette.text,
              borderRadius: 11,
              paddingHorizontal: 12,
              paddingVertical: 9,
              fontSize: 13,
            }}
          />
          <TouchableOpacity
            disabled={redeeming || !promoCode.trim()}
            onPress={handleRedeemPromo}
            style={{
              backgroundColor: palette.tealSoft,
              borderRadius: 11,
              paddingHorizontal: 14,
              justifyContent: 'center',
            }}
          >
            <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '800' }}>
              {redeeming ? '...' : 'Apply'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Contact Support */}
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
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <LifeBuoy size={17} color={palette.teal} />
          <Text style={{ color: palette.text, fontSize: 15, fontWeight: '800' }}>
            Contact Sahelz Labs Support
          </Text>
        </View>

        <TextInput
          value={supSubject}
          onChangeText={setSupSubject}
          placeholder="Subject"
          placeholderTextColor={palette.textMuted}
          style={{
            backgroundColor: palette.inputBg,
            color: palette.text,
            borderRadius: 11,
            paddingHorizontal: 12,
            paddingVertical: 10,
            fontSize: 13,
          }}
        />
        <TextInput
          value={supMessage}
          onChangeText={setSupMessage}
          placeholder="How can we help?"
          placeholderTextColor={palette.textMuted}
          multiline
          numberOfLines={3}
          style={{
            backgroundColor: palette.inputBg,
            color: palette.text,
            borderRadius: 11,
            paddingHorizontal: 12,
            paddingVertical: 10,
            fontSize: 13,
            minHeight: 74,
            textAlignVertical: 'top',
          }}
        />
        <TouchableOpacity
          disabled={supSending || !supSubject.trim() || !supMessage.trim()}
          onPress={handleSendSupport}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            backgroundColor: palette.teal,
            borderRadius: 12,
            paddingVertical: 11,
            opacity: supSending || !supSubject.trim() || !supMessage.trim() ? 0.55 : 1,
          }}
        >
          {supSending ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Send size={14} color="#fff" />
          )}
          <Text style={{ color: '#fff', fontSize: 13, fontWeight: '800' }}>Send to Support</Text>
        </TouchableOpacity>

        {supportTickets.map((t) => (
          <View
            key={t.id}
            style={{
              backgroundColor: palette.inputBg,
              borderRadius: 12,
              padding: 12,
              gap: 6,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: palette.text, fontSize: 13, fontWeight: '800', flex: 1 }}>
                {t.subject}
              </Text>
              <Text style={{ color: palette.tealText, fontSize: 10, fontWeight: '800' }}>
                {t.status.toUpperCase()}
              </Text>
            </View>
            <Text style={{ color: palette.textMuted, fontSize: 12 }}>{t.message}</Text>
            {t.adminReply ? (
              <View
                style={{
                  backgroundColor: palette.tealSoft,
                  borderRadius: 10,
                  padding: 10,
                  gap: 4,
                }}
              >
                <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '800' }}>
                  Support Reply
                </Text>
                <Text style={{ color: palette.text, fontSize: 12 }}>{t.adminReply}</Text>
                {!t.userReadReply && (
                  <TouchableOpacity onPress={() => void onMarkTicketRead(t.id)}>
                    <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '800' }}>
                      Mark as read
                    </Text>
                  </TouchableOpacity>
                )}
              </View>
            ) : null}
          </View>
        ))}
      </View>

      {/* Account Actions */}
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <TouchableOpacity
          onPress={onReplayOnboarding}
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            backgroundColor: palette.card,
            borderColor: palette.cardBorder,
            borderWidth: 1,
            borderRadius: 12,
            paddingVertical: 12,
          }}
        >
          <RotateCcw size={14} color={palette.teal} />
          <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>Intro Tour</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => void onSignOut()}
          style={{
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            backgroundColor: palette.card,
            borderColor: '#ef4444',
            borderWidth: 1,
            borderRadius: 12,
            paddingVertical: 12,
          }}
        >
          <LogOut size={14} color="#ef4444" />
          <Text style={{ color: '#ef4444', fontSize: 12, fontWeight: '800' }}>Sign Out</Text>
        </TouchableOpacity>
      </View>

      <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 18, paddingTop: 4 }}>
        <TouchableOpacity onPress={() => void Linking.openURL(`${API_BASE_URL}/privacy`)}>
          <Text style={{ color: palette.textMuted, fontSize: 12 }}>Privacy Policy</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => void Linking.openURL(`${API_BASE_URL}/terms`)}>
          <Text style={{ color: palette.textMuted, fontSize: 12 }}>Terms of Service</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};
