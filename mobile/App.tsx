import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { makeRedirectUri } from 'expo-auth-session';
import * as Google from 'expo-auth-session/providers/google';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from 'firebase/auth';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import {
  Bell,
  Briefcase,
  Calendar,
  Camera,
  Gift,
  Heart,
  Home,
  LogOut,
  MessageSquare,
  Moon,
  Plus,
  Search,
  Send,
  Settings,
  Share2,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { OnboardingCarousel } from './src/components/OnboardingCarousel';
import { auth, db } from './src/firebase';
import {
  apiPost,
  ensureFreeTrial,
  ensureUserProfile,
  fetchPublicConfig,
  loadOfflineCache,
  loadWorkspace,
  removeContact,
  saveBusinessContact,
  saveOfflineCache,
  savePersonalContact,
} from './src/services/api';
import {
  importPhoneContacts,
  openChannelIntent,
  pickImageForScanner,
  playBase64Audio,
  scheduleLocalReminder,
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

type TabId = 'home' | 'contacts' | 'occasions' | 'ai' | 'settings';

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (this.state.error) {
      return (
        <SafeAreaView style={{ flex: 1, backgroundColor: '#040d11', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: '#091b22', borderRadius: 16, padding: 20, borderWidth: 1, borderColor: 'rgba(20,184,166,0.3)', gap: 12 }}>
            <Text style={{ color: '#5eead4', fontSize: 13, fontWeight: '800' }}>KEE PUP · RECOVERY</Text>
            <Text style={{ color: '#f1f5f9', fontSize: 16, fontWeight: '700' }}>Something went wrong</Text>
            <Text style={{ color: '#94a3b8', fontSize: 12 }}>{this.state.error.message}</Text>
            <TouchableOpacity
              onPress={() => this.setState({ error: null })}
              style={{ backgroundColor: '#14b8a6', borderRadius: 10, paddingVertical: 12, alignItems: 'center' }}
            >
              <Text style={{ color: '#fff', fontWeight: '700' }}>Try Again</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      );
    }
    return this.props.children;
  }
}

function GoogleSignInButton({
  androidClientId,
  webClientId,
  inputBg,
  cardBorder,
  textColor,
}: {
  androidClientId: string;
  webClientId: string;
  inputBg: string;
  cardBorder: string;
  textColor: string;
}) {
  const [req, res, promptAsync] = Google.useIdTokenAuthRequest({
    androidClientId: androidClientId || undefined,
    webClientId: webClientId || undefined,
    redirectUri: makeRedirectUri({
      native: 'com.sahelzlabs.keepup:/oauthredirect',
    }),
  });

  useEffect(() => {
    if (res?.type === 'success') {
      const idToken = res.params?.id_token;
      if (idToken) {
        const cred = GoogleAuthProvider.credential(idToken);
        void signInWithCredential(auth, cred).catch((err) => {
          Alert.alert('Google Sign-In Failed', err instanceof Error ? err.message : 'Try again.');
        });
      }
    }
  }, [res]);

  return (
    <TouchableOpacity
      onPress={() => void promptAsync()}
      disabled={!req}
      style={[
        styles.primaryBtn,
        {
          backgroundColor: inputBg,
          borderWidth: 1,
          borderColor: cardBorder,
        },
      ]}
    >
      <Text style={{ color: textColor, fontSize: 14, fontWeight: '700' }}>
        Continue with Google
      </Text>
    </TouchableOpacity>
  );
}

export default function App() {
  return (
    <SafeAreaProvider style={{ flex: 1, backgroundColor: '#040d11' }}>
      <AppErrorBoundary>
        <KeePupMobile />
      </AppErrorBoundary>
    </SafeAreaProvider>
  );
}

