import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Modal,
  ScrollView,
  Share,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Contacts from 'expo-contacts/legacy';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import { StatusBar } from 'expo-status-bar';
import * as Updates from 'expo-updates';
import * as WebBrowser from 'expo-web-browser';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Bell,
  BookOpen,
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Home,
  Menu,
  Mic,
  Moon,
  Plus,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  WifiOff,
  X,
} from 'lucide-react-native';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { OnboardingCarousel } from './src/components/OnboardingCarousel';
import { API_BASE_URL } from './src/config';
import { auth, db } from './src/firebase';
import { AgentTab } from './src/screens/AgentTab';
import { AuthScreen } from './src/screens/AuthScreen';
import { ContactsTab, type SaveContactInput } from './src/screens/ContactsTab';
import { DashboardTab } from './src/screens/DashboardTab';
import { MessagesTab } from './src/screens/MessagesTab';
import { OFFLINE_TEMPLATES, OccasionsTab } from './src/screens/OccasionsTab';
import { SettingsTab, type MobileSupportTicket } from './src/screens/SettingsTab';
import { SetupScreen } from './src/screens/SetupScreen';
import {
  apiPost,
  fetchPublicConfig,
  loadOfflineCache,
  saveBusinessContact,
  saveOfflineCache,
  savePersonalContact,
  syncWorkspaceOnline,
  updateContactMobile,
} from './src/services/api';
import {
  getDeviceExpoPushToken,
  openChannelIntent,
  scheduleLocalReminder,
  scheduleOfflineOccasionReminders,
  setupMobileNotifications,
  startVoiceNoteRecording,
  stopVoiceNoteRecording,
  triggerHapticPulse,
} from './src/services/native';
import { useAuroraTheme } from './src/theme';
import type {
  BusinessContact,
  CategoryMode,
  ChannelType,
  ContactCategory,
  PersonalContact,
  ScheduledTrigger,
  SpecialOccasion,
  UserProfile,
  UserSubscription,
} from './src/types';

WebBrowser.maybeCompleteAuthSession();

type ScreenId = 'home' | 'contacts' | 'occasions' | 'messages' | 'agent' | 'settings';

interface QueuedVoiceNote {
  cat: ContactCategory;
  contactId: string;
  contactName: string;
  uri: string;
  base64: string;
  mimeType: string;
}

export default function App() {
  return (
    <SafeAreaProvider style={{ flex: 1, backgroundColor: '#040d11' }}>
      <KeePupNativeApp />
    </SafeAreaProvider>
  );
}

