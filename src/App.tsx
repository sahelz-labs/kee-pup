import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  CalendarDays,
  LayoutDashboard,
  Menu,
  MessageSquareText,
  Plus,
  Settings,
  Users,
  X,
} from 'lucide-react';
import {
  getRedirectResult,
  onAuthStateChanged,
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
  verifySubscriptionPayment,
  type ServerCapabilities,
  type VerifiedSubscriptionPayment,
} from './services/automationService';
import { initPwaServiceWorker } from './services/pushService';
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

const COMPANION_MARK_SRC = '/src/assets/images/keepup_companion_mark_1796756545469.jpg';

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

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [hasAutoPlayedBriefing, setHasAutoPlayedBriefing] = useState(false);
  const [markImgFailed, setMarkImgFailed] = useState(false);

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
    initPwaServiceWorker();
    void testConnection();
    void getRedirectResult(auth).catch((err) => {
      setAuthError(
        err instanceof Error ? err.message : 'Unable to complete Google sign-in.',
      );
    });
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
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

        // Handle Stripe Checkout return URL if present
        const params = new URLSearchParams(window.location.search);
        const stripeSessionId = params.get('stripe_session_id');
        const returnPlan = params.get('plan');
        const returnAutoRenew = params.get('auto_renew') !== '0';
        if (stripeSessionId && (returnPlan === 'monthly' || returnPlan === 'annual')) {
          try {
            const verified = await verifySubscriptionPayment({
              plan: returnPlan,
              autoRenew: returnAutoRenew,
              stripeSessionId,
            });
            const result = await activatePaidSubscription(firebaseUser.uid, verified);
            setSubscription(result.subscription);
            setTransactions((prev) => [result.transaction, ...prev]);
            setActiveSection('settings');
            setFocusSubscription(true);
          } finally {
            window.history.replaceState({}, document.title, window.location.pathname);
          }
        }
      } catch (err) {
        setAuthError(
          err instanceof Error
            ? `Unable to load workspace: ${err.message}`
            : 'Unable to load workspace. Make sure Firestore rules are published.',
        );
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
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-display text-lg font-semibold text-slate-900">Kee Pup</p>
          <p className="text-xs text-slate-500">Loading your relationship workspace...</p>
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
    const { contact } = await createPersonalContactWithOccasion(user.uid, {
      ...payload,
      reminderDaysBefore: profile.reminderDaysBefore,
      preferredChannel: profile.defaultPersonalChannel,
      autoSend: profile.autoSendEnabled,
    });
    await refreshWorkspace(user.uid);
    return contact.id;
  };

  const handleCreateBusiness = async (
    payload: Parameters<typeof createBusinessContactWithOccasion>[1],
  ) => {
    const { contact } = await createBusinessContactWithOccasion(user.uid, {
      ...payload,
      reminderDaysBefore: profile.reminderDaysBefore,
      preferredChannel: profile.defaultBusinessChannel,
      autoSend: profile.autoSendEnabled,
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
    const result = await activatePaidSubscription(user.uid, verified);
    setSubscription(result.subscription);
    setTransactions((prev) => [result.transaction, ...prev]);
  };

  const handleUpdateSubscription = async (
    updates: Parameters<typeof updateSubscriptionSettings>[1],
  ) => {
    const updatedSub = await updateSubscriptionSettings(user.uid, updates);
    setSubscription(updatedSub);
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
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col bg-white border-r border-slate-200 shrink-0">
        <div className="h-16 px-6 flex items-center gap-3 border-b border-slate-200">
          {!markImgFailed ? (
            <img
              src={COMPANION_MARK_SRC}
              alt="Kee Pup"
              referrerPolicy="no-referrer"
              onError={() => setMarkImgFailed(true)}
              className="w-8 h-8 rounded-lg object-cover border border-slate-200"
            />
          ) : (
            <div className="w-8 h-8 rounded-lg bg-teal-700 text-white flex items-center justify-center font-display font-bold text-xs">
              KP
            </div>
          )}
          <span className="font-display text-lg font-bold tracking-tight text-slate-900">
            Kee Pup
          </span>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-teal-50 text-teal-800'
                    : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200">
          <div className="flex items-center gap-3">
            {profile.photoURL ? (
              <img
                src={profile.photoURL}
                alt={profile.displayName}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-slate-200 text-slate-700 flex items-center justify-center text-xs font-bold shrink-0">
                {profile.displayName.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-900 truncate">{profile.displayName}</p>
              <p className="text-xs text-slate-500 capitalize truncate">
                {profile.categoryMode === 'both'
                  ? 'Personal & Business'
                  : `${profile.categoryMode} Mode`}
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden bg-slate-900/40 flex">
          <div className="w-64 bg-white h-full border-r border-slate-200 flex flex-col">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200">
              <span className="font-display text-lg font-bold text-slate-900">Kee Pup</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="p-4 space-y-1 flex-1">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium ${
                    activeSection === item.id
                      ? 'bg-teal-50 text-teal-800'
                      : 'text-slate-600'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              ))}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-16 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden p-2 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 truncate">
              <span>Kee Pup</span>
              <span aria-hidden="true">/</span>
              <span className="font-medium text-slate-900 truncate">{sectionLabel}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => {
                setAddModalCategory(
                  profile.categoryMode === 'business' ? 'business' : 'personal',
                );
                setAddModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-teal-700 text-white text-xs font-semibold rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Quick Add Contact</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 md:pb-8 max-w-6xl w-full mx-auto">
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

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 inset-x-0 z-40 md:hidden bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 py-1.5 flex items-center justify-around"
      >
        {NAV_ITEMS.slice(0, 5).map((item) => {
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveSection(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2.5 py-1.5 rounded-xl text-[10px] font-semibold transition-colors cursor-pointer ${
                active ? 'text-teal-700 bg-teal-50/80' : 'text-slate-500'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-[60px]">
                {item.id === 'contacts'
                  ? 'Contacts'
                  : item.id === 'occasions'
                    ? 'Occasions'
                    : item.id === 'messages'
                      ? 'Messages'
                      : item.id === 'agent'
                        ? 'AI Agent'
                        : 'Home'}
              </span>
            </button>
          );
        })}
      </nav>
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