function KeePupMobile() {
  const { palette, mode, setMode } = useAuroraTheme('auto');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const [briefingBusy, setBriefingBusy] = useState(false);
  const [isOffline, setIsOffline] = useState(false);
  const [mobileTourStep, setMobileTourStep] = useState<number | null>(null);
  const [shareCardOcc, setShareCardOcc] = useState<SpecialOccasion | null>(null);
  const [quickLogTarget, setQuickLogTarget] = useState<{
    category: ContactCategory;
    id: string;
    name: string;
  } | null>(null);
  const [quickLogNote, setQuickLogNote] = useState('');
  const [publicConfig, setPublicConfig] = useState<{
    trialDays?: number;
    monthlyPriceUsd?: number;
    annualPriceUsd?: number;
    freeLimits?: {
      maxContacts?: number;
      maxAiCallsPerDay?: number;
      allowWhatsAppHandoff?: boolean;
      allowVoiceBriefing?: boolean;
      allowCameraScan?: boolean;
    };
  } | null>(null);

  const googleAndroidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || '';
  const googleWebClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || '';

  useEffect(() => {
    void AsyncStorage.getItem('@keepup_onboarded').then((val) => {
      setOnboarded(val === 'true');
    });
  }, []);

  // Auth form
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);

  // Workspace state
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [personalContacts, setPersonalContacts] = useState<PersonalContact[]>([]);
  const [businessContacts, setBusinessContacts] = useState<BusinessContact[]>([]);
  const [occasions, setOccasions] = useState<SpecialOccasion[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const [tab, setTab] = useState<TabId>('home');
  const [contactScope, setContactScope] = useState<ContactCategory>('personal');
  const [searchQuery, setSearchQuery] = useState('');

  // Quick Add Modal
  const [addOpen, setAddOpen] = useState(false);
  const [addCat, setAddCat] = useState<ContactCategory>('personal');
  const [newName, setNewName] = useState('');
  const [newRel, setNewRel] = useState('');
  const [newDate, setNewDate] = useState('01-15');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [savingContact, setSavingContact] = useState(false);

  // AI Agent
  const [aiInput, setAiInput] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiMessages, setAiMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([
    {
      role: 'assistant',
      text: 'Hi! Tell me a friend or client to remember (e.g. "Maya Lin, best friend, birthday Dec 22, loves matcha") or tap Camera Scan in Contacts.',
    },
  ]);

  // Promo code
  const [promoCode, setPromoCode] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);

  const syncAll = useCallback(async (u: User) => {
    const cfg = await fetchPublicConfig();
    if (cfg) setPublicConfig(cfg);
    try {
      const prof = await ensureUserProfile(
        u.uid,
        u.email || '',
        u.displayName || '',
        u.photoURL || '',
      );
      setProfile(prof);
      const ws = await loadWorkspace(u.uid);
      const sub = ws.subscription || (await ensureFreeTrial(u.uid));
      setSubscription(sub);
      setPersonalContacts(ws.personalContacts);
      setBusinessContacts(ws.businessContacts);
      setOccasions(ws.occasions);
      if (prof.categoryMode === 'business') setContactScope('business');
      setIsOffline(false);
      await saveOfflineCache(u.uid, {
        profile: prof,
        subscription: sub,
        personalContacts: ws.personalContacts,
        businessContacts: ws.businessContacts,
        occasions: ws.occasions,
      });
      void AsyncStorage.getItem('@keepup_mobile_tour_done').then((done) => {
        if (done !== 'true') setMobileTourStep(0);
      });
      void scheduleOfflineOccasionReminders(ws.occasions);
    } catch (err) {
      const cached = await loadOfflineCache<{
        profile: UserProfile;
        subscription: UserSubscription;
        personalContacts: PersonalContact[];
        businessContacts: BusinessContact[];
        occasions: SpecialOccasion[];
      }>(u.uid);
      if (cached) {
        setProfile(cached.profile);
        setSubscription(cached.subscription);
        setPersonalContacts(cached.personalContacts || []);
        setBusinessContacts(cached.businessContacts || []);
        setOccasions(cached.occasions || []);
        setIsOffline(true);
        void scheduleOfflineOccasionReminders(cached.occasions || []);
      } else {
        throw err;
      }
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        try {
          await syncAll(u);
        } catch (err) {
          Alert.alert('Sync Error', err instanceof Error ? err.message : 'Unable to load data.');
        }
      } else {
        setProfile(null);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [syncAll]);

  const onRefresh = async () => {
    if (!user) return;
    setRefreshing(true);
    try {
      await syncAll(user);
    } finally {
      setRefreshing(false);
    }
  };

  const handleAuth = async () => {
    if (!acceptedLegal) {
      Alert.alert(
        'Accept Privacy & Terms',
        'Please review and accept our Privacy Policy and Terms of Service before continuing.',
      );
      return;
    }
    if (!email.trim() || password.length < 6) {
      Alert.alert('Check Details', 'Enter a valid email and a password of at least 6 characters.');
      return;
    }
    setAuthBusy(true);
    try {
      if (isSignUp) {
        await createUserWithEmailAndPassword(auth, email.trim(), password);
      } else {
        await signInWithEmailAndPassword(auth, email.trim(), password);
      }
    } catch (err) {
      Alert.alert('Authentication Failed', err instanceof Error ? err.message : 'Try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleChooseMode = async (chosen: CategoryMode) => {
    if (!user || !profile) return;
    await updateDoc(doc(db, 'users', user.uid), {
      categoryMode: chosen,
      updatedAt: serverTimestamp(),
    });
    setProfile({ ...profile, categoryMode: chosen });
    if (chosen === 'business') setContactScope('business');
  };

  const handleAddContact = async () => {
    if (!user || !newName.trim()) {
      Alert.alert('Name required', 'Please enter a contact name.');
      return;
    }
    const maxFree = publicConfig?.freeLimits?.maxContacts ?? 5;
    if (
      subscription?.plan === 'free' &&
      personalContacts.length + businessContacts.length >= maxFree
    ) {
      Alert.alert(
        'Free Plan Limit Reached',
        `Free accounts include up to ${maxFree} contacts. Upgrade to Pro ($${(publicConfig?.monthlyPriceUsd ?? 1.5).toFixed(2)}/mo or ${publicConfig?.trialDays ?? 7}-day trial) for unlimited contacts!`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Upgrade',
            onPress: () => {
              setAddOpen(false);
              setTab('settings');
            },
          },
        ],
      );
      return;
    }
    setSavingContact(true);
    try {
      if (addCat === 'personal') {
        await savePersonalContact(user.uid, {
          name: newName.trim(),
          relationship: newRel.trim() || 'Friend',
          importantDate: /^\d{2}-\d{2}$/.test(newDate.trim()) ? newDate.trim() : '01-01',
          importantDateLabel: 'Birthday',
          importantDateYear: '',
          memories: newNotes.trim(),
          phone: newPhone.trim(),
          email: newEmail.trim(),
          socialMedia: '',
          giftIdeas: '',
          location: '',
        });
      } else {
        await saveBusinessContact(user.uid, {
          name: newName.trim(),
          businessName: newName.trim(),
          relationship: newRel.trim() || 'Client',
          importantDate: /^\d{2}-\d{2}$/.test(newDate.trim()) ? newDate.trim() : '01-01',
          importantDateLabel: 'Client Milestone',
          importantDateYear: '',
          businessNotes: newNotes.trim(),
          phone: newPhone.trim(),
          email: newEmail.trim(),
          channels: '',
          accountTier: 'Standard',
        });
      }
      setAddOpen(false);
      setNewName('');
      setNewRel('');
      setNewEmail('');
      setNewPhone('');
      setNewNotes('');
      await syncAll(user);
    } catch (err) {
      Alert.alert('Save Failed', err instanceof Error ? err.message : 'Could not save contact.');
    } finally {
      setSavingContact(false);
    }
  };

  const handleImportFromPhone = async () => {
    if (!user) return;
    try {
      const list = await importPhoneContacts(25);
      if (list.length === 0) {
        Alert.alert('No Contacts', 'No contacts with names were found on this device.');
        return;
      }
      Alert.alert(
        'Import Phone Contacts',
        `Import ${list.length} contacts from your phone into ${contactScope.toUpperCase()}?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Import',
            onPress: async () => {
              let count = 0;
              for (const item of list) {
                if (contactScope === 'personal') {
                  await savePersonalContact(user.uid, {
                    name: item.name,
                    relationship: 'Friend',
                    importantDate: item.importantDate,
                    importantDateLabel: 'Birthday',
                    importantDateYear: '',
                    memories: '',
                    phone: item.phone,
                    email: item.email,
                    socialMedia: '',
                    giftIdeas: '',
                    location: '',
                  });
                } else {
                  await saveBusinessContact(user.uid, {
                    name: item.name,
                    businessName: item.name,
                    relationship: 'Client',
                    importantDate: item.importantDate,
                    importantDateLabel: 'Milestone',
                    importantDateYear: '',
                    businessNotes: '',
                    phone: item.phone,
                    email: item.email,
                    channels: '',
                    accountTier: 'Standard',
                  });
                }
                count += 1;
              }
              await syncAll(user);
              Alert.alert('Imported', `Added ${count} contacts from your phone.`);
            },
          },
        ],
      );
    } catch (err) {
      Alert.alert('Contacts Error', err instanceof Error ? err.message : 'Permission denied.');
    }
  };

  const handleCameraScan = async () => {
    if (!user) return;
    try {
      const img = await pickImageForScanner();
      if (!img) return;
      const res = await apiPost<{
        contacts?: Array<{
          category: ContactCategory;
          name: string;
          relationship?: string;
          importantDate?: string;
          phone?: string;
          email?: string;
          notes?: string;
        }>;
      }>('/api/ai/scan-contacts-image', {
        imageBase64: img.base64,
        mimeType: img.mimeType,
        defaultCategory: contactScope,
      });
      const extracted = res.contacts || [];
      if (extracted.length === 0) {
        Alert.alert('No Contacts Detected', 'Try a clearer photo with visible names.');
        return;
      }
      for (const c of extracted) {
        if (c.category === 'business') {
          await saveBusinessContact(user.uid, {
            name: c.name,
            businessName: c.name,
            relationship: c.relationship || 'Client',
            importantDate: c.importantDate || '01-01',
            importantDateLabel: 'Milestone',
            importantDateYear: '',
            businessNotes: c.notes || '',
            phone: c.phone || '',
            email: c.email || '',
            channels: '',
            accountTier: 'Standard',
          });
        } else {
          await savePersonalContact(user.uid, {
            name: c.name,
            relationship: c.relationship || 'Friend',
            importantDate: c.importantDate || '01-01',
            importantDateLabel: 'Birthday',
            importantDateYear: '',
            memories: c.notes || '',
            phone: c.phone || '',
            email: c.email || '',
            socialMedia: '',
            giftIdeas: '',
            location: '',
          });
        }
      }
      await syncAll(user);
      Alert.alert('AI Scan Complete', `Saved ${extracted.length} contact(s) from your photo.`);
    } catch (err) {
      Alert.alert('Scan Error', err instanceof Error ? err.message : 'Unable to scan image.');
    }
  };

  const handleSendQuickWish = async (occ: SpecialOccasion) => {
    try {
      const contact =
        occ.category === 'personal'
          ? personalContacts.find((c) => c.id === occ.contactId)
          : businessContacts.find((c) => c.id === occ.contactId);
      const gen = await apiPost<{ subject?: string; body?: string }>('/api/ai/generate-message', {
        category: occ.category,
        contactName: occ.contactName,
        relationship: contact?.relationship || 'Friend',
        occasionTitle: occ.title,
        notes:
          occ.category === 'personal'
            ? (contact as PersonalContact | undefined)?.memories || ''
            : (contact as BusinessContact | undefined)?.businessNotes || '',
        channel: occ.preferredChannel,
      });
      await openChannelIntent({
        channel: occ.preferredChannel as ChannelType,
        phone: contact?.phone,
        email: contact?.email,
        subject: gen.subject || occ.title,
        body: gen.body || `Warm wishes for ${occ.title}, ${occ.contactName}!`,
      });
      setQuickLogTarget({
        category: occ.category,
        id: occ.contactId,
        name: occ.contactName,
      });
    } catch (err) {
      Alert.alert('Could not craft message', err instanceof Error ? err.message : 'Try again.');
    }
  };

  const handleAiSend = async () => {
    const msg = aiInput.trim();
    if (!msg || aiBusy) return;
    setAiInput('');
    setAiMessages((prev) => [...prev, { role: 'user', text: msg }]);
    setAiBusy(true);
    try {
      const res = await apiPost<{ assistantReply?: string; reply?: string }>('/api/ai/agent-parse', {
        message: msg,
        categoryMode: profile?.categoryMode || 'both',
      });
      setAiMessages((prev) => [
        ...prev,
        { role: 'assistant', text: res.assistantReply || res.reply || 'Saved!' },
      ]);
      if (user) await syncAll(user);
    } catch (err) {
      setAiMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Could not reach AI agent.',
        },
      ]);
    } finally {
      setAiBusy(false);
    }
  };

  const handleUpgradeFlutterwave = async (plan: 'monthly' | 'annual') => {
    try {
      const session = await apiPost<{ flutterwaveConfigured?: boolean; url?: string }>(
        '/api/subscription/create-flutterwave-session',
        { plan, autoRenew: true },
      );
      if (session.flutterwaveConfigured && session.url) {
        await WebBrowser.openBrowserAsync(session.url);
        if (user) await syncAll(user);
      } else {
        Alert.alert('Not Configured', 'Flutterwave checkout is not configured on the server yet.');
      }
    } catch (err) {
      Alert.alert('Checkout Error', err instanceof Error ? err.message : 'Unable to start checkout.');
    }
  };

  const handleRedeemPromo = async () => {
    if (!promoCode.trim()) return;
    setPromoBusy(true);
    try {
      const res = await apiPost<{ code: string; bonusDays: number }>('/api/subscription/redeem-promo', {
        code: promoCode.trim(),
      });
      setPromoCode('');
      if (user) await syncAll(user);
      Alert.alert('Promo Redeemed!', `Added +${res.bonusDays} days via ${res.code}.`);
    } catch (err) {
      Alert.alert('Promo Error', err instanceof Error ? err.message : 'Invalid promo code.');
    } finally {
      setPromoBusy(false);
    }
  };

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = contactScope === 'personal' ? personalContacts : businessContacts;
    if (!q) return list;
    return list.filter((c) => `${c.name} ${c.relationship} ${c.email}`.toLowerCase().includes(q));
  }, [contactScope, personalContacts, businessContacts, searchQuery]);

  if (!authReady || onboarded === null) {
    return (
      <SafeAreaView style={[styles.center, { backgroundColor: palette.bg }]}>
        <StatusBar style={palette.isDark ? 'light' : 'dark'} />
        <ActivityIndicator size="large" color={palette.teal} />
      </SafeAreaView>
    );
  }

  // Native Android Onboarding Carousel (shown before Sign-In on first launch)
  if (!user && !onboarded) {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: palette.bg }]}>
        <StatusBar style={palette.isDark ? 'light' : 'dark'} />
        <OnboardingCarousel
          palette={palette}
          onFinish={() => {
            setOnboarded(true);
            void AsyncStorage.setItem('@keepup_onboarded', 'true');
          }}
        />
      </SafeAreaView>
    );
  }

  // Sign-In Screen
  if (!user) {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: palette.bg, justifyContent: 'center', padding: 24 }]}>
        <StatusBar style={palette.isDark ? 'light' : 'dark'} />
        <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder, padding: 24, gap: 14 }]}>
          <View style={styles.rowBetween}>
            <View>
              <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '700', letterSpacing: 1 }}>
                SAHELZ LABS · ANDROID
              </Text>
              <Text style={{ color: palette.text, fontSize: 26, fontWeight: '800', marginTop: 4 }}>
                Kee Pup
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => setMode(palette.isDark ? 'light' : 'dark')}
              style={[styles.iconBtn, { borderColor: palette.cardBorder }]}
            >
              {palette.isDark ? <Sun size={18} color={palette.text} /> : <Moon size={18} color={palette.text} />}
            </TouchableOpacity>
          </View>
          <Text style={{ color: palette.textMuted, fontSize: 13, lineHeight: 19 }}>
            {isSignUp ? 'Create your private Kee Pup account (30-day free trial included).' : 'Sign in to sync your contacts, occasions, and AI briefings.'}
          </Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Email address"
            placeholderTextColor={palette.textMuted}
            autoCapitalize="none"
            keyboardType="email-address"
            style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.cardBorder, color: palette.text }]}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Password (6+ chars)"
            placeholderTextColor={palette.textMuted}
            secureTextEntry
            style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.cardBorder, color: palette.text }]}
          />
          <TouchableOpacity
            onPress={() => setAcceptedLegal(!acceptedLegal)}
            style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 4 }}
          >
            <View
              style={{
                width: 20,
                height: 20,
                borderRadius: 6,
                borderWidth: 2,
                borderColor: acceptedLegal ? palette.teal : palette.cardBorder,
                backgroundColor: acceptedLegal ? palette.teal : 'transparent',
                alignItems: 'center',
                justifyContent: 'center',
                marginTop: 1,
              }}
            >
              {acceptedLegal ? <Text style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>✓</Text> : null}
            </View>
            <Text style={{ flex: 1, color: palette.textMuted, fontSize: 12, lineHeight: 18 }}>
              I accept the{' '}
              <Text
                onPress={() => void WebBrowser.openBrowserAsync('https://kee-pup.up.railway.app/privacy')}
                style={{ color: palette.tealText, fontWeight: '700', textDecorationLine: 'underline' }}
              >
                Privacy Policy
              </Text>{' '}
              and{' '}
              <Text
                onPress={() => void WebBrowser.openBrowserAsync('https://kee-pup.up.railway.app/terms')}
                style={{ color: palette.tealText, fontWeight: '700', textDecorationLine: 'underline' }}
              >
                Terms of Service
              </Text>
              .
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handleAuth}
            disabled={authBusy}
            style={[styles.primaryBtn, { backgroundColor: palette.teal }]}
          >
            <Text style={styles.primaryBtnText}>
              {authBusy ? 'Please wait...' : isSignUp ? 'Create Account' : 'Sign In'}
            </Text>
          </TouchableOpacity>
          {(Platform.OS === 'android'
            ? Boolean(googleAndroidClientId)
            : Boolean(googleAndroidClientId || googleWebClientId)) ? (
            <GoogleSignInButton
              androidClientId={googleAndroidClientId}
              webClientId={googleWebClientId}
              inputBg={palette.inputBg}
              cardBorder={palette.cardBorder}
              textColor={palette.text}
            />
          ) : (
            <TouchableOpacity
              onPress={() =>
                Alert.alert(
                  'Google Sign-In Setup',
                  'Add EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID (from Google Cloud / Firebase Console for com.sahelzlabs.keepup) in Expo EAS Environment Variables to enable 1-tap Google Sign-In. Email & Password works right now!',
                )
              }
              style={[
                styles.primaryBtn,
                {
                  backgroundColor: palette.inputBg,
                  borderWidth: 1,
                  borderColor: palette.cardBorder,
                },
              ]}
            >
              <Text style={{ color: palette.text, fontSize: 14, fontWeight: '700' }}>
                Continue with Google
              </Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={() => setIsSignUp(!isSignUp)} style={{ alignItems: 'center', paddingVertical: 6 }}>
            <Text style={{ color: palette.tealText, fontSize: 13, fontWeight: '600' }}>
              {isSignUp ? 'Already have an account? Sign In' : 'New to Kee Pup? Create Free Account'}
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // Onboarding Mode Picker
  if (profile && profile.categoryMode === 'unset') {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: palette.bg, justifyContent: 'center', padding: 24 }]}>
        <StatusBar style={palette.isDark ? 'light' : 'dark'} />
        <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder, padding: 24, gap: 14 }]}>
          <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '700' }}>WELCOME TO KEE PUP</Text>
          <Text style={{ color: palette.text, fontSize: 22, fontWeight: '800' }}>
            How will you use Kee Pup?
          </Text>
          <Text style={{ color: palette.textMuted, fontSize: 13 }}>
            Personal and Business tables are kept strictly separate.
          </Text>
          {(
            [
              ['personal', 'Personal Only', 'Friends, partner & family birthdays'],
              ['business', 'Business Only', 'Clients, customers & renewal milestones'],
              ['both', 'Both Workspaces', 'Keep personal & business separate in one app'],
            ] as const
          ).map(([id, title, desc]) => (
            <TouchableOpacity
              key={id}
              onPress={() => handleChooseMode(id)}
              style={[styles.card, { backgroundColor: palette.inputBg, borderColor: palette.cardBorder, padding: 14 }]}
            >
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '700' }}>{title}</Text>
              <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 2 }}>{desc}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </SafeAreaView>
    );
  }

  const daysLeft = subscription
    ? Math.max(0, Math.ceil((new Date(subscription.expiresAtIso).getTime() - Date.now()) / 86_400_000))
    : 30;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: palette.bg }]} edges={['top']}>
      <StatusBar style={palette.isDark ? 'light' : 'dark'} />

      {/* Header */}
      <View style={[styles.header, { borderBottomColor: palette.cardBorder }]}>
        <View>
          <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '700' }}>KEE PUP</Text>
          <Text style={{ color: palette.text, fontSize: 18, fontWeight: '800' }}>
            {tab === 'home'
              ? `Hi, ${profile?.displayName?.split(' ')[0] || 'Friend'}`
              : tab === 'contacts'
                ? 'Contacts'
                : tab === 'occasions'
                  ? 'Calendar'
                  : tab === 'ai'
                    ? 'AI Agent'
                    : 'Settings'}
          </Text>
        </View>
        <View style={styles.rowGap}>
          <TouchableOpacity
            onPress={() => setMode(palette.isDark ? 'light' : 'dark')}
            style={[styles.iconBtn, { borderColor: palette.cardBorder }]}
          >
            {palette.isDark ? <Sun size={18} color={palette.text} /> : <Moon size={18} color={palette.text} />}
          </TouchableOpacity>
        </View>
      </View>

      {/* Main Content */}
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 110, gap: 14 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={palette.teal} />}
      >
        {isOffline && (
          <View style={[styles.card, { backgroundColor: palette.tealSoft, borderColor: palette.cardBorder, padding: 10 }]}>
            <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '700', textAlign: 'center' }}>
              Offline Mode · Cached contacts &amp; local Android reminders active
            </Text>
          </View>
        )}
        {tab === 'home' && (
          <>
            <View style={[styles.card, { backgroundColor: palette.tealSoft, borderColor: palette.cardBorder, padding: 16, gap: 10 }]}>
              <View style={styles.rowBetween}>
                <View>
                  <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '700' }}>
                    {subscription?.plan === 'free_trial' ? '30-DAY FREE TRIAL' : `${subscription?.plan?.toUpperCase()} PLAN`}
                  </Text>
                  <Text style={{ color: palette.text, fontSize: 16, fontWeight: '700', marginTop: 4 }}>
                    {daysLeft} day{daysLeft === 1 ? '' : 's'} remaining
                  </Text>
                </View>
                <TouchableOpacity
                  disabled={briefingBusy}
                  onPress={async () => {
                    setBriefingBusy(true);
                    try {
                      const res = await apiPost<{ audioBase64?: string; mimeType?: string; script?: string }>(
                        '/api/ai/voice-briefing',
                        {
                          userName: profile?.displayName || 'Friend',
                          voiceName: profile?.voiceName || 'Kore',
                          upcoming: occasions.slice(0, 5).map((o) => ({
                            title: o.title,
                            monthDay: o.monthDay,
                            category: o.category,
                          })),
                        },
                      );
                      if (res.audioBase64) {
                        await playBase64Audio(res.audioBase64, res.mimeType || 'audio/mp3');
                      } else if (res.script) {
                        Alert.alert('Daily Briefing', res.script);
                      }
                    } catch (err) {
                      Alert.alert('Voice Briefing', err instanceof Error ? err.message : 'Unable to play.');
                    } finally {
                      setBriefingBusy(false);
                    }
                  }}
                  style={[styles.pillBtn, { backgroundColor: palette.teal }]}
                >
                  <Volume2 size={14} color="#fff" />
                  <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>
                    {briefingBusy ? 'Loading...' : 'Play Briefing'}
                  </Text>
                </TouchableOpacity>
              </View>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                Synced live with your Kee Pup Web &amp; Cloud workspace.
              </Text>
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={[styles.kpiCard, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
                <Heart size={18} color={palette.teal} />
                <Text style={{ color: palette.text, fontSize: 22, fontWeight: '800', marginTop: 6 }}>
                  {personalContacts.length}
                </Text>
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>Personal</Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
                <Briefcase size={18} color={palette.teal} />
                <Text style={{ color: palette.text, fontSize: 22, fontWeight: '800', marginTop: 6 }}>
                  {businessContacts.length}
                </Text>
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>Business</Text>
              </View>
              <View style={[styles.kpiCard, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
                <Calendar size={18} color={palette.teal} />
                <Text style={{ color: palette.text, fontSize: 22, fontWeight: '800', marginTop: 6 }}>
                  {occasions.length}
                </Text>
                <Text style={{ color: palette.textMuted, fontSize: 12 }}>Occasions</Text>
              </View>
            </View>

            <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '800' }}>
                  RELATIONSHIP HEALTH RADAR
                </Text>
                <Text style={{ color: palette.text, fontSize: 14, fontWeight: '700', marginTop: 2 }}>
                  {personalContacts.length + businessContacts.length > 0
                    ? `${Math.min(3, personalContacts.length + businessContacts.length)} key people due for a warm check-in`
                    : 'Add contacts to track relationship health'}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setTab('contacts')}
                style={[styles.pillBtn, { backgroundColor: palette.tealSoft, borderWidth: 1, borderColor: palette.cardBorder }]}
              >
                <Text style={{ color: palette.tealText, fontSize: 12, fontWeight: '700' }}>Check In</Text>
              </TouchableOpacity>
            </View>

            <Text style={{ color: palette.text, fontSize: 15, fontWeight: '700', marginTop: 4 }}>
              Upcoming Radar
            </Text>
            {occasions.slice(0, 5).map((occ) => (
              <View
                key={occ.id}
                style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
              >
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={{ color: palette.text, fontSize: 14, fontWeight: '700' }}>{occ.title}</Text>
                  <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 2 }}>
                    {occ.monthDay} · {occ.category}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  <TouchableOpacity
                    onPress={() => setShareCardOcc(occ)}
                    style={[styles.iconBtn, { borderColor: palette.cardBorder }]}
                  >
                    <Share2 size={14} color={palette.tealText} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => handleSendQuickWish(occ)}
                    style={[styles.pillBtn, { backgroundColor: palette.teal }]}
                  >
                    <Send size={13} color="#fff" />
                    <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>Wish</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
            {occasions.length === 0 && (
              <Text style={{ color: palette.textMuted, fontSize: 13 }}>
                Tap + below to add your first friend or client!
              </Text>
            )}
          </>
        )}

        {tab === 'contacts' && (
          <>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['personal', 'business'] as const).map((sc) => (
                <TouchableOpacity
                  key={sc}
                  onPress={() => setContactScope(sc)}
                  style={[
                    styles.pillBtn,
                    {
                      flex: 1,
                      justifyContent: 'center',
                      backgroundColor: contactScope === sc ? palette.teal : palette.card,
                      borderWidth: 1,
                      borderColor: palette.cardBorder,
                    },
                  ]}
                >
                  <Text style={{ color: contactScope === sc ? '#fff' : palette.text, fontWeight: '700', fontSize: 13 }}>
                    {sc === 'personal' ? 'Personal' : 'Business'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                onPress={handleImportFromPhone}
                style={[styles.pillBtn, { flex: 1, justifyContent: 'center', backgroundColor: palette.card, borderWidth: 1, borderColor: palette.cardBorder }]}
              >
                <Smartphone size={15} color={palette.teal} />
                <Text style={{ color: palette.text, fontSize: 12, fontWeight: '600' }}>Import Phone</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCameraScan}
                style={[styles.pillBtn, { flex: 1, justifyContent: 'center', backgroundColor: palette.card, borderWidth: 1, borderColor: palette.cardBorder }]}
              >
                <Camera size={15} color={palette.teal} />
                <Text style={{ color: palette.text, fontSize: 12, fontWeight: '600' }}>AI Camera Scan</Text>
              </TouchableOpacity>
            </View>

            <View style={[styles.searchBox, { backgroundColor: palette.card, borderColor: palette.cardBorder }]}>
              <Search size={16} color={palette.textMuted} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder={`Search ${contactScope} contacts...`}
                placeholderTextColor={palette.textMuted}
                style={{ flex: 1, color: palette.text, fontSize: 13, paddingVertical: 8 }}
              />
            </View>

            {filteredContacts.map((c) => (
              <View
                key={c.id}
                style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.text, fontSize: 15, fontWeight: '700' }}>{c.name}</Text>
                  <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 2 }}>
                    {c.relationship} · {c.importantDate} {c.phone ? `· ${c.phone}` : ''}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <TouchableOpacity
                    onPress={async () => {
                      try {
                        const res = await apiPost<{ body?: string }>('/api/ai/generate-message', {
                          category: contactScope,
                          contactName: c.name,
                          relationship: c.relationship,
                          occasionTitle: `3 unique, non-repeating gift ideas for ${c.name}`,
                          notes:
                            contactScope === 'personal'
                              ? `${(c as PersonalContact).memories || ''} Gifts: ${(c as PersonalContact).giftIdeas || ''}`
                              : (c as BusinessContact).businessNotes || '',
                          channel: 'email',
                        });
                        Alert.alert(`AI Gift Vault · ${c.name}`, res.body || 'Thoughtful handwritten note + favorite treat.');
                      } catch (err) {
                        Alert.alert('AI Gift Vault', err instanceof Error ? err.message : 'Upgrade to Pro for unlimited AI Gift Concierge.');
                      }
                    }}
                    style={{ padding: 8 }}
                  >
                    <Gift size={16} color={palette.teal} />
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={async () => {
                      await removeContact(contactScope, c.id);
                      if (user) await syncAll(user);
                    }}
                    style={{ padding: 8 }}
                  >
                    <Trash2 size={16} color="#ef4444" />
                  </TouchableOpacity>
                </View>
              </View>
            ))}
          </>
        )}

        {tab === 'occasions' && (
          <>
            <TouchableOpacity
              onPress={async () => {
                const ok = await scheduleLocalReminder(
                  'Kee Pup Reminder Test',
                  'Out-of-app Android notifications are active!',
                  3,
                );
                Alert.alert(
                  ok ? 'Scheduled!' : 'Permission Needed',
                  ok ? 'You will receive a native Android notification in 3 seconds.' : 'Enable notifications in Android Settings.',
                );
              }}
              style={[styles.pillBtn, { justifyContent: 'center', backgroundColor: palette.tealSoft, borderWidth: 1, borderColor: palette.cardBorder, paddingVertical: 12 }]}
            >
              <Bell size={16} color={palette.tealText} />
              <Text style={{ color: palette.tealText, fontSize: 13, fontWeight: '700' }}>
                Test Android Push Notification
              </Text>
            </TouchableOpacity>

            {occasions.map((occ) => (
              <View
                key={occ.id}
                style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder, padding: 14, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={{ color: palette.text, fontSize: 14, fontWeight: '700' }}>{occ.title}</Text>
                  <Text style={{ color: palette.textMuted, fontSize: 12, marginTop: 2 }}>
                    {occ.monthDay} · {occ.preferredChannel.toUpperCase()}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => handleSendQuickWish(occ)}
                  style={[styles.pillBtn, { backgroundColor: palette.teal }]}
                >
                  <Sparkles size={13} color="#fff" />
                  <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>AI Wish</Text>
                </TouchableOpacity>
              </View>
            ))}
          </>
        )}

        {tab === 'ai' && (
          <View style={{ gap: 10 }}>
            {aiMessages.map((m, idx) => (
              <View
                key={idx}
                style={[
                  styles.card,
                  {
                    backgroundColor: m.role === 'user' ? palette.teal : palette.card,
                    borderColor: palette.cardBorder,
                    padding: 12,
                    alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                    maxWidth: '88%',
                  },
                ]}
              >
                <Text style={{ color: m.role === 'user' ? '#fff' : palette.text, fontSize: 13, lineHeight: 19 }}>
                  {m.text}
                </Text>
              </View>
            ))}
            <View style={{ flexDirection: 'row', gap: 8, marginTop: 8 }}>
              <TextInput
                value={aiInput}
                onChangeText={setAiInput}
                placeholder="Ask AI or add a contact..."
                placeholderTextColor={palette.textMuted}
                style={[styles.input, { flex: 1, backgroundColor: palette.card, borderColor: palette.cardBorder, color: palette.text }]}
              />
              <TouchableOpacity
                onPress={handleAiSend}
                disabled={aiBusy}
                style={[styles.primaryBtn, { backgroundColor: palette.teal, paddingHorizontal: 18 }]}
              >
                <Send size={16} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
        )}

        {tab === 'settings' && (
          <View style={{ gap: 14 }}>
            <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder, padding: 16, gap: 10 }]}>
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '700' }}>Subscription &amp; Billing (USD)</Text>
              <Text style={{ color: palette.textMuted, fontSize: 12 }}>
                Current: {subscription?.plan?.replace('_', ' ').toUpperCase()} ({daysLeft}d left)
              </Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TouchableOpacity
                  onPress={() => handleUpgradeFlutterwave('monthly')}
                  style={[styles.pillBtn, { flex: 1, justifyContent: 'center', backgroundColor: palette.inputBg, borderWidth: 1, borderColor: palette.cardBorder, paddingVertical: 10 }]}
                >
                  <Text style={{ color: palette.text, fontSize: 12, fontWeight: '700' }}>Monthly $1.50</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => handleUpgradeFlutterwave('annual')}
                  style={[styles.pillBtn, { flex: 1, justifyContent: 'center', backgroundColor: palette.teal, paddingVertical: 10 }]}
                >
                  <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>Annual $12.00</Text>
                </TouchableOpacity>
              </View>
            </View>

            <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder, padding: 16, gap: 10 }]}>
              <Text style={{ color: palette.text, fontSize: 15, fontWeight: '700' }}>Redeem Promo Code</Text>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <TextInput
                  value={promoCode}
                  onChangeText={(t) => setPromoCode(t.toUpperCase())}
                  placeholder="LAUNCH14"
                  placeholderTextColor={palette.textMuted}
                  autoCapitalize="characters"
                  style={[styles.input, { flex: 1, backgroundColor: palette.inputBg, borderColor: palette.cardBorder, color: palette.text }]}
                />
                <TouchableOpacity
                  onPress={handleRedeemPromo}
                  disabled={promoBusy}
                  style={[styles.primaryBtn, { backgroundColor: palette.teal, paddingHorizontal: 16 }]}
                >
                  <Text style={styles.primaryBtnText}>{promoBusy ? '...' : 'Apply'}</Text>
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              onPress={() => setMobileTourStep(0)}
              style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder, padding: 14, alignItems: 'center' }]}
            >
              <Text style={{ color: palette.tealText, fontWeight: '700', fontSize: 13 }}>
                Replay Interactive App Tour
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => signOut(auth)}
              style={[styles.card, { backgroundColor: palette.card, borderColor: '#ef4444', padding: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8 }]}
            >
              <LogOut size={16} color="#ef4444" />
              <Text style={{ color: '#ef4444', fontWeight: '700', fontSize: 14 }}>Sign Out ({user.email})</Text>
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>

      {/* Bottom Dock */}
      <View style={[styles.bottomNav, { backgroundColor: palette.navBg, borderTopColor: palette.cardBorder }]}>
        <TouchableOpacity onPress={() => setTab('home')} style={styles.navItem}>
          <Home size={20} color={tab === 'home' ? palette.teal : palette.textMuted} />
          <Text style={[styles.navText, { color: tab === 'home' ? palette.teal : palette.textMuted }]}>Home</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setTab('contacts')} style={styles.navItem}>
          <Users size={20} color={tab === 'contacts' ? palette.teal : palette.textMuted} />
          <Text style={[styles.navText, { color: tab === 'contacts' ? palette.teal : palette.textMuted }]}>Contacts</Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => {
            setAddCat(contactScope);
            setAddOpen(true);
          }}
          style={[styles.fab, { backgroundColor: palette.teal, borderColor: palette.bg }]}
        >
          <Plus size={24} color="#fff" />
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setTab('occasions')} style={styles.navItem}>
          <Calendar size={20} color={tab === 'occasions' ? palette.teal : palette.textMuted} />
          <Text style={[styles.navText, { color: tab === 'occasions' ? palette.teal : palette.textMuted }]}>Calendar</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => setTab(tab === 'ai' ? 'settings' : 'ai')} style={styles.navItem}>
          {tab === 'ai' ? (
            <Settings size={20} color={palette.teal} />
          ) : (
            <MessageSquare size={20} color={tab === 'settings' ? palette.teal : palette.textMuted} />
          )}
          <Text style={[styles.navText, { color: tab === 'ai' || tab === 'settings' ? palette.teal : palette.textMuted }]}>
            {tab === 'ai' ? 'Settings' : 'AI / More'}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Shareable Branded Milestone Card Modal (Viral Loop) */}
      <Modal visible={Boolean(shareCardOcc)} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.card, { backgroundColor: '#04141a', borderColor: '#14b8a6', padding: 24, gap: 14 }]}>
            <View style={styles.rowBetween}>
              <Text style={{ color: '#5eead4', fontSize: 11, fontWeight: '800', letterSpacing: 1 }}>
                KEE PUP CELEBRATION CARD
              </Text>
              <TouchableOpacity onPress={() => setShareCardOcc(null)}>
                <X size={20} color="#94a3b8" />
              </TouchableOpacity>
            </View>
            <Text style={{ color: '#ffffff', fontSize: 22, fontWeight: '800' }}>
              {shareCardOcc?.title}
            </Text>
            <Text style={{ color: '#cbd5e1', fontSize: 14, lineHeight: 21 }}>
              Wishing {shareCardOcc?.contactName} an unforgettable celebration on {shareCardOcc?.monthDay}!
            </Text>
            <Text style={{ color: '#5eead4', fontSize: 11, fontWeight: '700' }}>
              Made with Kee Pup · Sahelz Labs
            </Text>
            <TouchableOpacity
              onPress={async () => {
                if (!shareCardOcc) return;
                await Share.share({
                  message: `🎉 ${shareCardOcc.title} (${shareCardOcc.monthDay}) — Wishing ${shareCardOcc.contactName} the very best!\n\nMade with Kee Pup (https://kee-pup.up.railway.app)`,
                });
              }}
              style={[styles.primaryBtn, { backgroundColor: '#14b8a6' }]}
            >
              <Text style={styles.primaryBtnText}>Share to WhatsApp / Status</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Post-Wish Quick-Log Memory Modal */}
      <Modal visible={Boolean(quickLogTarget)} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder, padding: 20, gap: 12 }]}>
            <Text style={{ color: palette.text, fontSize: 16, fontWeight: '800' }}>
              Save a Memory for {quickLogTarget?.name}?
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 12 }}>
              Log a 1-line note or gift idea from today&apos;s outreach so Kee Pup remembers next time.
            </Text>
            <TextInput
              value={quickLogNote}
              onChangeText={setQuickLogNote}
              placeholder="e.g. Sent coffee gift card, loved it"
              placeholderTextColor={palette.textMuted}
              style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.cardBorder, color: palette.text }]}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                onPress={() => {
                  setQuickLogTarget(null);
                  setQuickLogNote('');
                }}
                style={[styles.pillBtn, { flex: 1, justifyContent: 'center', borderWidth: 1, borderColor: palette.cardBorder }]}
              >
                <Text style={{ color: palette.textMuted, fontWeight: '700' }}>Skip</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={async () => {
                  if (quickLogTarget && quickLogNote.trim()) {
                    const col = quickLogTarget.category === 'personal' ? 'personal_contacts' : 'business_contacts';
                    const field = quickLogTarget.category === 'personal' ? 'memories' : 'businessNotes';
                    await updateDoc(doc(db, col, quickLogTarget.id), {
                      [field]: quickLogNote.trim(),
                      updatedAt: serverTimestamp(),
                    }).catch(() => undefined);
                    if (user) await syncAll(user);
                  }
                  setQuickLogTarget(null);
                  setQuickLogNote('');
                }}
                style={[styles.pillBtn, { flex: 1, justifyContent: 'center', backgroundColor: palette.teal }]}
              >
                <Text style={{ color: '#fff', fontWeight: '700' }}>Save Memory</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* In-App Interactive Walkthrough Modal */}
      <Modal visible={mobileTourStep !== null} animationType="fade" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.teal, padding: 22, gap: 12 }]}>
            <Text style={{ color: palette.tealText, fontSize: 11, fontWeight: '800' }}>
              INTERACTIVE TOUR · STEP {(mobileTourStep ?? 0) + 1} OF 4
            </Text>
            <Text style={{ color: palette.text, fontSize: 18, fontWeight: '800' }}>
              {[
                'Your Daily Radar & Briefing',
                'Separate Personal & Business',
                'Tap Wish & Save Memories',
                'Offline Reminders & Pro Trial',
              ][mobileTourStep ?? 0]}
            </Text>
            <Text style={{ color: palette.textMuted, fontSize: 13, lineHeight: 19 }}>
              {[
                'Home shows your upcoming birthdays, relationship health radar, and AI Voice Briefing.',
                'Tap Contacts to import from your phone, scan handwritten lists with Camera AI, or open the AI Gift Vault.',
                'Tap Wish on any occasion to send via WhatsApp/SMS/Email, or share a branded celebration card.',
                'Reminders work offline automatically on Android. Upgrade anytime in Settings for unlimited contacts & AI!',
              ][mobileTourStep ?? 0]}
            </Text>
            <View style={styles.rowBetween}>
              <TouchableOpacity
                onPress={() => {
                  setMobileTourStep(null);
                  void AsyncStorage.setItem('@keepup_mobile_tour_done', 'true');
                }}
              >
                <Text style={{ color: palette.textMuted, fontWeight: '600' }}>Skip</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  const next = (mobileTourStep ?? 0) + 1;
                  if (next >= 4) {
                    setMobileTourStep(null);
                    void AsyncStorage.setItem('@keepup_mobile_tour_done', 'true');
                  } else {
                    setMobileTourStep(next);
                    setTab((['home', 'contacts', 'occasions', 'settings'] as const)[next]);
                  }
                }}
                style={[styles.pillBtn, { backgroundColor: palette.teal, paddingHorizontal: 18, paddingVertical: 10 }]}
              >
                <Text style={{ color: '#fff', fontWeight: '700' }}>
                  {(mobileTourStep ?? 0) >= 3 ? 'Finish Tour' : 'Next'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Quick Add Contact Modal */}
      <Modal visible={addOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.card, { backgroundColor: palette.card, borderColor: palette.cardBorder, padding: 20, gap: 12 }]}>
            <View style={styles.rowBetween}>
              <Text style={{ color: palette.text, fontSize: 17, fontWeight: '800' }}>
                Add {addCat === 'personal' ? 'Personal' : 'Business'} Contact
              </Text>
              <TouchableOpacity onPress={() => setAddOpen(false)}>
                <X size={20} color={palette.textMuted} />
              </TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {(['personal', 'business'] as const).map((c) => (
                <TouchableOpacity
                  key={c}
                  onPress={() => setAddCat(c)}
                  style={[styles.pillBtn, { flex: 1, justifyContent: 'center', backgroundColor: addCat === c ? palette.teal : palette.inputBg }]}
                >
                  <Text style={{ color: addCat === c ? '#fff' : palette.text, fontSize: 12, fontWeight: '700' }}>
                    {c === 'personal' ? 'Personal' : 'Business'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="Full name"
              placeholderTextColor={palette.textMuted}
              style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.cardBorder, color: palette.text }]}
            />
            <TextInput
              value={newRel}
              onChangeText={setNewRel}
              placeholder={addCat === 'personal' ? 'Relationship (e.g. Sister)' : 'Role / Company'}
              placeholderTextColor={palette.textMuted}
              style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.cardBorder, color: palette.text }]}
            />
            <TextInput
              value={newDate}
              onChangeText={setNewDate}
              placeholder="Date (MM-DD, e.g. 12-22)"
              placeholderTextColor={palette.textMuted}
              style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.cardBorder, color: palette.text }]}
            />
            <TextInput
              value={newPhone}
              onChangeText={setNewPhone}
              placeholder="Phone / WhatsApp"
              placeholderTextColor={palette.textMuted}
              keyboardType="phone-pad"
              style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.cardBorder, color: palette.text }]}
            />
            <TextInput
              value={newEmail}
              onChangeText={setNewEmail}
              placeholder="Email"
              placeholderTextColor={palette.textMuted}
              keyboardType="email-address"
              style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.cardBorder, color: palette.text }]}
            />
            <TextInput
              value={newNotes}
              onChangeText={setNewNotes}
              placeholder="Memories / Notes"
              placeholderTextColor={palette.textMuted}
              style={[styles.input, { backgroundColor: palette.inputBg, borderColor: palette.cardBorder, color: palette.text }]}
            />
            <TouchableOpacity
              onPress={handleAddContact}
              disabled={savingContact}
              style={[styles.primaryBtn, { backgroundColor: palette.teal }]}
            >
              <Text style={styles.primaryBtnText}>{savingContact ? 'Saving...' : 'Save Contact'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  header: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowGap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  card: { borderRadius: 18, borderWidth: 1 },
  kpiCard: { flex: 1, borderRadius: 16, borderWidth: 1, padding: 12 },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: Platform.OS === 'ios' ? 12 : 10,
    fontSize: 14,
  },
  searchBox: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  primaryBtn: {
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  pillBtn: {
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    padding: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  bottomNav: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopWidth: 1,
    paddingTop: 10,
    paddingBottom: 18,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
  },
  navItem: { alignItems: 'center', gap: 3, paddingVertical: 4, paddingHorizontal: 8 },
  navText: { fontSize: 11, fontWeight: '700' },
  fab: {
    marginTop: -28,
    width: 54,
    height: 54,
    borderRadius: 27,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2,6,23,0.6)',
    justifyContent: 'flex-end',
    padding: 16,
  },
});