function KeePupNativeApp() {
  const insets = useSafeAreaInsets();
  const { palette, setMode } = useAuroraTheme('auto');

  const [bootReady, setBootReady] = useState(false);
  const [onboarded, setOnboarded] = useState(false);
  const [permsDone, setPermsDone] = useState(false);
  const [permsBusy, setPermsBusy] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [expoPushToken, setExpoPushToken] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [personalContacts, setPersonalContacts] = useState<PersonalContact[]>([]);
  const [businessContacts, setBusinessContacts] = useState<BusinessContact[]>([]);
  const [occasions, setOccasions] = useState<SpecialOccasion[]>([]);
  const [scheduledTriggers, setScheduledTriggers] = useState<ScheduledTrigger[]>([]);

  const [supportTickets, setSupportTickets] = useState<MobileSupportTicket[]>([]);
  const [unreadSupport, setUnreadSupport] = useState(0);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [messagesSubTab, setMessagesSubTab] = useState<'library' | 'triggers'>('library');

  const [publicConfig, setPublicConfig] = useState<{
    trialDays?: number;
    monthlyPriceUsd?: number;
    annualPriceUsd?: number;
    announcementBanner?: string;
    announcementEnabled?: boolean;
    featureHighlights?: string[];
    freeLimits?: { maxContacts?: number; maxTemplates?: number };
  } | null>(null);

  const [activeScreen, setActiveScreen] = useState<ScreenId>('home');
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

  // Quick Speak Memory Modal (Mobile-Only Feature)
  const [speakModalOpen, setSpeakModalOpen] = useState(false);
  const [speakRecActive, setSpeakRecActive] = useState(false);
  const [speakTargetId, setSpeakTargetId] = useState('');

  // Add Contact Modal
  const [addOpen, setAddOpen] = useState(false);
  const [addCat, setAddCat] = useState<ContactCategory>('personal');
  const [addName, setAddName] = useState('');
  const [addRel, setAddRel] = useState('');
  const [addDate, setAddDate] = useState('01-01');
  const [addPhone, setAddPhone] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addSaving, setAddSaving] = useState(false);

  // AI Wish Composer Modal
  const [composerOcc, setComposerOcc] = useState<SpecialOccasion | null>(null);
  const [wishText, setWishText] = useState('');
  const [wishLoading, setWishLoading] = useState(false);

  const showNotice = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setNotice({ text, tone });
    setTimeout(() => setNotice(null), 4000);
  }, []);

  const registerDevicePush = useCallback(async () => {
    if (!auth.currentUser) return;
    const tok = await getDeviceExpoPushToken();
    if (tok) {
      setExpoPushToken(tok);
      await apiPost('/api/mobile/push-token', { token: tok }).catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    void (async () => {
      const [onb, prm, pubCfg] = await Promise.all([
        AsyncStorage.getItem('@keepup_onboarded'),
        AsyncStorage.getItem('@keepup_perms_done'),
        fetchPublicConfig(),
      ]);
      setOnboarded(onb === 'true');
      setPermsDone(prm === 'true');
      if (pubCfg) setPublicConfig(pubCfg);
      setBootReady(true);
    })();

    const notifSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as Record<string, string | undefined>;
      const actionId = response.actionIdentifier;
      if (actionId === 'SNOOZE_2H') {
        void scheduleLocalReminder(
          response.notification.request.content.title || 'Kee Pup Reminder',
          response.notification.request.content.body || 'Snoozed reminder ready!',
          7200,
          data,
        );
        showNotice('Snoozed reminder for 2 hours!', 'ok');
        return;
      }
      if (data?.screen === 'settings') {
        setActiveScreen('settings');
        return;
      }
      setActiveScreen('occasions');
    });

    if (!__DEV__ && Updates.isEnabled) {
      void (async () => {
        try {
          const check = await Updates.checkForUpdateAsync();
          if (check.isAvailable) {
            await Updates.fetchUpdateAsync();
            await Updates.reloadAsync();
          }
        } catch {
          // ignore offline
        }
      })();
    }

    return () => notifSub.remove();
  }, [showNotice]);

  const refreshSupport = useCallback(async () => {
    if (!auth.currentUser) return;
    try {
      const token = await auth.currentUser.getIdToken();
      const res = await fetch(`${API_BASE_URL}/api/support/tickets`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = (await res.json()) as {
          tickets: MobileSupportTicket[];
          unreadReplies: number;
        };
        setSupportTickets(data.tickets || []);
        setUnreadSupport(data.unreadReplies || 0);
      }
    } catch {
      // non-fatal offline
    }
  }, []);

  const flushOfflineQueue = useCallback(async (uid: string) => {
    try {
      const raw = await AsyncStorage.getItem(`@keepup_offline_queue_${uid}`);
      if (raw) {
        const pending = JSON.parse(raw) as SaveContactInput[];
        for (const item of pending) {
          if (item.category === 'personal') {
            await savePersonalContact(uid, {
              name: item.name,
              relationship: item.relationship,
              importantDate: item.importantDate,
              importantDateLabel: item.importantDateLabel,
              importantDateYear: '',
              memories: item.notes || '',
              phone: item.phone,
              email: item.email,
              socialMedia: '',
              giftIdeas: item.giftIdeas || '',
              location: item.location || '',
              avatarUri: item.avatarUri,
            });
          } else {
            await saveBusinessContact(uid, {
              name: item.name,
              businessName: item.businessName || item.name,
              relationship: item.relationship,
              importantDate: item.importantDate,
              importantDateLabel: item.importantDateLabel,
              importantDateYear: '',
              businessNotes: item.notes || '',
              phone: item.phone,
              email: item.email,
              channels: '',
              accountTier: 'Standard',
              avatarUri: item.avatarUri,
            });
          }
        }
        await AsyncStorage.removeItem(`@keepup_offline_queue_${uid}`);
      }

      const rawVoice = await AsyncStorage.getItem(`@keepup_voice_queue_${uid}`);
      if (rawVoice) {
        const voiceItems = JSON.parse(rawVoice) as QueuedVoiceNote[];
        for (const v of voiceItems) {
          const res = await apiPost<{ transcript?: string }>('/api/ai/transcribe', {
            audioBase64: v.base64,
            mimeType: v.mimeType,
          });
          if (res.transcript) {
            await updateContactMobile(
              uid,
              v.cat,
              v.contactId,
              v.cat === 'personal'
                ? { memories: `[Voice Note] ${res.transcript}` }
                : { businessNotes: `[Voice Note] ${res.transcript}` },
            );
          }
        }
        await AsyncStorage.removeItem(`@keepup_voice_queue_${uid}`);
      }
    } catch {
      // keep queue until network succeeds
    }
  }, []);

  const loadUserWorkspace = useCallback(
    async (firebaseUser: User) => {
      setLoadingWorkspace(true);
      try {
        await flushOfflineQueue(firebaseUser.uid);
        const ws = await syncWorkspaceOnline(
          firebaseUser.uid,
          firebaseUser.email || '',
          firebaseUser.displayName || '',
          firebaseUser.photoURL || '',
        );
        setProfile(ws.profile);
        setSubscription(ws.subscription);
        setPersonalContacts(ws.personalContacts);
        setBusinessContacts(ws.businessContacts);
        setOccasions(ws.occasions);
        setScheduledTriggers(ws.scheduledTriggers);
        setIsOffline(false);

        await saveOfflineCache(firebaseUser.uid, ws);
        void scheduleOfflineOccasionReminders(ws.occasions);
        void refreshSupport();
        void registerDevicePush();
      } catch (err) {
        const cached = await loadOfflineCache<{
          profile: UserProfile;
          subscription: UserSubscription | null;
          personalContacts: PersonalContact[];
          businessContacts: BusinessContact[];
          occasions: SpecialOccasion[];
          scheduledTriggers?: ScheduledTrigger[];
        }>(firebaseUser.uid);
        if (cached) {
          setProfile(cached.profile);
          setSubscription(cached.subscription);
          setPersonalContacts(cached.personalContacts);
          setBusinessContacts(cached.businessContacts);
          setOccasions(cached.occasions);
          setScheduledTriggers(cached.scheduledTriggers || []);
          setIsOffline(true);
        } else {
          showNotice(
            err instanceof Error ? err.message : 'Could not sync workspace. Check connection and tap Retry.',
            'err',
          );
        }
      } finally {
        setLoadingWorkspace(false);
      }
    },
    [flushOfflineQueue, refreshSupport, registerDevicePush, showNotice],
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        await loadUserWorkspace(u);
      } else {
        setProfile(null);
        setSubscription(null);
        setPersonalContacts([]);
        setBusinessContacts([]);
        setOccasions([]);
        setScheduledTriggers([]);
      }
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserWorkspace]);

  const handleQueueOfflineVoiceNote = async (
    cat: ContactCategory,
    contactId: string,
    contactName: string,
    rec: { uri: string; base64: string; mimeType: string },
  ) => {
    if (!user) return;
    const raw = await AsyncStorage.getItem(`@keepup_voice_queue_${user.uid}`);
    const list = raw ? (JSON.parse(raw) as QueuedVoiceNote[]) : [];
    list.push({ cat, contactId, contactName, ...rec });
    await AsyncStorage.setItem(`@keepup_voice_queue_${user.uid}`, JSON.stringify(list));
  };

  const handleSaveContactOfflineAware = async (
    input: SaveContactInput,
    options?: { skipReload?: boolean },
  ) => {
    if (!user) return;
    try {
      if (input.category === 'personal') {
        await savePersonalContact(user.uid, {
          name: input.name,
          relationship: input.relationship,
          importantDate: input.importantDate,
          importantDateLabel: input.importantDateLabel,
          importantDateYear: '',
          memories: input.notes || '',
          phone: input.phone,
          email: input.email,
          socialMedia: '',
          giftIdeas: input.giftIdeas || '',
          location: input.location || '',
          avatarUri: input.avatarUri,
        });
      } else {
        await saveBusinessContact(user.uid, {
          name: input.name,
          businessName: input.businessName || input.name,
          relationship: input.relationship,
          importantDate: input.importantDate,
          importantDateLabel: input.importantDateLabel,
          importantDateYear: '',
          businessNotes: input.notes || '',
          phone: input.phone,
          email: input.email,
          channels: '',
          accountTier: 'Standard',
          avatarUri: input.avatarUri,
        });
      }
      if (!options?.skipReload) {
        await loadUserWorkspace(user);
      }
    } catch {
      const raw = await AsyncStorage.getItem(`@keepup_offline_queue_${user.uid}`);
      const queue = raw ? (JSON.parse(raw) as SaveContactInput[]) : [];
      queue.push(input);
      await AsyncStorage.setItem(`@keepup_offline_queue_${user.uid}`, JSON.stringify(queue));

      const localId = `local_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const localOcc: SpecialOccasion = {
        id: `occ_${localId}`,
        ownerId: user.uid,
        category: input.category,
        contactId: localId,
        contactName: input.name,
        title: `${input.name}'s ${input.importantDateLabel}`,
        occasionType: input.importantDateLabel,
        monthDay: input.importantDate,
        year: '',
        reminderDaysBefore: 2,
        preferredChannel: input.category === 'personal' ? 'whatsapp' : 'email',
        autoSend: false,
      };
      const nextOccs = [...occasions, localOcc];
      setOccasions(nextOccs);

      if (input.category === 'personal') {
        const nextP = [
          ...personalContacts,
          {
            id: localId,
            ownerId: user.uid,
            name: input.name,
            relationship: input.relationship,
            importantDate: input.importantDate,
            importantDateLabel: input.importantDateLabel,
            importantDateYear: '',
            memories: input.notes || '',
            phone: input.phone,
            email: input.email,
            socialMedia: '',
            giftIdeas: '',
            location: '',
            avatarUri: input.avatarUri,
          },
        ];
        setPersonalContacts(nextP);
        await saveOfflineCache(user.uid, {
          profile,
          subscription,
          personalContacts: nextP,
          businessContacts,
          occasions: nextOccs,
          scheduledTriggers,
        });
      } else {
        const nextB = [
          ...businessContacts,
          {
            id: localId,
            ownerId: user.uid,
            name: input.name,
            businessName: input.businessName || input.name,
            relationship: input.relationship,
            importantDate: input.importantDate,
            importantDateLabel: input.importantDateLabel,
            importantDateYear: '',
            businessNotes: input.notes || '',
            phone: input.phone,
            email: input.email,
            channels: '',
            accountTier: 'Standard',
            avatarUri: input.avatarUri,
          },
        ];
        setBusinessContacts(nextB);
        await saveOfflineCache(user.uid, {
          profile,
          subscription,
          personalContacts,
          businessContacts: nextB,
          occasions: nextOccs,
          scheduledTriggers,
        });
      }
      void scheduleOfflineOccasionReminders(nextOccs);
      setIsOffline(true);
      showNotice('Saved locally offline! Will auto-sync when online.', 'ok');
    }
  };

  const handleGrantPermissions = async () => {
    setPermsBusy(true);
    try {
      await setupMobileNotifications().catch(() => false);
      await Contacts.requestPermissionsAsync().catch(() => undefined);
      await ImagePicker.requestCameraPermissionsAsync().catch(() => undefined);
    } finally {
      await AsyncStorage.setItem('@keepup_perms_done', 'true');
      setPermsBusy(false);
      setPermsDone(true);
    }
  };

  const handleCompleteSetup = async (opts: {
    categoryMode: CategoryMode;
    reminderDaysBefore: number;
    voiceBriefingEnabled: boolean;
  }) => {
    if (!user || !profile) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        ...opts,
        updatedAt: serverTimestamp(),
      });
    } catch {
      await apiPost('/api/mobile/profile', opts);
    }
    const updated = { ...profile, ...opts };
    setProfile(updated);
    void apiPost('/api/notifications/activity-email', {
      subject: 'Welcome to Kee Pup by Sahelz Labs!',
      heading: `Welcome, ${updated.displayName || 'Friend'}!`,
      body: 'Your Android & Web relationship workspace is ready. Add your first contacts and never miss a meaningful moment.',
    }).catch(() => undefined);
  };

  const handleSaveProfile = async (updates: Partial<UserProfile>) => {
    if (!user || !profile) return;
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        ...updates,
        updatedAt: serverTimestamp(),
      });
    } catch {
      await apiPost('/api/mobile/profile', updates);
    }
    setProfile({ ...profile, ...updates });
  };

  const handleToggleFavorite = async (msgId: string) => {
    if (!profile) return;
    const current = profile.favoriteMessageIds || [];
    const next = current.includes(msgId)
      ? current.filter((x) => x !== msgId)
      : [...current, msgId].slice(0, 100);
    await handleSaveProfile({ favoriteMessageIds: next });
    triggerHapticPulse('tap');
  };

  const handleAddContactModal = async () => {
    if (!user || !addName.trim()) return;
    setAddSaving(true);
    try {
      await handleSaveContactOfflineAware({
        category: addCat,
        name: addName.trim(),
        businessName: addName.trim(),
        relationship: addRel.trim() || (addCat === 'personal' ? 'Friend' : 'Client'),
        importantDate: addDate.trim() || '01-01',
        importantDateLabel: addCat === 'personal' ? 'Birthday' : 'Client Milestone',
        phone: addPhone.trim(),
        email: addEmail.trim(),
      });
      setAddName('');
      setAddRel('');
      setAddPhone('');
      setAddEmail('');
      setAddOpen(false);
      triggerHapticPulse('celebrate');
      showNotice('Contact & occasion saved!', 'ok');
    } finally {
      setAddSaving(false);
    }
  };

  const openComposer = async (occ: SpecialOccasion, presetText?: string) => {
    setComposerOcc(occ);
    setWishText(
      presetText ||
        `Happy ${occ.occasionType}, ${occ.contactName}! Wishing you all the very best today and always.`,
    );
    if (presetText) return;
    const contact =
      occ.category === 'personal'
        ? personalContacts.find((c) => c.id === occ.contactId)
        : businessContacts.find((c) => c.id === occ.contactId);
    setWishLoading(true);
    try {
      const res = await apiPost<{ subject?: string; body?: string }>('/api/ai/generate-message', {
        category: occ.category,
        contact: {
          name: occ.contactName,
          relationship: contact?.relationship || '',
          businessName: contact && 'businessName' in contact ? contact.businessName : '',
          memories: contact && 'memories' in contact ? contact.memories : '',
          businessNotes: contact && 'businessNotes' in contact ? contact.businessNotes : '',
        },
        occasion: {
          title: occ.title,
          occasionType: occ.occasionType,
          monthDay: occ.monthDay,
        },
        channel: occ.preferredChannel,
      });
      if (res.body) setWishText(res.body);
    } catch {
      // keep clean offline draft
    } finally {
      setWishLoading(false);
    }
  };

  const sendComposerWish = async (channel: ChannelType) => {
    if (!composerOcc) return;
    const contact =
      composerOcc.category === 'personal'
        ? personalContacts.find((c) => c.id === composerOcc.contactId)
        : businessContacts.find((c) => c.id === composerOcc.contactId);
    await openChannelIntent({
      channel,
      phone: contact?.phone,
      email: contact?.email,
      subject: composerOcc.title,
      body: wishText,
    });
    setComposerOcc(null);
  };

  const markTicketRead = async (id: string) => {
    if (!auth.currentUser) return;
    try {
      const token = await auth.currentUser.getIdToken();
      await fetch(`${API_BASE_URL}/api/support/tickets/${encodeURIComponent(id)}/read`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      await refreshSupport();
    } catch {
      // ignore
    }
  };

  const isProUser = Boolean(
    subscription &&
      subscription.plan !== 'free' &&
      subscription.status !== 'expired' &&
      new Date(subscription.expiresAtIso).getTime() > Date.now(),
  );

  const NoticeBanner = notice ? (
    <View
      style={{
        position: 'absolute',
        top: Math.max(insets.top, 20) + 12,
        left: 16,
        right: 16,
        zIndex: 90,
        backgroundColor: palette.card,
        borderColor: notice.tone === 'err' ? '#ef4444' : palette.teal,
        borderWidth: 1.5,
        borderRadius: 16,
        padding: 14,
        elevation: 12,
      }}
    >
      <Text style={{ color: palette.text, fontSize: 13, fontWeight: '700' }}>{notice.text}</Text>
    </View>
  ) : null;

  if (!bootReady || !authReady || (user && loadingWorkspace && !profile)) {
    return (
      <SafeAreaView
        style={{ flex: 1, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center', gap: 14 }}
      >
        <StatusBar style={palette.isDark ? 'light' : 'dark'} />
        <Image
          source={require('./assets/icon.png')}
          style={{ width: 88, height: 88, borderRadius: 24 }}
          resizeMode="cover"
        />
        <ActivityIndicator size="small" color={palette.teal} />
        <Text style={{ color: palette.textMuted, fontSize: 13, fontWeight: '700' }}>
          Remember. Reach. Stay Close.
        </Text>
      </SafeAreaView>
    );
  }

  if (!onboarded) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }} edges={['top', 'bottom']}>
        <StatusBar style={palette.isDark ? 'light' : 'dark'} />
        <OnboardingCarousel
          palette={palette}
          onFinish={() => {
            void AsyncStorage.setItem('@keepup_onboarded', 'true');
            setOnboarded(true);
          }}
        />
      </SafeAreaView>
    );
  }

  if (!permsDone) {
    return (
      <SafeAreaView
        style={{ flex: 1, backgroundColor: palette.bg, justifyContent: 'center', padding: 24 }}
        edges={['top', 'bottom']}
      >
        <StatusBar style={palette.isDark ? 'light' : 'dark'} />
        <View
          style={{
            backgroundColor: palette.card,
            borderColor: palette.cardBorder,
            borderWidth: 1,
            borderRadius: 24,
            padding: 24,
            gap: 16,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                backgroundColor: palette.tealSoft,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ShieldCheck size={22} color={palette.teal} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '800' }}>
                QUICK SETUP
              </Text>
              <Text style={{ color: palette.text, fontSize: 19, fontWeight: '800' }}>
                Enable Helpful Permissions
              </Text>
            </View>
          </View>

          {[
            { icon: Bell, title: 'Notifications', desc: 'Get reminded before birthdays & support replies.' },
            { icon: Users, title: 'Phone Contacts', desc: 'Import friends & clients with smart name matching.' },
            { icon: Camera, title: 'Camera & Mic', desc: 'Scan written lists or record voice memories.' },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <View
                key={item.title}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  padding: 12,
                  borderRadius: 14,
                  backgroundColor: palette.inputBg,
                }}
              >
                <Icon size={18} color={palette.teal} />
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.text, fontSize: 14, fontWeight: '700' }}>
                    {item.title}
                  </Text>
                  <Text style={{ color: palette.textMuted, fontSize: 12 }}>{item.desc}</Text>
                </View>
                <CheckCircle2 size={16} color={palette.teal} />
              </View>
            );
          })}

          <TouchableOpacity
            disabled={permsBusy}
            onPress={handleGrantPermissions}
            style={{
              backgroundColor: palette.teal,
              borderRadius: 14,
              paddingVertical: 15,
              alignItems: 'center',
            }}
          >
            <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800' }}>
              {permsBusy ? 'Setting up...' : 'Allow & Continue'}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => {
              void AsyncStorage.setItem('@keepup_perms_done', 'true');
              setPermsDone(true);
            }}
            style={{ alignItems: 'center', paddingVertical: 4 }}
          >
            <Text style={{ color: palette.textMuted, fontSize: 13, fontWeight: '600' }}>
              Skip for now
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }} edges={['top', 'bottom']}>
        <StatusBar style={palette.isDark ? 'light' : 'dark'} />
        {NoticeBanner}
        <AuthScreen palette={palette} onNotice={showNotice} />
      </SafeAreaView>
    );
  }

  if (profile && profile.categoryMode === 'unset') {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }} edges={['top', 'bottom']}>
        <StatusBar style={palette.isDark ? 'light' : 'dark'} />
        {NoticeBanner}
        <SetupScreen
          palette={palette}
          displayName={profile.displayName}
          onComplete={handleCompleteSetup}
        />
      </SafeAreaView>
    );
  }

  const screenTitles: Record<ScreenId, string> = {
    home: 'Home',
    contacts: 'Contacts',
    occasions: 'Calendar',
    messages: '120 Wishes',
    agent: 'AI Agent',
    settings: 'Settings',
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }} edges={['top']}>
      <StatusBar style={palette.isDark ? 'light' : 'dark'} />
      {NoticeBanner}

      {/* Top Native App Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 16,
          paddingVertical: 11,
          borderBottomWidth: 1,
          borderBottomColor: palette.cardBorder,
          backgroundColor: palette.navBg,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Image
            source={require('./assets/icon.png')}
            style={{ width: 34, height: 34, borderRadius: 10 }}
            resizeMode="cover"
          />
          <View>
            <Text style={{ color: palette.tealText, fontSize: 10, fontWeight: '800', letterSpacing: 1.2 }}>
              KEE PUP
            </Text>
            <Text style={{ color: palette.text, fontSize: 17, fontWeight: '900' }}>
              {screenTitles[activeScreen]}
            </Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TouchableOpacity
            onPress={() => setNotifModalOpen(true)}
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              backgroundColor: palette.card,
              borderColor: palette.cardBorder,
              borderWidth: 1,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Bell size={17} color={palette.text} />
            {unreadSupport > 0 && (
              <View
                style={{
                  position: 'absolute',
                  top: -4,
                  right: -4,
                  minWidth: 16,
                  height: 16,
                  borderRadius: 8,
                  backgroundColor: palette.teal,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingHorizontal: 4,
                }}
              >
                <Text style={{ color: '#fff', fontSize: 10, fontWeight: '900' }}>{unreadSupport}</Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            onPress={() => setMode(palette.isDark ? 'light' : 'dark')}
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              backgroundColor: palette.card,
              borderColor: palette.cardBorder,
              borderWidth: 1,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            {palette.isDark ? <Sun size={17} color="#fbbf24" /> : <Moon size={17} color={palette.teal} />}
          </TouchableOpacity>
        </View>
      </View>

      {publicConfig?.announcementEnabled && publicConfig.announcementBanner ? (
        <View
          style={{
            backgroundColor: palette.tealSoft,
            paddingHorizontal: 14,
            paddingVertical: 7,
            alignItems: 'center',
          }}
        >
          <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '700', textAlign: 'center' }}>
            {publicConfig.announcementBanner}
          </Text>
        </View>
      ) : null}

      {isOffline && (
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => user && void loadUserWorkspace(user)}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            backgroundColor: palette.tealSoft,
            paddingVertical: 8,
            paddingHorizontal: 14,
          }}
        >
          <WifiOff size={14} color={palette.teal} />
          <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '700' }}>
            Offline Mode · Tap to reconnect &amp; sync
          </Text>
        </TouchableOpacity>
      )}

      {/* Main Content */}
      <View style={{ flex: 1 }}>
        {activeScreen === 'home' && profile && (
          <DashboardTab
            palette={palette}
            profile={profile}
            subscription={subscription}
            publicConfig={publicConfig}
            personalContacts={personalContacts}
            businessContacts={businessContacts}
            occasions={occasions}
            onOpenComposer={(o) => void openComposer(o)}
            onOpenAgent={() => setActiveScreen('agent')}
            onOpenOccasions={() => setActiveScreen('occasions')}
            onOpenMessages={() => {
              setMessagesSubTab('library');
              setActiveScreen('messages');
            }}
            onOpenContacts={() => setActiveScreen('contacts')}
            onOpenSpeakNote={() => {
              setSpeakTargetId(personalContacts[0]?.id || businessContacts[0]?.id || '');
              setSpeakModalOpen(true);
            }}
            onOpenPlans={() => setActiveScreen('settings')}
            onNotice={showNotice}
          />
        )}
        {activeScreen === 'contacts' && (
          <ContactsTab
            palette={palette}
            uid={user.uid}
            personalContacts={personalContacts}
            businessContacts={businessContacts}
            onSaveContact={handleSaveContactOfflineAware}
            onQueueOfflineVoiceNote={handleQueueOfflineVoiceNote}
            onRefresh={() => loadUserWorkspace(user)}
            onOpenAdd={(cat) => {
              setAddCat(cat);
              setAddOpen(true);
            }}
            onNotice={showNotice}
          />
        )}
        {activeScreen === 'occasions' && (
          <OccasionsTab
            palette={palette}
            occasions={occasions}
            onOpenComposer={(o, preset) => void openComposer(o, preset)}
            onNotice={showNotice}
          />
        )}
        {activeScreen === 'messages' && profile && (
          <MessagesTab
            palette={palette}
            uid={user.uid}
            isProUser={isProUser}
            maxFreeTemplates={publicConfig?.freeLimits?.maxTemplates ?? 12}
            favoriteMessageIds={profile.favoriteMessageIds || []}
            personalContacts={personalContacts}
            businessContacts={businessContacts}
            scheduledTriggers={scheduledTriggers}
            initialSubTab={messagesSubTab}
            onToggleFavorite={handleToggleFavorite}
            onRefreshTriggers={() => loadUserWorkspace(user)}
            onUpgrade={() => setActiveScreen('settings')}
            onNotice={showNotice}
          />
        )}
        {activeScreen === 'agent' && profile && (
          <AgentTab
            palette={palette}
            profile={profile}
            personalContacts={personalContacts}
            businessContacts={businessContacts}
            occasions={occasions}
            onSaveExtracted={async (ext) => {
              await handleSaveContactOfflineAware({
                category: ext.category,
                name: ext.name,
                businessName: ext.businessName || ext.name,
                relationship: ext.relationship || 'Friend',
                importantDate: ext.importantDate || '01-01',
                importantDateLabel: ext.importantDateLabel || 'Birthday',
                notes: ext.notesOrMemories || '',
                phone: ext.phone || '',
                email: ext.email || '',
              });
              showNotice(`Saved ${ext.name}!`, 'ok');
            }}
            onNotice={showNotice}
          />
        )}
        {activeScreen === 'settings' && profile && (
          <SettingsTab
            palette={palette}
            profile={profile}
            subscription={subscription}
            publicConfig={publicConfig}
            expoPushToken={expoPushToken}
            supportTickets={supportTickets}
            onSaveProfile={handleSaveProfile}
            onRefreshWorkspace={() => loadUserWorkspace(user)}
            onRegisterPush={registerDevicePush}
            onRefreshSupport={refreshSupport}
            onMarkTicketRead={markTicketRead}
            onReplayOnboarding={() => setOnboarded(false)}
            onSignOut={() => signOut(auth)}
            onNotice={showNotice}
          />
        )}
      </View>

      {/* Web-Matched Native Bottom Nav with Floating (+) Center Glow Button & Safe Android Nav Bar Clearance */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          borderTopWidth: 1,
          borderTopColor: palette.cardBorder,
          backgroundColor: palette.navBg,
          paddingTop: 10,
          paddingBottom: Math.max(insets.bottom, 16) + 8,
          paddingHorizontal: 6,
          elevation: 14,
        }}
      >
        <TouchableOpacity
          onPress={() => setActiveScreen('home')}
          style={{ flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 }}
        >
          <Home size={20} color={activeScreen === 'home' ? palette.teal : palette.textMuted} />
          <Text
            style={{
              color: activeScreen === 'home' ? palette.tealText : palette.textMuted,
              fontSize: 10,
              fontWeight: activeScreen === 'home' ? '800' : '600',
            }}
          >
            Home
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setActiveScreen('contacts')}
          style={{ flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 }}
        >
          <Users size={20} color={activeScreen === 'contacts' ? palette.teal : palette.textMuted} />
          <Text
            style={{
              color: activeScreen === 'contacts' ? palette.tealText : palette.textMuted,
              fontSize: 10,
              fontWeight: activeScreen === 'contacts' ? '800' : '600',
            }}
          >
            Contacts
          </Text>
        </TouchableOpacity>

        {/* Center Raised Floating (+) Button matching Web Bottom Bar */}
        <View style={{ width: 68, alignItems: 'center', marginTop: -28 }}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => {
              triggerHapticPulse('tap');
              setAddOpen(true);
            }}
            style={{
              width: 54,
              height: 54,
              borderRadius: 27,
              backgroundColor: palette.teal,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: 3,
              borderColor: palette.navBg,
              elevation: 10,
            }}
          >
            <Plus size={26} color="#fff" />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          onPress={() => setActiveScreen('occasions')}
          style={{ flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 }}
        >
          <Calendar size={20} color={activeScreen === 'occasions' ? palette.teal : palette.textMuted} />
          <Text
            style={{
              color: activeScreen === 'occasions' ? palette.tealText : palette.textMuted,
              fontSize: 10,
              fontWeight: activeScreen === 'occasions' ? '800' : '600',
            }}
          >
            Calendar
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setMoreSheetOpen(true)}
          style={{ flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 }}
        >
          <Menu
            size={20}
            color={
              activeScreen === 'messages' || activeScreen === 'agent' || activeScreen === 'settings'
                ? palette.teal
                : palette.textMuted
            }
          />
          <Text
            style={{
              color:
                activeScreen === 'messages' || activeScreen === 'agent' || activeScreen === 'settings'
                  ? palette.tealText
                  : palette.textMuted,
              fontSize: 10,
              fontWeight:
                activeScreen === 'messages' || activeScreen === 'agent' || activeScreen === 'settings'
                  ? '800'
                  : '600',
            }}
          >
            More
          </Text>
        </TouchableOpacity>
      </View>

      {/* "More" Native Navigation Bottom Sheet */}
      <Modal visible={moreSheetOpen} transparent animationType="slide">
        <TouchableOpacity
          activeOpacity={1}
          onPress={() => setMoreSheetOpen(false)}
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}
        >
          <View
            style={{
              backgroundColor: palette.card,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              paddingBottom: Math.max(insets.bottom, 20) + 8,
              gap: 10,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <Text style={{ color: palette.text, fontSize: 17, fontWeight: '900' }}>
                More Tools &amp; Features
              </Text>
              <TouchableOpacity onPress={() => setMoreSheetOpen(false)}>
                <X size={20} color={palette.textMuted} />
              </TouchableOpacity>
            </View>

            {[
              {
                label: '120 Wishes Library',
                sub: isProUser ? 'All 120 templates unlocked' : '12 Free templates across 12 categories',
                icon: BookOpen,
                onPress: () => {
                  setMessagesSubTab('library');
                  setActiveScreen('messages');
                },
              },
              {
                label: 'Scheduled Auto-Triggers',
                sub: `${scheduledTriggers.length} automated wishes armed`,
                icon: Clock,
                onPress: () => {
                  setMessagesSubTab('triggers');
                  setActiveScreen('messages');
                },
              },
              {
                label: 'Kee Pup AI Agent',
                sub: 'Add contacts or craft messages via chat',
                icon: Sparkles,
                onPress: () => setActiveScreen('agent'),
              },
              {
                label: 'Settings, Plans & Support',
                sub: `Account, ${publicConfig?.trialDays ?? 7}-Day Trial & Help Desk`,
                icon: Settings,
                onPress: () => setActiveScreen('settings'),
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <TouchableOpacity
                  key={item.label}
                  onPress={() => {
                    setMoreSheetOpen(false);
                    item.onPress();
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    backgroundColor: palette.inputBg,
                    borderRadius: 15,
                    padding: 14,
                  }}
                >
                  <View
                    style={{
                      width: 40,
                      height: 40,
                      borderRadius: 12,
                      backgroundColor: palette.tealSoft,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Icon size={18} color={palette.teal} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: palette.text, fontSize: 14, fontWeight: '800' }}>
                      {item.label}
                    </Text>
                    <Text style={{ color: palette.textMuted, fontSize: 11 }}>{item.sub}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Speak Voice Note Memory Quick Modal */}
      <Modal visible={speakModalOpen} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: palette.card,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 22,
              paddingBottom: Math.max(insets.bottom, 22),
              gap: 14,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: palette.text, fontSize: 17, fontWeight: '900' }}>
                Speak Offline Voice Memory
              </Text>
              <TouchableOpacity onPress={() => setSpeakModalOpen(false)}>
                <X size={20} color={palette.textMuted} />
              </TouchableOpacity>
            </View>
            <Text style={{ color: palette.textMuted, fontSize: 12 }}>
              Record a quick memory about someone — works even offline and transcribes into their profile!
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {[...personalContacts, ...businessContacts].slice(0, 15).map((c) => (
                <TouchableOpacity
                  key={c.id}
                  onPress={() => setSpeakTargetId(c.id)}
                  style={{
                    paddingHorizontal: 11,
                    paddingVertical: 7,
                    borderRadius: 10,
                    backgroundColor: speakTargetId === c.id ? palette.teal : palette.inputBg,
                  }}
                >
                  <Text
                    style={{
                      color: speakTargetId === c.id ? '#fff' : palette.text,
                      fontSize: 12,
                      fontWeight: '700',
                    }}
                  >
                    {c.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
            <TouchableOpacity
              onPress={async () => {
                if (!speakRecActive) {
                  try {
                    await startVoiceNoteRecording();
                    setSpeakRecActive(true);
                    triggerHapticPulse('tap');
                  } catch (err) {
                    showNotice(err instanceof Error ? err.message : 'Microphone permission required.', 'err');
                  }
                } else {
                  setSpeakRecActive(false);
                  const audio = await stopVoiceNoteRecording();
                  const pTarget = personalContacts.find((c) => c.id === speakTargetId);
                  const bTarget = businessContacts.find((c) => c.id === speakTargetId);
                  const target = pTarget || bTarget;
                  if (!audio || !target) return;
                  const cat: ContactCategory = pTarget ? 'personal' : 'business';
                  try {
                    const res = await apiPost<{ transcript?: string }>('/api/ai/transcribe', {
                      audioBase64: audio.base64,
                      mimeType: audio.mimeType,
                    });
                    if (res.transcript) {
                      await updateContactMobile(
                        user.uid,
                        cat,
                        target.id,
                        cat === 'personal'
                          ? { memories: res.transcript }
                          : { businessNotes: res.transcript },
                      );
                      await loadUserWorkspace(user);
                      setSpeakModalOpen(false);
                      showNotice(`Voice note saved to ${target.name}!`, 'ok');
                    }
                  } catch {
                    await handleQueueOfflineVoiceNote(cat, target.id, target.name, audio);
                    setSpeakModalOpen(false);
                    showNotice(`Queued offline! Will transcribe to ${target.name} when online.`, 'ok');
                  }
                }
              }}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                backgroundColor: speakRecActive ? '#ef4444' : palette.teal,
                borderRadius: 14,
                paddingVertical: 15,
              }}
            >
              <Mic size={18} color="#fff" />
              <Text style={{ color: '#fff', fontSize: 15, fontWeight: '800' }}>
                {speakRecActive ? 'Stop & Transcribe Memory' : 'Start Recording'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Notifications & Support Modal (Clears Android Bottom Nav Cleanly) */}
      <Modal visible={notifModalOpen} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: palette.card,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              paddingBottom: Math.max(insets.bottom, 22) + 8,
              maxHeight: '78%',
              gap: 12,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: palette.text, fontSize: 17, fontWeight: '900' }}>
                Notifications &amp; Support
              </Text>
              <TouchableOpacity onPress={() => setNotifModalOpen(false)}>
                <X size={20} color={palette.textMuted} />
              </TouchableOpacity>
            </View>
            <ScrollView contentContainerStyle={{ gap: 10 }}>
              {supportTickets
                .filter((t) => Boolean(t.adminReply))
                .map((t) => (
                  <TouchableOpacity
                    key={t.id}
                    onPress={async () => {
                      setNotifModalOpen(false);
                      if (!t.userReadReply) await markTicketRead(t.id);
                      setActiveScreen('settings');
                    }}
                    style={{
                      backgroundColor: t.userReadReply ? palette.inputBg : palette.tealSoft,
                      borderRadius: 14,
                      padding: 13,
                      gap: 4,
                    }}
                  >
                    <Text style={{ color: palette.text, fontSize: 13, fontWeight: '800' }}>
                      Support Reply: {t.subject}
                    </Text>
                    <Text style={{ color: palette.textMuted, fontSize: 12 }}>{t.adminReply}</Text>
                  </TouchableOpacity>
                ))}
              {supportTickets.filter((t) => Boolean(t.adminReply)).length === 0 && (
                <Text style={{ color: palette.textMuted, fontSize: 13 }}>
                  No new support replies yet. Check Calendar for your upcoming reminders!
                </Text>
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Add Contact Modal */}
      <Modal visible={addOpen} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: palette.card,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              paddingBottom: Math.max(insets.bottom, 20) + 8,
              gap: 11,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: palette.text, fontSize: 17, fontWeight: '900' }}>Add Contact</Text>
              <TouchableOpacity onPress={() => setAddOpen(false)}>
                <X size={20} color={palette.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['personal', 'business'] as ContactCategory[]).map((c) => (
                <TouchableOpacity
                  key={c}
                  onPress={() => setAddCat(c)}
                  style={{
                    flex: 1,
                    paddingVertical: 9,
                    borderRadius: 10,
                    alignItems: 'center',
                    backgroundColor: addCat === c ? palette.teal : palette.inputBg,
                  }}
                >
                  <Text style={{ color: addCat === c ? '#fff' : palette.text, fontWeight: '700', fontSize: 12 }}>
                    {c === 'personal' ? 'Personal' : 'Business'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <TextInput
              value={addName}
              onChangeText={setAddName}
              placeholder="Full name"
              placeholderTextColor={palette.textMuted}
              style={{ backgroundColor: palette.inputBg, color: palette.text, borderRadius: 12, padding: 12 }}
            />
            <TextInput
              value={addRel}
              onChangeText={setAddRel}
              placeholder={addCat === 'personal' ? 'Relationship (e.g., Friend, Mom)' : 'Role / Company'}
              placeholderTextColor={palette.textMuted}
              style={{ backgroundColor: palette.inputBg, color: palette.text, borderRadius: 12, padding: 12 }}
            />
            <TextInput
              value={addDate}
              onChangeText={setAddDate}
              placeholder="Important Date (MM-DD, e.g. 08-15)"
              placeholderTextColor={palette.textMuted}
              style={{ backgroundColor: palette.inputBg, color: palette.text, borderRadius: 12, padding: 12 }}
            />
            <TextInput
              value={addPhone}
              onChangeText={setAddPhone}
              placeholder="Phone / WhatsApp (optional)"
              placeholderTextColor={palette.textMuted}
              keyboardType="phone-pad"
              style={{ backgroundColor: palette.inputBg, color: palette.text, borderRadius: 12, padding: 12 }}
            />
            <TextInput
              value={addEmail}
              onChangeText={setAddEmail}
              placeholder="Email (optional)"
              placeholderTextColor={palette.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              style={{ backgroundColor: palette.inputBg, color: palette.text, borderRadius: 12, padding: 12 }}
            />

            <TouchableOpacity
              disabled={addSaving || !addName.trim()}
              onPress={handleAddContactModal}
              style={{
                backgroundColor: palette.teal,
                borderRadius: 13,
                paddingVertical: 14,
                alignItems: 'center',
              }}
            >
              <Text style={{ color: '#fff', fontSize: 14, fontWeight: '800' }}>
                {addSaving ? 'Saving...' : 'Save Contact'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* AI Wish Composer Modal (with 12 Offline Templates + Native Android Share) */}
      <Modal visible={Boolean(composerOcc)} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: palette.card,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              paddingBottom: Math.max(insets.bottom, 20) + 8,
              gap: 12,
            }}
          >
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={{ color: palette.text, fontSize: 16, fontWeight: '900', flex: 1 }}>
                {composerOcc?.title}
              </Text>
              <TouchableOpacity onPress={() => setComposerOcc(null)}>
                <X size={20} color={palette.textMuted} />
              </TouchableOpacity>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {OFFLINE_TEMPLATES.map((tpl) => (
                <TouchableOpacity
                  key={tpl.label}
                  onPress={() =>
                    setWishText(tpl.text.replace('[Name]', composerOcc?.contactName || 'Friend'))
                  }
                  style={{
                    backgroundColor: palette.inputBg,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                    borderRadius: 10,
                  }}
                >
                  <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '700' }}>
                    {tpl.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            {wishLoading && <ActivityIndicator size="small" color={palette.teal} />}

            <TextInput
              value={wishText}
              onChangeText={setWishText}
              multiline
              numberOfLines={4}
              style={{
                backgroundColor: palette.inputBg,
                color: palette.text,
                borderRadius: 14,
                padding: 13,
                minHeight: 110,
                textAlignVertical: 'top',
                fontSize: 14,
              }}
            />

            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['whatsapp', 'sms', 'email'] as ChannelType[]).map((ch) => (
                <TouchableOpacity
                  key={ch}
                  onPress={() => void sendComposerWish(ch)}
                  style={{
                    flex: 1,
                    backgroundColor: ch === 'whatsapp' ? palette.teal : palette.tealSoft,
                    borderRadius: 12,
                    paddingVertical: 12,
                    alignItems: 'center',
                  }}
                >
                  <Text
                    style={{
                      color: ch === 'whatsapp' ? '#fff' : palette.tealText,
                      fontSize: 12,
                      fontWeight: '800',
                      textTransform: 'uppercase',
                    }}
                  >
                    {ch}
                  </Text>
                </TouchableOpacity>
              ))}
              <TouchableOpacity
                onPress={() => void Share.share({ message: wishText })}
                style={{
                  backgroundColor: palette.inputBg,
                  borderRadius: 12,
                  paddingHorizontal: 14,
                  justifyContent: 'center',
                }}
              >
                <Share2 size={17} color={palette.teal} />
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
