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
  Calendar,
  Camera,
  CheckCircle2,
  Home,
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
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { OnboardingCarousel } from './src/components/OnboardingCarousel';
import { API_BASE_URL } from './src/config';
import { auth, db } from './src/firebase';
import { AgentTab } from './src/screens/AgentTab';
import { AuthScreen } from './src/screens/AuthScreen';
import { ContactsTab, type SaveContactInput } from './src/screens/ContactsTab';
import { DashboardTab } from './src/screens/DashboardTab';
import { OFFLINE_TEMPLATES, OccasionsTab } from './src/screens/OccasionsTab';
import { SettingsTab, type MobileSupportTicket } from './src/screens/SettingsTab';
import { SetupScreen } from './src/screens/SetupScreen';
import {
  apiPost,
  loadOfflineCache,
  saveBusinessContact,
  saveOfflineCache,
  savePersonalContact,
  syncWorkspaceOnline,
  fetchPublicConfig,
} from './src/services/api';
import {
  openChannelIntent,
  requestAndroidNotificationPermission,
  scheduleOfflineOccasionReminders,
} from './src/services/native';
import { useAuroraTheme } from './src/theme';
import type {
  BusinessContact,
  CategoryMode,
  ChannelType,
  ContactCategory,
  PersonalContact,
  SpecialOccasion,
  UserProfile,
  UserSubscription,
} from './src/types';

WebBrowser.maybeCompleteAuthSession();

type TabId = 'home' | 'contacts' | 'agent' | 'occasions' | 'settings';

export default function App() {
  return (
    <SafeAreaProvider style={{ flex: 1, backgroundColor: '#040d11' }}>
      <KeePupNativeApp />
    </SafeAreaProvider>
  );
}

