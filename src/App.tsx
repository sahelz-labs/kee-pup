import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Bell,
  BookOpen,
  CalendarDays,
  Home,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquareText,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useDynamicTheme } from './hooks/useTheme';
import { InteractiveWalkthrough } from './components/InteractiveWalkthrough';
import {
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, testConnection } from './firebase';
import {
  activatePaidSubscription,
  createBusinessContactWithOccasion,
  createPersonalContactWithOccasion,
  createScheduledTrigger,
  createSpecialOccasion,
  deleteContactAndOccasions,
  deleteScheduledTrigger,
  deleteSpecialOccasion,
  getOrCreateUserProfile,
  getOrCreateUserSubscription,
  loadAllUserData,
  logActivity,
  saveOccasionMessage,
  updateBusinessContact,
  updatePersonalContact,
  updateScheduledTrigger,
  updateSpecialOccasion,
  updateSubscriptionSettings,
  updateUserProfile,
} from './services/firestoreService';
import {
  fetchServerCapabilities,
  deleteMyAccount,
  removeTriggerFromServer,
  syncOccasionRemindersWithServer,
  syncTriggersWithServer,
  sendActivityEmail,
  fetchSupportTickets,
  markSupportTicketRead,
  verifySubscriptionPayment,
  type ServerCapabilities,
  type UserSupportTicket,
  type VerifiedSubscriptionPayment,
} from './services/automationService';
import { initPwaServiceWorker } from './services/pushService';
import { trackPageView } from './services/analyticsService';
import { fetchPublicBillingConfig, type PublicBillingConfig } from './services/adminService';
import type {
  ActivityLog,
  BusinessContact,
  CategoryMode,
  ContactCategory,
  NavSection,
  OccasionMessage,
  OccasionType,
  PaymentTransaction,
  PersonalContact,
  ScheduledTrigger,
  SpecialOccasion,
  UserProfile,
  UserSubscription,
} from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { CategoryOnboarding, SignInScreen, type OnboardingResult } from './components/AuthGate';
import { DashboardView } from './components/DashboardView';
import { ContactsView } from './components/ContactsView';
import { AIAgentView } from './components/AIAgentView';
import { OccasionsView } from './components/OccasionsView';
import { SpecialMessagesView } from './components/SpecialMessagesView';
import { SettingsView } from './components/SettingsView';
import { AddContactModal } from './components/AddContactModal';
import { ContactProfileModal } from './components/ContactProfileModal';
import { MessageComposerModal } from './components/MessageComposerModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

const COMPANION_MARK_SRC = '/keepup-logo.jpg';

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ReactNode }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'contacts', label: 'People & Contacts', icon: <Users className="w-4 h-4" /> },
  { id: 'agent', label: 'AI Agent', icon: <MessageSquareText className="w-4 h-4" /> },
  { id: 'occasions', label: 'Special Occasions', icon: <CalendarDays className="w-4 h-4" /> },
  { id: 'messages', label: 'Special Messages', icon: <BookOpen className="w-4 h-4" /> },
  { id: 'settings', label: 'Settings', icon: <Settings className="w-4 h-4" /> },
];

const DEFAULT_CAPABILITIES: ServerCapabilities = {
  schedulerRunning: true,
  emailGatewayReady: false,
  smsGatewayReady: false,
  stripeLiveReady: false,
  webPushReady: true,
  subscribedDevicesCount: 0,
};

function formatFriendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || '');
  if (!raw) return 'Something went wrong while loading your workspace. Please try again.';
  if (raw.includes('Missing or insufficient permissions') || raw.includes('permission-denied')) {
    return 'Your workspace permissions need a quick refresh. Please sign out and sign in again, or contact Support.';
  }
  if (raw.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(raw) as { error?: string; message?: string };
      if (parsed.error || parsed.message) {
        return parsed.error || parsed.message || 'Unable to complete request.';
      }
    } catch {
      // ignore
    }
  }
  return raw;
}