function KeePupNativeApp() {
  const { palette, setMode } = useAuroraTheme('auto');

  const [bootReady, setBootReady] = useState(false);
  const [onboarded, setOnboarded] = useState(false);
  const [permsDone, setPermsDone] = useState(false);
  const [permsBusy, setPermsBusy] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [isOffline, setIsOffline] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [personalContacts, setPersonalContacts] = useState<PersonalContact[]>([]);
  const [businessContacts, setBusinessContacts] = useState<BusinessContact[]>([]);
  const [occasions, setOccasions] = useState<SpecialOccasion[]>([]);

  const [supportTickets, setSupportTickets] = useState<MobileSupportTicket[]>([]);
  const [unreadSupport, setUnreadSupport] = useState(0);
  const [notifModalOpen, setNotifModalOpen] = useState(false);
  const [publicConfig, setPublicConfig] = useState<{
    trialDays?: number;
    monthlyPriceUsd?: number;
    annualPriceUsd?: number;
    announcementBanner?: string;
    announcementEnabled?: boolean;
    featureHighlights?: string[];
  } | null>(null);

  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [notice, setNotice] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);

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

    const notifSub = Notifications.addNotificationResponseReceivedListener(() => {
      setActiveTab('occasions');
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
  }, []);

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
      if (!raw) return;
      const pending = JSON.parse(raw) as SaveContactInput[];
      if (!Array.isArray(pending) || pending.length === 0) return;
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
            giftIdeas: '',
            location: '',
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
          });
        }
      }
      await AsyncStorage.removeItem(`@keepup_offline_queue_${uid}`);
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
        setIsOffline(false);

        await saveOfflineCache(firebaseUser.uid, ws);
        void scheduleOfflineOccasionReminders(ws.occasions);
        void refreshSupport();
      } catch (err) {
        const cached = await loadOfflineCache<{
          profile: UserProfile;
          subscription: UserSubscription | null;
          personalContacts: PersonalContact[];
          businessContacts: BusinessContact[];
          occasions: SpecialOccasion[];
        }>(firebaseUser.uid);
        if (cached) {
          setProfile(cached.profile);
          setSubscription(cached.subscription);
          setPersonalContacts(cached.personalContacts);
          setBusinessContacts(cached.businessContacts);
          setOccasions(cached.occasions);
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
    [flushOfflineQueue, refreshSupport, showNotice],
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
      }
      setAuthReady(true);
    });
    return unsub;
  }, [loadUserWorkspace]);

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
          giftIdeas: '',
          location: '',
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
        });
      }
      if (!options?.skipReload) {
        await loadUserWorkspace(user);
      }
    } catch {
      // Queue locally for offline use & sync when back online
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
        status: 'upcoming',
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
          },
        ];
        setPersonalContacts(nextP);
        await saveOfflineCache(user.uid, {
          profile,
          subscription,
          personalContacts: nextP,
          businessContacts,
          occasions: nextOccs,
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
          },
        ];
        setBusinessContacts(nextB);
        await saveOfflineCache(user.uid, {
          profile,
          subscription,
          personalContacts,
          businessContacts: nextB,
          occasions: nextOccs,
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
      await requestAndroidNotificationPermission().catch(() => false);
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

  const NoticeBanner = notice ? (
    <View
      style={{
        position: 'absolute',
        top: 52,
        left: 16,
        right: 16,
        zIndex: 80,
        backgroundColor: palette.card,
        borderColor: notice.tone === 'err' ? '#ef4444' : palette.teal,
        borderWidth: 1.5,
        borderRadius: 16,
        padding: 14,
        elevation: 8,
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
            { icon: Bell, title: 'Notifications', desc: 'Get reminded 2 days before birthdays & milestones.' },
            { icon: Users, title: 'Phone Contacts', desc: 'Import friends and clients in one tap.' },
            { icon: Camera, title: 'Camera', desc: 'Snap handwritten lists or business cards with AI.' },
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

  const navItems: Array<{ id: TabId; label: string; icon: typeof Home }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'contacts', label: 'Contacts', icon: Users },
    { id: 'agent', label: 'AI Agent', icon: Sparkles },
    { id: 'occasions', label: 'Occasions', icon: Calendar },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: palette.bg }} edges={['top', 'bottom']}>
      <StatusBar style={palette.isDark ? 'light' : 'dark'} />
      {NoticeBanner}

      {/* Top Native App Header */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 16,
          paddingVertical: 12,
          borderBottomWidth: 1,
          borderBottomColor: palette.cardBorder,
          backgroundColor: palette.navBg,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Image
            source={require('./assets/icon.png')}
            style={{ width: 36, height: 36, borderRadius: 10 }}
            resizeMode="cover"
          />
          <View>
            <Text style={{ color: palette.tealText, fontSize: 10, fontWeight: '800', letterSpacing: 1.2 }}>
              KEE PUP
            </Text>
            <Text style={{ color: palette.text, fontSize: 17, fontWeight: '900' }}>
              {navItems.find((n) => n.id === activeTab)?.label}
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

          <TouchableOpacity
            onPress={() => setAddOpen(true)}
            style={{
              width: 38,
              height: 38,
              borderRadius: 12,
              backgroundColor: palette.teal,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Plus size={18} color="#fff" />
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
            Offline Mode · Tap here to reconnect &amp; sync
          </Text>
        </TouchableOpacity>
      )}

      {/* Main Content */}
      <View style={{ flex: 1 }}>
        {activeTab === 'home' && profile && (
          <DashboardTab
            palette={palette}
            profile={profile}
            subscription={subscription}
            publicConfig={publicConfig}
            personalContacts={personalContacts}
            businessContacts={businessContacts}
            occasions={occasions}
            onOpenComposer={(o) => void openComposer(o)}
            onOpenAgent={() => setActiveTab('agent')}
            onOpenOccasions={() => setActiveTab('occasions')}
            onOpenPlans={() => setActiveTab('settings')}
            onNotice={showNotice}
          />
        )}
        {activeTab === 'contacts' && (
          <ContactsTab
            palette={palette}
            personalContacts={personalContacts}
            businessContacts={businessContacts}
            onSaveContact={handleSaveContactOfflineAware}
            onRefresh={() => loadUserWorkspace(user)}
            onOpenAdd={(cat) => {
              setAddCat(cat);
              setAddOpen(true);
            }}
            onNotice={showNotice}
          />
        )}
        {activeTab === 'agent' && profile && (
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
        {activeTab === 'occasions' && (
          <OccasionsTab
            palette={palette}
            occasions={occasions}
            onOpenComposer={(o, preset) => void openComposer(o, preset)}
            onNotice={showNotice}
          />
        )}
        {activeTab === 'settings' && profile && (
          <SettingsTab
            palette={palette}
            profile={profile}
            subscription={subscription}
            publicConfig={publicConfig}
            supportTickets={supportTickets}
            onSaveProfile={handleSaveProfile}
            onRefreshSupport={refreshSupport}
            onMarkTicketRead={markTicketRead}
            onReplayOnboarding={() => setOnboarded(false)}
            onSignOut={() => signOut(auth)}
            onNotice={showNotice}
          />
        )}
      </View>

      {/* Bottom Native Tab Bar */}
      <View
        style={{
          flexDirection: 'row',
          borderTopWidth: 1,
          borderTopColor: palette.cardBorder,
          backgroundColor: palette.navBg,
          paddingTop: 8,
          paddingBottom: 8,
        }}
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <TouchableOpacity
              key={item.id}
              onPress={() => setActiveTab(item.id)}
              style={{ flex: 1, alignItems: 'center', gap: 3, paddingVertical: 4 }}
            >
              <Icon size={20} color={active ? palette.teal : palette.textMuted} />
              <Text
                style={{
                  color: active ? palette.tealText : palette.textMuted,
                  fontSize: 10,
                  fontWeight: active ? '800' : '600',
                }}
              >
                {item.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* Notifications & Support Modal */}
      <Modal visible={notifModalOpen} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: palette.card,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
              maxHeight: '75%',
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
                      setActiveTab('settings');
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
                  No new support replies yet. Check Occasions for your upcoming reminders!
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

      {/* AI Wish Composer Modal (with Offline Templates + Native Android Share) */}
      <Modal visible={Boolean(composerOcc)} transparent animationType="slide">
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' }}>
          <View
            style={{
              backgroundColor: palette.card,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              padding: 20,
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