function KeePupShell() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [subscription, setSubscription] = useState<UserSubscription | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(false);
  const [savingOnboarding, setSavingOnboarding] = useState(false);
  const [forceOnboarding, setForceOnboarding] = useState<boolean>(() => {
    const path = window.location.pathname.replace(/\/+$/, '');
    const params = new URLSearchParams(window.location.search);
    return (
      path === '/onboarding' ||
      params.get('force') === 'true' ||
      params.get('onboarding') === '1'
    );
  });

  const [personalContacts, setPersonalContacts] = useState<PersonalContact[]>([]);
  const [businessContacts, setBusinessContacts] = useState<BusinessContact[]>([]);
  const [occasions, setOccasions] = useState<SpecialOccasion[]>([]);
  const [messages, setMessages] = useState<OccasionMessage[]>([]);
  const [scheduledTriggers, setScheduledTriggers] = useState<ScheduledTrigger[]>([]);
  const [transactions, setTransactions] = useState<PaymentTransaction[]>([]);
  const [activities, setActivities] = useState<ActivityLog[]>([]);
  const [capabilities, setCapabilities] = useState<ServerCapabilities>(DEFAULT_CAPABILITIES);

  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [messagesSubTab, setMessagesSubTab] = useState<'library' | 'triggers'>('library');
  const [focusSubscription, setFocusSubscription] = useState(false);
  const [supportTickets, setSupportTickets] = useState<UserSupportTicket[]>([]);
  const [unreadSupportCount, setUnreadSupportCount] = useState(0);
  const [notifOpen, setNotifOpen] = useState(false);
  const [focusSupport, setFocusSupport] = useState(false);

  const [hasAutoPlayedBriefing, setHasAutoPlayedBriefing] = useState(false);
  const [markImgFailed, setMarkImgFailed] = useState(false);
  const [moreSheetOpen, setMoreSheetOpen] = useState(false);
  const [walkthroughOpen, setWalkthroughOpen] = useState(false);
  const [billingConfig, setBillingConfig] = useState<PublicBillingConfig | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('keepup_sidebar_collapsed') === '1';
    } catch {
      return false;
    }
  });
  const { isDark, toggleTheme } = useDynamicTheme();

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('keepup_sidebar_collapsed', next ? '1' : '0');
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const refreshSupportTickets = async () => {
    try {
      const res = await fetchSupportTickets();
      setSupportTickets(res.tickets);
      setUnreadSupportCount(res.unreadReplies);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    (window as unknown as { __keepupOpenSection?: (sec: NavSection) => void }).__keepupOpenSection =
      (sec) => {
        setActiveSection(sec);
      };
    return () => {
      delete (window as unknown as { __keepupOpenSection?: (sec: NavSection) => void })
        .__keepupOpenSection;
    };
  }, []);

  useEffect(() => {
    const rnBridge = (
      window as unknown as { ReactNativeWebView?: { postMessage: (msg: string) => void } }
    ).ReactNativeWebView;
    if (!rnBridge || !profile) return;
    try {
      const offlineContacts = [
        ...personalContacts.map((c) => ({
          id: c.id,
          name: c.name,
          category: 'personal',
          relationship: c.relationship,
          phone: c.phone || '',
          email: c.email || '',
        })),
        ...businessContacts.map((c) => ({
          id: c.id,
          name: c.name,
          category: 'business',
          relationship: c.businessName || c.relationship,
          phone: c.phone || '',
          email: c.email || '',
        })),
      ].slice(0, 100);
      const offlineOccasions = occasions.slice(0, 100).map((o) => ({
        id: o.id,
        title: o.title,
        contactName: o.contactName,
        monthDay: o.monthDay,
        reminderDaysBefore: o.reminderDaysBefore ?? 2,
      }));
      rnBridge.postMessage(
        JSON.stringify({
          type: 'SYNC_OFFLINE_CACHE',
          payload: {
            contacts: offlineContacts,
            occasions: offlineOccasions,
          },
        }),
      );
    } catch {
      // ignore
    }
  }, [profile, personalContacts, businessContacts, occasions]);

  // Modals
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addModalCategory, setAddModalCategory] = useState<ContactCategory>('personal');

  const [selectedProfileTarget, setSelectedProfileTarget] = useState<{
    category: ContactCategory;
    id: string;
  } | null>(null);

  const [composerTarget, setComposerTarget] = useState<{
    occasion: SpecialOccasion;
    existingMessage?: OccasionMessage;
  } | null>(null);

  const triggersRef = useRef<ScheduledTrigger[]>([]);
  const profileRef = useRef<UserProfile | null>(null);
  const userRef = useRef<User | null>(null);
  triggersRef.current = scheduledTriggers;
  profileRef.current = profile;
  userRef.current = user;

  const syncWithServer = useCallback(async () => {
    const currentUser = userRef.current;
    const currentProfile = profileRef.current;
    if (!currentUser || !currentProfile) return;

    try {
      const serverTriggers = await syncTriggersWithServer(
        triggersRef.current,
        currentProfile.webhookUrl || '',
      );
      if (serverTriggers.length === 0) return;

      let changed = false;
      const merged = triggersRef.current.map((local) => {
        const remote = serverTriggers.find((s) => s.id === local.id);
        if (!remote) return local;
        if (
          remote.status !== local.status ||
          remote.isActive !== local.isActive ||
          remote.deliveryNote !== local.deliveryNote ||
          remote.deliveredAtIso !== local.deliveredAtIso
        ) {
          changed = true;
          void updateScheduledTrigger(local.id, {
            status: remote.status,
            isActive: remote.isActive,
            deliveryMethod: remote.deliveryMethod,
            deliveryNote: remote.deliveryNote,
            lastAttemptAtIso: remote.lastAttemptAtIso,
            deliveredAtIso: remote.deliveredAtIso,
          });
          if (
            (remote.status === 'delivered' || remote.status === 'triggered') &&
            local.status === 'scheduled'
          ) {
            void logActivity(
              currentUser.uid,
              local.category === 'custom' ? 'system' : local.category,
              `Auto-triggered message for ${local.contactName}`,
              remote.deliveryNote,
            );
            if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
              new Notification(`Kee Pup Triggered: ${local.contactName}`, {
                body: `${local.subject} — ${remote.deliveryNote}`,
              });
            }
          }
          return {
            ...local,
            status: remote.status,
            isActive: remote.isActive,
            deliveryMethod: remote.deliveryMethod,
            deliveryNote: remote.deliveryNote,
            lastAttemptAtIso: remote.lastAttemptAtIso,
            deliveredAtIso: remote.deliveredAtIso,
          };
        }
        return local;
      });

      if (changed) {
        setScheduledTriggers(merged);
      }
    } catch {
      // Silent retry on next interval
    }
  }, []);

  useEffect(() => {
    const win = window as unknown as {
      __keepupNativeGoogleSignIn?: (idToken: string) => Promise<void>;
    };
    win.__keepupNativeGoogleSignIn = async (idToken: string) => {
      if (!idToken) return;
      const cred = GoogleAuthProvider.credential(idToken);
      await signInWithCredential(auth, cred);
    };
    return () => {
      delete win.__keepupNativeGoogleSignIn;
    };
  }, []);

  useEffect(() => {
    initPwaServiceWorker();
    void testConnection();
    void getRedirectResult(auth).catch((err) => {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.',
      );
    });
    void fetchPublicBillingConfig().then((cfg) => {
      if (cfg) setBillingConfig(cfg);
    });
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      trackPageView('/app', firebaseUser?.uid);
      if (!firebaseUser) {
        setProfile(null);
        setSubscription(null);
        setPersonalContacts([]);
        setBusinessContacts([]);
        setOccasions([]);
        setMessages([]);
        setScheduledTriggers([]);
        setTransactions([]);
        setActivities([]);
        setAuthReady(true);
        return;
      }

      setLoadingWorkspace(true);
      try {
        const [userProf, userSub, data, caps] = await Promise.all([
          getOrCreateUserProfile(firebaseUser),
          getOrCreateUserSubscription(firebaseUser.uid),
          loadAllUserData(firebaseUser.uid),
          fetchServerCapabilities(),
        ]);

        setProfile(userProf);
        setSubscription(userSub);
        setCapabilities(caps);
        setPersonalContacts(data.personalContacts);
        setBusinessContacts(data.businessContacts);
        setOccasions(data.occasions);
        setMessages(data.messages);
        setScheduledTriggers(data.scheduledTriggers);
        setTransactions(data.transactions);
        setActivities(data.activities);
        fetchSupportTickets()
          .then((res) => {
            setSupportTickets(res.tickets);
            setUnreadSupportCount(res.unreadReplies);
          })
          .catch(() => {});
        try {
          const welcomeKey = `keepup_welcome_sent_${firebaseUser.uid}`;
          if (userProf.categoryMode === 'unset' && !localStorage.getItem(welcomeKey)) {
            localStorage.setItem(welcomeKey, '1');
            void sendActivityEmail({
              subject: 'Welcome to Kee Pup by Sahelz Labs!',
              heading: `Welcome, ${userProf.displayName || 'Friend'}!`,
              body: 'Your private relationship & occasion workspace is ready. Add your first contacts, turn on smart reminders, and never miss a meaningful moment.',
            });
          }
        } catch {
          // ignore
        }
        try {
          if (!localStorage.getItem(`keepup_walkthrough_done_${firebaseUser.uid}`)) {
            setWalkthroughOpen(true);
          }
        } catch {
          // ignore
        }

        // Handle Flutterwave Checkout return URL if present
        const params = new URLSearchParams(window.location.search);
        const flwStatus = params.get('status');
        const flwTransactionId = params.get('transaction_id');
        const flwTxRef = params.get('tx_ref') || '';
        const returnPlan = params.get('flw_plan') || params.get('plan');
        const returnMode = params.get('flw_mode') === 'trial' ? 'trial' : 'paid';
        const returnAutoRenew = params.get('auto_renew') !== '0';
        if (
          flwTransactionId &&
          (flwStatus === 'successful' || flwStatus === 'completed') &&
          (returnPlan === 'monthly' || returnPlan === 'annual')
        ) {
          try {
            const verified = await verifySubscriptionPayment({
              plan: returnPlan,
              autoRenew: returnAutoRenew,
              flwTransactionId,
              flwTxRef,
              mode: returnMode,
            });
            if (verified.subscription) {
              setSubscription(verified.subscription as unknown as UserSubscription);
              if (verified.transaction) {
                setTransactions((prev) => [
                  verified.transaction as unknown as PaymentTransaction,
                  ...prev,
                ]);
              }
            } else {
              const result = await activatePaidSubscription(firebaseUser.uid, verified);
              setSubscription(result.subscription);
              setTransactions((prev) => [result.transaction, ...prev]);
            }
            setActiveSection('settings');
            setFocusSubscription(true);
          } finally {
            window.history.replaceState({}, document.title, window.location.pathname);
          }
        }
      } catch (err) {
        setAuthError(formatFriendlyError(err));
        await signOut(auth);
      } finally {
        setLoadingWorkspace(false);
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, []);

  // Periodic background sync between browser state/Firestore and server scheduler
  useEffect(() => {
    if (!user || !profile) return;
    const timeoutId = setTimeout(() => {
      void syncWithServer();
    }, 800);
    const intervalId = setInterval(() => {
      void syncWithServer();
    }, 20000);
    return () => {
      clearTimeout(timeoutId);
      clearInterval(intervalId);
    };
  }, [user, profile, syncWithServer]);

  // Keep server-side occasion push reminder index synced for out-of-app notifications
  useEffect(() => {
    if (!user || !profile) return;
    void syncOccasionRemindersWithServer(occasions);
  }, [user, profile, occasions]);

  const refreshWorkspace = async (uid: string) => {
    const data = await loadAllUserData(uid);
    setPersonalContacts(data.personalContacts);
    setBusinessContacts(data.businessContacts);
    setOccasions(data.occasions);
    setMessages(data.messages);
    setScheduledTriggers(data.scheduledTriggers);
    setTransactions(data.transactions);
    setActivities(data.activities);
  };

  const handleGoogleSignIn = async () => {
    const rnBridge = (
      window as unknown as { ReactNativeWebView?: { postMessage: (msg: string) => void } }
    ).ReactNativeWebView;
    if (rnBridge) {
      rnBridge.postMessage(JSON.stringify({ type: 'REQUEST_GOOGLE_SIGN_IN' }));
      return;
    }
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      if (code === 'auth/unauthorized-domain') {
        setAuthError(
          `Domain "${window.location.hostname}" is not authorized in Firebase Auth. Add it under Firebase Console → Authentication → Settings → Authorized domains.`,
        );
      } else {
        setAuthError(
          err instanceof Error ? err.message : 'Unable to sign in with Google right now.',
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setHasAutoPlayedBriefing(false);
  };

  const handleDeleteAccount = async () => {
    await deleteMyAccount();
    await signOut(auth);
    setHasAutoPlayedBriefing(false);
  };

  const handleCompleteOnboarding = async (result: OnboardingResult) => {
    if (!user || !profile) return;
    setSavingOnboarding(true);
    try {
      await updateUserProfile(user.uid, {
        categoryMode: result.categoryMode,
        reminderDaysBefore: result.reminderDaysBefore,
        voiceBriefingEnabled: result.voiceBriefingEnabled,
        voiceName: result.voiceName,
        defaultPersonalChannel: result.defaultPersonalChannel,
        defaultBusinessChannel: result.defaultBusinessChannel,
      });

      if (result.firstContact) {
        const fc = result.firstContact;
        if (fc.category === 'personal') {
          await createPersonalContactWithOccasion(user.uid, {
            name: fc.name,
            relationship: fc.relationship,
            importantDate: fc.importantDate,
            importantDateLabel: fc.occasionType,
            importantDateYear: '',
            occasionType: fc.occasionType,
            memories: '',
            phone: '',
            email: '',
            socialMedia: '',
            giftIdeas: '',
            location: '',
            reminderDaysBefore: result.reminderDaysBefore,
            preferredChannel: result.defaultPersonalChannel,
            autoSend: profile.autoSendEnabled,
          });
        } else {
          await createBusinessContactWithOccasion(user.uid, {
            name: fc.name,
            businessName: fc.businessName,
            relationship: fc.relationship,
            importantDate: fc.importantDate,
            importantDateLabel: fc.occasionType,
            importantDateYear: '',
            occasionType: fc.occasionType,
            businessNotes: '',
            phone: '',
            email: '',
            channels: '',
            accountTier: 'Active',
            reminderDaysBefore: result.reminderDaysBefore,
            preferredChannel: result.defaultBusinessChannel,
            autoSend: profile.autoSendEnabled,
          });
        }
        await refreshWorkspace(user.uid);
      }

      setProfile({
        ...profile,
        categoryMode: result.categoryMode,
        reminderDaysBefore: result.reminderDaysBefore,
        voiceBriefingEnabled: result.voiceBriefingEnabled,
        voiceName: result.voiceName,
        defaultPersonalChannel: result.defaultPersonalChannel,
        defaultBusinessChannel: result.defaultBusinessChannel,
      });
      if (forceOnboarding) {
        setForceOnboarding(false);
        window.history.replaceState({}, document.title, '/app');
      }
    } finally {
      setSavingOnboarding(false);
    }
  };

  if (!authReady || loadingWorkspace) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center p-6 transition-colors">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 rounded-xl bg-teal-700 text-white font-display font-bold text-sm flex items-center justify-center mx-auto animate-pulse">
            KP
          </div>
          <p className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Kee Pup
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Loading your relationship workspace...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <SignInScreen
        onGoogleSignIn={handleGoogleSignIn}
        signingIn={signingIn}
        authError={authError}
      />
    );
  }

  if (!profile || profile.categoryMode === 'unset' || forceOnboarding) {
    return (
      <CategoryOnboarding
        userName={user.displayName || 'there'}
        onCompleteOnboarding={handleCompleteOnboarding}
        saving={savingOnboarding}
      />
    );
  }

  const handleCreatePersonal = async (
    payload: Parameters<typeof createPersonalContactWithOccasion>[1],
  ) => {
    const maxFreeContacts = billingConfig?.freeLimits?.maxContacts ?? 5;
    if (
      subscription?.plan === 'free' &&
      personalContacts.length + businessContacts.length >= maxFreeContacts
    ) {
      setFocusSubscription(true);
      setActiveSection('settings');
      throw new Error(
        `Free plan includes up to ${maxFreeContacts} contacts. Start your Pro Trial or upgrade in Settings → Subscription for unlimited contacts.`,
      );
    }
    const { contact } = await createPersonalContactWithOccasion(user.uid, {
      ...payload,
      reminderDaysBefore: profile.reminderDaysBefore,
      preferredChannel: profile.defaultPersonalChannel,
      autoSend: profile.autoSendEnabled,
    });
    void sendActivityEmail({
      subject: `Kee Pup: Saved ${payload.name} to Personal Contacts`,
      heading: 'New Personal Contact Added',
      body: `You added ${payload.name} (${payload.relationship || 'Friend'}) with date ${payload.importantDate}. Kee Pup will remind you ${profile.reminderDaysBefore} days ahead.`,
    });
    await refreshWorkspace(user.uid);
    return contact.id;
  };

  const handleCreateBusiness = async (
    payload: Parameters<typeof createBusinessContactWithOccasion>[1],
  ) => {
    const maxFreeContacts = billingConfig?.freeLimits?.maxContacts ?? 5;
    if (
      subscription?.plan === 'free' &&
      personalContacts.length + businessContacts.length >= maxFreeContacts
    ) {
      setFocusSubscription(true);
      setActiveSection('settings');
      throw new Error(
        `Free plan includes up to ${maxFreeContacts} contacts. Start your Pro Trial or upgrade in Settings → Subscription for unlimited contacts.`,
      );
    }
    const { contact } = await createBusinessContactWithOccasion(user.uid, {
      ...payload,
      reminderDaysBefore: profile.reminderDaysBefore,
      preferredChannel: profile.defaultBusinessChannel,
      autoSend: profile.autoSendEnabled,
    });
    void sendActivityEmail({
      subject: `Kee Pup: Saved ${payload.name} to Business Contacts`,
      heading: 'New Business Contact Added',
      body: `You added ${payload.name} (${payload.businessName || payload.relationship || 'Client'}) with milestone date ${payload.importantDate}.`,
    });
    await refreshWorkspace(user.uid);
    return contact.id;
  };

  const handleUpdatePersonal = async (contact: PersonalContact) => {
    await updatePersonalContact(contact);
    await refreshWorkspace(user.uid);
  };

  const handleUpdateBusiness = async (contact: BusinessContact) => {
    await updateBusinessContact(contact);
    await refreshWorkspace(user.uid);
  };

  const handleBulkImportContacts = async (
    category: ContactCategory,
    rows: Array<{
      name: string;
      relationship: string;
      importantDate: string;
      importantDateLabel?: string;
      email?: string;
      phone?: string;
      notes?: string;
      businessName?: string;
    }>,
  ): Promise<number> => {
    let imported = 0;
    for (const r of rows.slice(0, 100)) {
      if (!r.name?.trim()) continue;
      if (category === 'personal') {
        await createPersonalContactWithOccasion(user.uid, {
          name: r.name.trim(),
          relationship: r.relationship || 'Friend',
          importantDate: r.importantDate || '01-01',
          importantDateLabel: r.importantDateLabel || 'Birthday',
          importantDateYear: '',
          memories: r.notes || '',
          phone: r.phone || '',
          email: r.email || '',
          socialMedia: '',
          giftIdeas: '',
          location: '',
          reminderDaysBefore: profile.reminderDaysBefore,
          preferredChannel: profile.defaultPersonalChannel,
          autoSend: profile.autoSendEnabled,
        });
      } else {
        await createBusinessContactWithOccasion(user.uid, {
          name: r.name.trim(),
          businessName: r.businessName || r.name.trim(),
          relationship: r.relationship || 'Client',
          importantDate: r.importantDate || '01-01',
          importantDateLabel: r.importantDateLabel || 'Client Milestone',
          importantDateYear: '',
          businessNotes: r.notes || '',
          phone: r.phone || '',
          email: r.email || '',
          channels: '',
          accountTier: 'Standard',
          reminderDaysBefore: profile.reminderDaysBefore,
          preferredChannel: profile.defaultBusinessChannel,
          autoSend: profile.autoSendEnabled,
        });
      }
      imported += 1;
    }
    await refreshWorkspace(user.uid);
    return imported;
  };

  const handleDeleteContact = async (
    category: ContactCategory,
    contactId: string,
    linkedOccasionIds?: string[],
  ) => {
    const occIds =
      linkedOccasionIds ||
      occasions
        .filter((o) => o.category === category && o.contactId === contactId)
        .map((o) => o.id);
    await deleteContactAndOccasions(category, contactId, occIds);
    await refreshWorkspace(user.uid);
  };

  const handleAddOccasion = async (payload: {
    category: ContactCategory;
    contactId: string;
    contactName: string;
    title: string;
    occasionType: OccasionType;
    monthDay: string;
    notes: string;
  }) => {
    await createSpecialOccasion(user.uid, {
      ...payload,
      reminderDaysBefore: profile.reminderDaysBefore,
      autoSend: profile.autoSendEnabled,
      preferredChannel:
        payload.category === 'personal'
          ? profile.defaultPersonalChannel
          : profile.defaultBusinessChannel,
    });
    await refreshWorkspace(user.uid);
  };

  const handleUpdateOccasion = async (occasion: SpecialOccasion) => {
    await updateSpecialOccasion(occasion);
    await refreshWorkspace(user.uid);
  };

  const handleDeleteOccasion = async (id: string) => {
    await deleteSpecialOccasion(id);
    await refreshWorkspace(user.uid);
  };

  const handleSaveMessage = async (payload: Parameters<typeof saveOccasionMessage>[1]) => {
    await saveOccasionMessage(user.uid, payload);
    await refreshWorkspace(user.uid);
  };

  const handleCreateTrigger = async (input: Parameters<typeof createScheduledTrigger>[1]) => {
    const created = await createScheduledTrigger(user.uid, input);
    const nextList = [...scheduledTriggers, created];
    setScheduledTriggers(nextList);
    triggersRef.current = nextList;
    await syncTriggersWithServer(nextList, profile.webhookUrl || '');
    await refreshWorkspace(user.uid);
  };

  const handleUpdateTrigger = async (
    triggerId: string,
    updates: Parameters<typeof updateScheduledTrigger>[1],
  ) => {
    await updateScheduledTrigger(triggerId, updates);
    const nextList = scheduledTriggers.map((t) =>
      t.id === triggerId ? { ...t, ...updates } : t,
    );
    setScheduledTriggers(nextList);
    triggersRef.current = nextList;
    await syncTriggersWithServer(nextList, profile.webhookUrl || '');
  };

  const handleDeleteTrigger = async (triggerId: string) => {
    await deleteScheduledTrigger(triggerId);
    await removeTriggerFromServer(triggerId);
    setScheduledTriggers((prev) => prev.filter((t) => t.id !== triggerId));
  };

  const handleToggleTriggerActive = async (trg: ScheduledTrigger) => {
    const nextActive = !trg.isActive;
    await handleUpdateTrigger(trg.id, {
      isActive: nextActive,
      status: nextActive ? 'scheduled' : 'paused',
      deliveryNote: nextActive
        ? 'Re-armed on background scheduler.'
        : 'Paused by user.',
    });
  };

  const handleUpdateSettings = async (updates: Partial<UserProfile>) => {
    await updateUserProfile(user.uid, updates);
    const updatedProfile = { ...profile, ...updates };
    setProfile(updatedProfile);
    if (updates.webhookUrl !== undefined) {
      await syncTriggersWithServer(scheduledTriggers, updates.webhookUrl);
    }
  };

  const handleActivatePaidPlan = async (verified: VerifiedSubscriptionPayment) => {
    if (verified.subscription) {
      setSubscription(verified.subscription as unknown as UserSubscription);
      if (verified.transaction) {
        setTransactions((prev) => [verified.transaction as unknown as PaymentTransaction, ...prev]);
      }
      return;
    }
    const result = await activatePaidSubscription(user.uid, verified);
    setSubscription(result.subscription);
    setTransactions((prev) => [result.transaction, ...prev]);
  };

  const handleUpdateSubscription = async (
    updates: Parameters<typeof updateSubscriptionSettings>[1],
  ) => {
    const updatedSub = await updateSubscriptionSettings(user.uid, updates);
    setSubscription(updatedSub);
    if (updates.status === 'cancelled') {
      void sendActivityEmail({
        subject: 'Kee Pup Subscription Update: Auto-Renewal Cancelled',
        heading: 'Your subscription cancellation is confirmed',
        body: 'We have cancelled auto-renewal on your Kee Pup Pro plan. You can still use your active benefits until the end of your current period, or re-activate anytime in Settings.',
      });
    }
  };

  const handleToggleFavoriteMessage = async (messageId: string) => {
    const current = profile.favoriteMessageIds || [];
    const next = current.includes(messageId)
      ? current.filter((id) => id !== messageId)
      : [...current, messageId].slice(0, 100);
    await updateUserProfile(user.uid, { favoriteMessageIds: next });
    setProfile((prev) => (prev ? { ...prev, favoriteMessageIds: next } : prev));
  };

  const selectedPersonal =
    selectedProfileTarget?.category === 'personal'
      ? personalContacts.find((c) => c.id === selectedProfileTarget.id)
      : undefined;
  const selectedBusiness =
    selectedProfileTarget?.category === 'business'
      ? businessContacts.find((c) => c.id === selectedProfileTarget.id)
      : undefined;

  const composerPersonal =
    composerTarget?.occasion.category === 'personal'
      ? personalContacts.find((c) => c.id === composerTarget.occasion.contactId)
      : undefined;
  const composerBusiness =
    composerTarget?.occasion.category === 'business'
      ? businessContacts.find((c) => c.id === composerTarget.occasion.contactId)
      : undefined;

  const sectionLabel =
    NAV_ITEMS.find((i) => i.id === activeSection)?.label || 'Dashboard';

  return (
    <div className="aurora-shell min-h-screen bg-slate-50 dark:bg-[#040d11] text-slate-900 dark:text-slate-100 flex transition-colors duration-300">
      {/* Desktop Collapsible Sidebar (ChatGPT / Supabase / Vercel style) */}
      <aside
        className={`hidden md:flex md:flex-col sticky top-0 h-screen bg-white/85 dark:bg-[#07151a]/85 backdrop-blur-xl border-r border-slate-200/80 dark:border-teal-500/15 shrink-0 transition-all duration-300 ease-out ${
          sidebarCollapsed ? 'md:w-[74px]' : 'md:w-64'
        }`}
      >
        <div
          className={`h-16 flex items-center border-b border-slate-200/80 dark:border-teal-500/15 ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              {!markImgFailed ? (
                <img
                  src={COMPANION_MARK_SRC}
                  alt="Kee Pup"
                  referrerPolicy="no-referrer"
                  onError={() => setMarkImgFailed(true)}
                  className="w-8 h-8 rounded-xl object-cover border border-slate-200 dark:border-teal-500/25 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-xl bg-teal-700 text-white flex items-center justify-center font-display font-bold text-xs shrink-0">
                  KP
                </div>
              )}
              <span className="font-display text-lg font-bold tracking-tight truncate">
                Kee Pup
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={toggleSidebar}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-2 rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-teal-300 hover:bg-slate-100 dark:hover:bg-teal-500/10 transition-colors cursor-pointer"
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 p-2.5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={sidebarCollapsed ? item.label : undefined}
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-center rounded-xl text-sm font-medium transition-all whitespace-nowrap cursor-pointer ${
                  sidebarCollapsed ? 'justify-center p-2.5' : 'gap-3 px-3.5 py-2.5'
                } ${
                  active
                    ? 'bg-gradient-to-r from-teal-500/20 via-teal-500/10 to-transparent border border-teal-500/30 text-teal-800 dark:text-teal-200 font-semibold shadow-[0_0_20px_-8px_rgba(20,184,166,0.5)]'
                    : 'border border-transparent text-slate-600 dark:text-slate-400 hover:bg-slate-100/80 dark:hover:bg-teal-500/10 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                <span className={active ? 'text-teal-700 dark:text-teal-300' : ''}>{item.icon}</span>
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={() => setActiveSection('settings')}
          title={sidebarCollapsed ? `${profile.displayName} (Settings)` : undefined}
          className={`p-3 border-t border-slate-200/80 dark:border-teal-500/15 flex items-center hover:bg-slate-100/70 dark:hover:bg-teal-500/10 transition-colors cursor-pointer ${
            sidebarCollapsed ? 'justify-center' : 'gap-3 text-left'
          }`}
        >
          <div className="relative shrink-0">
            {profile.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-9 h-9 rounded-full object-cover border border-slate-200 dark:border-teal-500/30"
              />
            ) : (
              <div className="w-9 h-9 rounded-full bg-teal-700 text-white flex items-center justify-center text-xs font-bold">
                {profile.displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-white dark:ring-[#07151a]" />
          </div>
          {!sidebarCollapsed && (
            <div className="min-w-0">
              <p className="text-xs font-semibold truncate">{profile.displayName}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 capitalize truncate">
                {profile.categoryMode === 'both'
                  ? 'Personal & Business'
                  : `${profile.categoryMode} Mode`}
              </p>
            </div>
          )}
        </button>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 sm:h-16 bg-slate-50/80 dark:bg-[#040d11]/80 backdrop-blur-xl border-b border-slate-200/80 dark:border-teal-500/15 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="md:hidden">
              {!markImgFailed ? (
                <img
                  src={COMPANION_MARK_SRC}
                  alt="Kee Pup"
                  referrerPolicy="no-referrer"
                  onError={() => setMarkImgFailed(true)}
                  className="w-8 h-8 rounded-xl object-cover border border-slate-200 dark:border-teal-500/25"
                />
              ) : (
                <div className="w-8 h-8 rounded-xl bg-teal-700 text-white flex items-center justify-center font-display font-bold text-xs">
                  KP
                </div>
              )}
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold truncate">
                {sectionLabel}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton compact />
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Notifications & Support Replies"
                className="relative p-2 rounded-xl border border-slate-200 dark:border-teal-500/20 bg-white dark:bg-[#09181d] text-slate-600 dark:text-slate-300 hover:border-teal-500/50 transition-colors cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadSupportCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-teal-500 text-slate-950 text-[10px] font-bold flex items-center justify-center shadow">
                    {unreadSupportCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setNotifOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="fixed sm:absolute left-3 right-3 sm:left-auto sm:right-0 top-16 sm:top-auto sm:mt-2 sm:w-80 rounded-2xl border border-slate-200 dark:border-teal-500/25 bg-white dark:bg-[#07151a] shadow-2xl p-4 z-50 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-900 dark:text-white">
                      Notifications &amp; Support
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-[11px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                    >
                      Close
                    </button>
                  </div>

                  {supportTickets.filter((t) => Boolean(t.adminReply)).length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                        Support Replies
                      </p>
                      {supportTickets
                        .filter((t) => Boolean(t.adminReply))
                        .slice(0, 4)
                        .map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={async () => {
                              setNotifOpen(false);
                              if (!t.userReadReply) {
                                await markSupportTicketRead(t.id);
                                await refreshSupportTickets();
                              }
                              setActiveSection('settings');
                              setFocusSupport(true);
                            }}
                            className={`w-full text-left rounded-xl p-2.5 border transition-colors cursor-pointer ${
                              !t.userReadReply
                                ? 'bg-teal-500/10 border-teal-500/35'
                                : 'bg-slate-50 dark:bg-[#09181d] border-slate-200/70 dark:border-teal-500/15'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                                {t.subject}
                              </span>
                              {!t.userReadReply && (
                                <span className="w-2 h-2 rounded-full bg-teal-400 shrink-0" />
                              )}
                            </div>
                            <p className="mt-1 text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                              {t.adminReply}
                            </p>
                          </button>
                        ))}
                    </div>
                  )}

                  <div className="pt-1 border-t border-slate-200/70 dark:border-teal-500/15 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        setActiveSection('occasions');
                      }}
                      className="text-xs font-medium text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      View Occasions ({occasions.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setNotifOpen(false);
                        setActiveSection('settings');
                        setFocusSupport(true);
                      }}
                      className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                    >
                      Ask Support
                    </button>
                  </div>
                </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-xl border border-slate-200 dark:border-teal-500/20 bg-white dark:bg-[#09181d] text-slate-600 dark:text-slate-300 hover:border-teal-500/50 transition-colors cursor-pointer"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-teal-700" />
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setAddModalCategory(
                  profile.categoryMode === 'business' ? 'business' : 'personal',
                );
                setAddModalOpen(true);
              }}
              aria-label="Add contact"
              className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-700 dark:bg-teal-500 hover:bg-teal-800 dark:hover:bg-teal-400 text-white dark:text-slate-950 text-xs font-semibold rounded-xl shadow-[0_0_20px_-6px_rgba(20,184,166,0.55)] transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              <span>Add Contact</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('settings')}
              aria-label="Open Settings"
              className={`md:hidden relative rounded-full p-0.5 border-2 transition-colors cursor-pointer ${
                activeSection === 'settings'
                  ? 'border-teal-500'
                  : 'border-slate-200 dark:border-teal-500/30'
              }`}
            >
              {profile.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-teal-700 text-white flex items-center justify-center text-xs font-bold">
                  {profile.displayName.slice(0, 1).toUpperCase()}
                </div>
              )}
              <span className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-50 dark:ring-[#040d11]" />
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-28 md:pb-8 max-w-6xl w-full mx-auto">
          {activeSection === 'dashboard' && (
            <DashboardView
              profile={profile}
              personalContacts={personalContacts}
              businessContacts={businessContacts}
              occasions={occasions}
              messages={messages}
              scheduledTriggers={scheduledTriggers}
              subscription={subscription}
              activities={activities}
              hasAutoPlayedBriefing={hasAutoPlayedBriefing}
              onMarkAutoPlayedBriefing={() => setHasAutoPlayedBriefing(true)}
              onNavigate={setActiveSection}
              onOpenAutoTriggers={() => {
                setMessagesSubTab('triggers');
                setActiveSection('messages');
              }}
              onOpenSubscription={() => {
                setFocusSubscription(true);
                setActiveSection('settings');
              }}
              onToggleTriggerActive={handleToggleTriggerActive}
              onOpenComposer={(occasion, existingMessage) =>
                setComposerTarget({ occasion, existingMessage })
              }
            />
          )}

          {activeSection === 'contacts' && (
            <ContactsView
              categoryMode={profile.categoryMode}
              personalContacts={personalContacts}
              businessContacts={businessContacts}
              onOpenAddContact={(cat) => {
                setAddModalCategory(cat);
                setAddModalOpen(true);
              }}
              onSelectContact={(category, id) => setSelectedProfileTarget({ category, id })}
              onUpdatePersonal={handleUpdatePersonal}
              onUpdateBusiness={handleUpdateBusiness}
              onDeleteContact={(cat, id) => handleDeleteContact(cat, id)}
              onImportContacts={handleBulkImportContacts}
              onNavigate={setActiveSection}
            />
          )}

          {activeSection === 'agent' && (
            <AIAgentView
              categoryMode={profile.categoryMode}
              personalContacts={personalContacts}
              businessContacts={businessContacts}
              occasions={occasions}
              onSavePersonal={handleCreatePersonal}
              onSaveBusiness={handleCreateBusiness}
              onUpdatePersonal={handleUpdatePersonal}
              onUpdateBusiness={handleUpdateBusiness}
            />
          )}

          {activeSection === 'occasions' && (
            <OccasionsView
              categoryMode={profile.categoryMode}
              occasions={occasions}
              messages={messages}
              personalContacts={personalContacts}
              businessContacts={businessContacts}
              onOpenComposer={(occasion, existingMessage) =>
                setComposerTarget({ occasion, existingMessage })
              }
              onAddOccasion={handleAddOccasion}
              onUpdateOccasion={handleUpdateOccasion}
              onDeleteOccasion={handleDeleteOccasion}
            />
          )}

          {activeSection === 'messages' && (
            <SpecialMessagesView
              categoryMode={profile.categoryMode}
              personalContacts={personalContacts}
              businessContacts={businessContacts}
              occasions={occasions}
              favoriteMessageIds={profile.favoriteMessageIds || []}
              defaultAutoSend={profile.autoSendEnabled}
              defaultPersonalChannel={profile.defaultPersonalChannel || 'whatsapp'}
              defaultBusinessChannel={profile.defaultBusinessChannel || 'email'}
              scheduledTriggers={scheduledTriggers}
              webhookUrl={profile.webhookUrl || ''}
              capabilities={capabilities}
              activeSubTab={messagesSubTab}
              onChangeSubTab={setMessagesSubTab}
              onToggleFavorite={handleToggleFavoriteMessage}
              onSaveScheduledMessage={handleSaveMessage}
              onSaveWebhook={(url) => handleUpdateSettings({ webhookUrl: url })}
              onCreateTrigger={handleCreateTrigger}
              onUpdateTrigger={handleUpdateTrigger}
              onDeleteTrigger={handleDeleteTrigger}
              onSyncTriggersNow={syncWithServer}
              onDevicesCountChange={(count) =>
                setCapabilities((prev) => ({ ...prev, subscribedDevicesCount: count }))
              }
              isProUser={Boolean(
                subscription &&
                  subscription.plan !== 'free' &&
                  subscription.status !== 'expired' &&
                  new Date(subscription.expiresAtIso).getTime() > Date.now(),
              )}
              maxFreeTemplates={billingConfig?.freeLimits?.maxTemplates ?? 12}
              onUpgradePrompt={() => {
                setActiveSection('settings');
                setFocusSubscription(true);
              }}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              profile={profile}
              subscription={subscription}
              transactions={transactions}
              capabilities={capabilities}
              focusSubscription={focusSubscription}
              onClearFocusSubscription={() => setFocusSubscription(false)}
              onUpdateSettings={handleUpdateSettings}
              onActivatePaidPlan={handleActivatePaidPlan}
              onUpdateSubscription={handleUpdateSubscription}
              onSignOut={handleSignOut}
              onDeleteAccount={handleDeleteAccount}
              onDevicesCountChange={(count) =>
                setCapabilities((prev) => ({ ...prev, subscribedDevicesCount: count }))
              }
              onReplayWalkthrough={() => setWalkthroughOpen(true)}
              supportTickets={supportTickets}
              onSupportTicketsUpdated={refreshSupportTickets}
              focusSupport={focusSupport}
              onClearFocusSupport={() => setFocusSupport(false)}
            />
          )}
        </main>
      </div>

      {/* Modals */}
      <AddContactModal
        open={addModalOpen}
        initialCategory={addModalCategory}
        allowCategorySwitch={profile.categoryMode === 'both'}
        onClose={() => setAddModalOpen(false)}
        onCreatePersonal={async (payload) => {
          await handleCreatePersonal(payload);
        }}
        onCreateBusiness={async (payload) => {
          await handleCreateBusiness(payload);
        }}
      />

      <ContactProfileModal
        open={Boolean(selectedProfileTarget)}
        category={selectedProfileTarget?.category || 'personal'}
        personalContact={selectedPersonal}
        businessContact={selectedBusiness}
        occasions={occasions}
        messages={messages}
        onClose={() => setSelectedProfileTarget(null)}
        onUpdatePersonal={handleUpdatePersonal}
        onUpdateBusiness={handleUpdateBusiness}
        onDeleteContact={handleDeleteContact}
        onAddOccasion={handleAddOccasion}
        onOpenComposer={(occasion, existingMessage) =>
          setComposerTarget({ occasion, existingMessage })
        }
      />

      <MessageComposerModal
        open={Boolean(composerTarget)}
        onClose={() => setComposerTarget(null)}
        occasion={composerTarget?.occasion || null}
        personalContact={composerPersonal}
        businessContact={composerBusiness}
        existingMessage={composerTarget?.existingMessage}
        defaultAutoSend={profile.autoSendEnabled}
        onSaveMessage={handleSaveMessage}
      />

      <OfflineIndicator />

      <InteractiveWalkthrough
        open={walkthroughOpen}
        onNavigate={(sec) => setActiveSection(sec)}
        onClose={() => {
          setWalkthroughOpen(false);
          try {
            localStorage.setItem(`keepup_walkthrough_done_${user.uid}`, '1');
          } catch {
            // ignore
          }
        }}
      />

      {/* Mobile Bottom Dock (Home · Contacts · Center + Orb · Calendar · More) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-white/95 dark:bg-[#07151a]/95 backdrop-blur-xl border-t border-slate-200/90 dark:border-teal-500/20 px-3 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] flex items-end justify-around"
      >
        <button
          type="button"
          onClick={() => setActiveSection('dashboard')}
          className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer ${
            activeSection === 'dashboard'
              ? 'text-teal-700 dark:text-teal-300'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Home className="w-5 h-5" />
          <span>Home</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('contacts')}
          className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer ${
            activeSection === 'contacts'
              ? 'text-teal-700 dark:text-teal-300'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Users className="w-5 h-5" />
          <span>Contacts</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setAddModalCategory(
              profile.categoryMode === 'business' ? 'business' : 'personal',
            );
            setAddModalOpen(true);
          }}
          aria-label="Quick add contact"
          className="-mt-6 w-13 h-13 rounded-full bg-teal-600 dark:bg-teal-400 text-white dark:text-slate-950 flex items-center justify-center shadow-[0_0_24px_rgba(20,184,166,0.65)] ring-4 ring-slate-50 dark:ring-[#040d11] active:scale-95 transition-transform cursor-pointer"
        >
          <Plus className="w-6 h-6 stroke-[2.5]" />
        </button>

        <button
          type="button"
          onClick={() => setActiveSection('occasions')}
          className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer ${
            activeSection === 'occasions'
              ? 'text-teal-700 dark:text-teal-300'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <CalendarDays className="w-5 h-5" />
          <span>Calendar</span>
        </button>

        <button
          type="button"
          onClick={() => setMoreSheetOpen(true)}
          className={`flex flex-col items-center gap-1 px-3 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer ${
            activeSection === 'agent' ||
            activeSection === 'messages' ||
            activeSection === 'settings'
              ? 'text-teal-700 dark:text-teal-300'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          <Menu className="w-5 h-5" />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile "More" Slide-Up Sheet */}
      <AnimatePresence>
        {moreSheetOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setMoreSheetOpen(false)}
            className="fixed inset-0 z-50 md:hidden bg-slate-950/60 backdrop-blur-xs flex items-end"
          >
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 320 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full rounded-t-3xl bg-white dark:bg-[#08161b] border-t border-slate-200 dark:border-teal-500/20 p-5 pb-8 space-y-3"
            >
              <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-2" />
              <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-teal-500/15">
                <span className="font-display font-bold text-base">More Tools</span>
                <button
                  type="button"
                  onClick={() => setMoreSheetOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActiveSection('agent');
                  setMoreSheetOpen(false);
                }}
                className="w-full flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0b1f25] border border-slate-200/80 dark:border-teal-500/15 text-left"
              >
                <MessageSquareText className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                <div>
                  <p className="text-sm font-semibold">AI Agent &amp; Camera Scan</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Chat, voice notes, or scan a contact list photo
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveSection('messages');
                  setMoreSheetOpen(false);
                }}
                className="w-full flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0b1f25] border border-slate-200/80 dark:border-teal-500/15 text-left"
              >
                <BookOpen className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                <div>
                  <p className="text-sm font-semibold">Special Messages &amp; Triggers</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    120 templates &amp; scheduled auto-send rules
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveSection('settings');
                  setMoreSheetOpen(false);
                }}
                className="w-full flex items-center gap-3 p-3.5 rounded-2xl bg-slate-50 dark:bg-[#0b1f25] border border-slate-200/80 dark:border-teal-500/15 text-left"
              >
                <Settings className="w-5 h-5 text-teal-700 dark:text-teal-400" />
                <div>
                  <p className="text-sm font-semibold">Settings &amp; Subscription</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Voice, channels, push notifications &amp; billing
                  </p>
                </div>
              </button>

              <div className="pt-2 flex items-center gap-2">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-slate-200 dark:border-teal-500/20 text-xs font-semibold"
                >
                  {isDark ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
                  <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMoreSheetOpen(false);
                    void handleSignOut();
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 rounded-xl border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-400 text-xs font-semibold"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <KeePupShell />
    </ErrorBoundary>
  );
}
