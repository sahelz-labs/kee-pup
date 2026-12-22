import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  CreditCard,
  Download,
  Eye,
  Globe,
  KeyRound,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { useDynamicTheme } from '../hooks/useTheme';
import {
  adminApi,
  type AdminOverviewData,
  type AdminRole,
  type AdminUserDetail,
  type AdminUserRow,
  type PublicBillingConfig,
  type SupportTicket,
} from '../services/adminService';

type AdminTab = 'overview' | 'users' | 'payments' | 'config' | 'admins' | 'visitors' | 'support';

function fmtDate(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function downloadCsv(filename: string, headers: string[], rows: (string | number | boolean)[][]) {
  const escape = (v: string | number | boolean) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

const AdminPage: React.FC = () => {
  const { isDark, toggleTheme } = useDynamicTheme();
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [adminMe, setAdminMe] = useState<{
    uid: string;
    email: string;
    role: AdminRole;
    adminDbReady: boolean;
  } | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [checkingAdmin, setCheckingAdmin] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Data stores
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [payments, setPayments] = useState<Array<Record<string, unknown>>>([]);
  const [config, setConfig] = useState<PublicBillingConfig | null>(null);
  const [admins, setAdmins] = useState<
    Array<{ email: string; role: AdminRole; source: string; addedBy: string; createdAtIso: string }>
  >([]);
  const [visitors, setVisitors] = useState<Array<Record<string, unknown>>>([]);
  const [waitlist, setWaitlist] = useState<Array<Record<string, unknown>>>([]);
  const [auditLogs, setAuditLogs] = useState<Array<Record<string, unknown>>>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicket[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replySendingId, setReplySendingId] = useState<string | null>(null);

  // User filters & modals
  const [userSearch, setUserSearch] = useState('');
  const [userPlanFilter, setUserPlanFilter] = useState<string>('all');
  const [userStatusFilter, setUserStatusFilter] = useState<string>('all');
  const [inspectedUser, setInspectedUser] = useState<AdminUserDetail | null>(null);
  const [inspectLoading, setInspectLoading] = useState(false);

  const [createUserOpen, setCreateUserOpen] = useState(false);
  const [newUserForm, setNewUserForm] = useState({
    email: '',
    password: '',
    displayName: '',
    categoryMode: 'personal' as 'personal' | 'business' | 'both',
    plan: 'free_trial' as 'free_trial' | 'monthly' | 'annual',
  });

  const [planModalUser, setPlanModalUser] = useState<AdminUserRow | null>(null);
  const [planForm, setPlanForm] = useState({
    plan: 'annual' as 'free_trial' | 'monthly' | 'annual',
    status: 'active' as 'trialing' | 'active' | 'cancelled' | 'expired',
    durationDays: 365,
    autoRenew: false,
    recordRevenue: false,
    customPriceUsd: '',
    note: '',
  });

  // Payment filters
  const [paymentSearch, setPaymentSearch] = useState('');
  const [paymentPlanFilter, setPaymentPlanFilter] = useState('all');

  // Config form
  const [configDraft, setConfigDraft] = useState<PublicBillingConfig | null>(null);
  const [monthlyPointsText, setMonthlyPointsText] = useState('');
  const [annualPointsText, setAnnualPointsText] = useState('');
  const [trialPointsText, setTrialPointsText] = useState('');
  const [featureHighlightsText, setFeatureHighlightsText] = useState('');

  // Admin add form
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<AdminRole>('admin');

  // Promo codes
  const [promos, setPromos] = useState<
    Array<{
      code: string;
      bonusDays: number;
      maxUses: number;
      usesCount: number;
      active: boolean;
      expiresAtIso: string;
      createdBy: string;
      createdAtIso: string;
    }>
  >([]);
  const [newPromoForm, setNewPromoForm] = useState({
    code: '',
    bonusDays: 14,
    maxUses: 100,
  });

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => {
    document.title = 'Kee Pup Admin Console';
    const meta = document.querySelector('meta[name="robots"]');
    const prev = meta?.getAttribute('content') || '';
    if (meta) meta.setAttribute('content', 'noindex, nofollow');
    return () => {
      if (meta && prev) meta.setAttribute('content', prev);
    };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  const verifyAdmin = useCallback(async () => {
    if (!firebaseUser) {
      setAdminMe(null);
      setAuthError(null);
      return;
    }
    setCheckingAdmin(true);
    setAuthError(null);
    try {
      const me = await adminApi.getMe();
      setAdminMe(me);
    } catch (err) {
      setAdminMe(null);
      setAuthError(err instanceof Error ? err.message : 'Admin verification failed.');
    } finally {
      setCheckingAdmin(false);
    }
  }, [firebaseUser]);

  useEffect(() => {
    if (authReady) {
      void verifyAdmin();
    }
  }, [authReady, verifyAdmin]);

  const loadTabData = useCallback(
    async (tab: AdminTab) => {
      if (!adminMe) return;
      setBusy(true);
      try {
        if (tab === 'overview') {
          const data = await adminApi.getOverview();
          setOverview(data);
        } else if (tab === 'users') {
          const data = await adminApi.getUsers();
          setUsers(data.users);
        } else if (tab === 'payments') {
          const data = await adminApi.getPayments();
          setPayments(data.transactions);
        } else if (tab === 'config') {
          const [cfg, promoRes] = await Promise.all([
            adminApi.getConfig(),
            adminApi.getPromos().catch(() => ({ promos: [] })),
          ]);
          setConfig(cfg);
          setConfigDraft(cfg);
          setPromos(promoRes.promos);
          setTrialPointsText((cfg.trialPoints || []).join('\n'));
          setMonthlyPointsText((cfg.monthlyPoints || []).join('\n'));
          setAnnualPointsText((cfg.annualPoints || []).join('\n'));
          setFeatureHighlightsText((cfg.featureHighlights || []).join('\n'));
        } else if (tab === 'admins') {
          const [adm, logs] = await Promise.all([adminApi.getAdmins(), adminApi.getAuditLogs()]);
          setAdmins(adm.admins);
          setAuditLogs(logs.logs);
        } else if (tab === 'visitors') {
          const [vis, wl] = await Promise.all([adminApi.getVisitors(), adminApi.getWaitlist()]);
          setVisitors(vis.visits);
          setWaitlist(wl.waitlist);
        } else if (tab === 'support') {
          const sup = await adminApi.getSupportTickets();
          setSupportTickets(sup.tickets);
        }
      } catch (err) {
        showToast('err', err instanceof Error ? err.message : 'Failed to load admin data');
      } finally {
        setBusy(false);
      }
    },
    [adminMe, showToast],
  );

  useEffect(() => {
    if (adminMe) {
      void loadTabData(activeTab);
    }
  }, [adminMe, activeTab, loadTabData]);

  const handleGoogleSignIn = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Sign-in failed');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setAdminMe(null);
  };

  const handleInspectUser = async (uid: string) => {
    setInspectLoading(true);
    try {
      const detail = await adminApi.getUserDetail(uid);
      setInspectedUser(detail);
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not load user detail');
    } finally {
      setInspectLoading(false);
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await adminApi.createUser(newUserForm);
      showToast('ok', `Created user ${newUserForm.email}`);
      setCreateUserOpen(false);
      setNewUserForm({
        email: '',
        password: '',
        displayName: '',
        categoryMode: 'personal',
        plan: 'free_trial',
      });
      await loadTabData('users');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to create user');
    } finally {
      setBusy(false);
    }
  };

  const openPlanModal = (u: AdminUserRow) => {
    const currentPlan = (u.subscription?.plan as 'free_trial' | 'monthly' | 'annual') || 'annual';
    setPlanModalUser(u);
    setPlanForm({
      plan: currentPlan,
      status: currentPlan === 'free_trial' ? 'trialing' : 'active',
      durationDays: currentPlan === 'annual' ? 365 : 30,
      autoRenew: u.subscription?.autoRenew ?? false,
      recordRevenue: false,
      customPriceUsd: '',
      note: 'Admin plan adjustment',
    });
  };

  const handleUpdateSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planModalUser) return;
    setBusy(true);
    try {
      await adminApi.updateUserSubscription(planModalUser.uid, {
        plan: planForm.plan,
        status: planForm.status,
        durationDays: Number(planForm.durationDays) || 30,
        autoRenew: planForm.autoRenew,
        recordRevenue: planForm.recordRevenue,
        customPriceUsd:
          planForm.customPriceUsd.trim() !== '' ? Number(planForm.customPriceUsd) : undefined,
        note: planForm.note,
      });
      showToast('ok', `Updated plan for ${planModalUser.email}`);
      setPlanModalUser(null);
      await loadTabData('users');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to update subscription');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleDisable = async (u: AdminUserRow) => {
    if (!confirm(`${u.disabled ? 'Enable' : 'Disable'} account ${u.email}?`)) return;
    setBusy(true);
    try {
      await adminApi.setUserDisabled(u.uid, !u.disabled);
      showToast('ok', `${u.disabled ? 'Enabled' : 'Disabled'} ${u.email}`);
      await loadTabData('users');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Status update failed');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteUser = async (u: AdminUserRow) => {
    if (
      !confirm(
        `PERMANENTLY delete ${u.email} and all their contacts, occasions, triggers, and subscription? This cannot be undone.`,
      )
    ) {
      return;
    }
    setBusy(true);
    try {
      await adminApi.deleteUser(u.uid);
      showToast('ok', `Deleted ${u.email}`);
      if (inspectedUser?.uid === u.uid) setInspectedUser(null);
      await loadTabData('users');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Delete failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configDraft) return;
    setBusy(true);
    try {
      const updated = await adminApi.updateConfig({
        ...configDraft,
        trialDays: Number(configDraft.trialDays),
        monthlyPriceUsd: Number(configDraft.monthlyPriceUsd),
        annualPriceUsd: Number(configDraft.annualPriceUsd),
        aiRateLimitPerMinute: Number(configDraft.aiRateLimitPerMinute),
        trialPoints: trialPointsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        monthlyPoints: monthlyPointsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        annualPoints: annualPointsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        featureHighlights: featureHighlightsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setConfig(updated);
      setConfigDraft(updated);
      showToast('ok', 'Live configuration saved & published to Landing Page + Checkout');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Failed to save config');
    } finally {
      setBusy(false);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAdminEmail.trim()) return;
    setBusy(true);
    try {
      await adminApi.addAdmin(newAdminEmail.trim(), newAdminRole);
      showToast('ok', `Added ${newAdminEmail.trim()} as ${newAdminRole}`);
      setNewAdminEmail('');
      await loadTabData('admins');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not add admin');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveAdmin = async (email: string) => {
    if (!confirm(`Remove admin access for ${email}?`)) return;
    setBusy(true);
    try {
      await adminApi.removeAdmin(email);
      showToast('ok', `Removed ${email}`);
      await loadTabData('admins');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not remove admin');
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPromoForm.code.trim()) return;
    setBusy(true);
    try {
      await adminApi.createPromo({
        code: newPromoForm.code.trim().toUpperCase(),
        bonusDays: Number(newPromoForm.bonusDays) || 14,
        maxUses: Number(newPromoForm.maxUses) || 100,
      });
      showToast('ok', `Created promo code ${newPromoForm.code.trim().toUpperCase()}`);
      setNewPromoForm({ code: '', bonusDays: 14, maxUses: 100 });
      await loadTabData('config');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not create promo code');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePromo = async (code: string) => {
    if (!confirm(`Delete promo code ${code}?`)) return;
    setBusy(true);
    try {
      await adminApi.deletePromo(code);
      showToast('ok', `Deleted promo code ${code}`);
      await loadTabData('config');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Could not delete promo code');
    } finally {
      setBusy(false);
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (q) {
        const hay = `${u.email} ${u.displayName} ${u.uid}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (userPlanFilter !== 'all' && (u.subscription?.plan || 'none') !== userPlanFilter) {
        return false;
      }
      if (userStatusFilter === 'disabled' && !u.disabled) return false;
      if (userStatusFilter === 'active' && u.disabled) return false;
      return true;
    });
  }, [users, userSearch, userPlanFilter, userStatusFilter]);

  const filteredPayments = useMemo(() => {
    const q = paymentSearch.trim().toLowerCase();
    return payments.filter((tx) => {
      if (paymentPlanFilter !== 'all' && tx.plan !== paymentPlanFilter) return false;
      if (q) {
        const hay = `${tx.id ?? ''} ${tx.ownerEmail ?? ''} ${tx.ownerId ?? ''} ${tx.paymentMethodLabel ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [payments, paymentSearch, paymentPlanFilter]);

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'users', label: 'Users', icon: <Users className="w-4 h-4" /> },
    { id: 'payments', label: 'Finance', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'config', label: 'Plans & Config', icon: <Settings className="w-4 h-4" /> },
    { id: 'admins', label: 'Admins & Audit', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'visitors', label: 'Visitors & Waitlist', icon: <Globe className="w-4 h-4" /> },
    { id: 'support', label: 'Support', icon: <LifeBuoy className="w-4 h-4" /> },
  ];

  // Auth Gate Screen
  if (!authReady || checkingAdmin) {
    return (
      <div className="min-h-screen aurora-bg flex items-center justify-center p-6">
        <div className="glass-card rounded-2xl p-8 max-w-sm w-full text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-teal-500/15 border border-teal-500/30 flex items-center justify-center mx-auto">
            <Shield className="w-6 h-6 text-teal-500 animate-pulse" />
          </div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Verifying Kee Pup Admin Session...
          </p>
        </div>
      </div>
    );
  }

  if (!firebaseUser || !adminMe) {
    return (
      <div className="min-h-screen aurora-bg flex items-center justify-center p-4 sm:p-6">
        <div className="glass-card rounded-3xl p-8 max-w-md w-full space-y-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-teal-600 text-white flex items-center justify-center shadow-md shadow-teal-600/20">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                  Sahelz Labs · Restricted
                </p>
                <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                  Kee Pup Admin Console
                </h1>
              </div>
            </div>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              title="Toggle theme"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>

          {!firebaseUser ? (
            <div className="space-y-4">
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                Sign in with an authorized administrator Google account to manage users, live
                pricing, Flutterwave USD payments, and real-time analytics.
              </p>
              <button
                type="button"
                onClick={handleGoogleSignIn}
                className="w-full py-3 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-lg shadow-teal-600/20 cursor-pointer"
              >
                <KeyRound className="w-4 h-4" />
                <span>Sign in with Google</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-red-500/10 border border-red-500/30 flex items-start gap-3">
                <ShieldAlert className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
                <div className="text-xs text-red-700 dark:text-red-300 space-y-1">
                  <p className="font-semibold">Access Denied</p>
                  <p>
                    Signed in as <strong>{firebaseUser.email}</strong>.{' '}
                    {authError || 'This account does not have administrator privileges.'}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="flex-1 py-2.5 px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Switch Google Account
                </button>
                <a
                  href="/app"
                  className="py-2.5 px-4 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700"
                >
                  Go to App
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen aurora-bg text-slate-900 dark:text-slate-100 flex flex-col lg:flex-row">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 border-r border-slate-200/70 dark:border-white/10 bg-white/75 dark:bg-slate-950/70 backdrop-blur-xl transition-all duration-200 ${
          sidebarCollapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-slate-200/60 dark:border-white/10">
          {!sidebarCollapsed && (
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/keepup-logo.jpg"
                alt="Kee Pup"
                className="w-8 h-8 rounded-xl object-cover border border-slate-200 dark:border-teal-500/25 shrink-0"
              />
              <div className="min-w-0">
                <p className="font-display text-sm font-bold truncate">Kee Pup Admin</p>
                <p className="text-[10px] text-teal-600 dark:text-teal-400 uppercase font-semibold tracking-wider">
                  {adminMe.role.replace('_', ' ')}
                </p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((v) => !v)}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/10 cursor-pointer"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-teal-600 text-white shadow-md shadow-teal-600/20'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-white/10'
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                {!sidebarCollapsed && <span className="truncate">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200/60 dark:border-white/10 space-y-2">
          {!sidebarCollapsed && (
            <div className="px-3 py-2 rounded-xl bg-slate-100/80 dark:bg-white/5 text-[11px]">
              <p className="font-semibold truncate">{adminMe.email}</p>
              <p className="text-slate-500 dark:text-slate-400">
                Admin DB: {adminMe.adminDbReady ? 'Connected' : 'Fallback'}
              </p>
            </div>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-red-600 dark:text-red-400 hover:bg-red-500/10 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            {!sidebarCollapsed && <span>Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 h-14 px-4 border-b border-slate-200/70 dark:border-white/10 bg-white/80 dark:bg-slate-950/80 backdrop-blur-xl flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="p-2 -ml-2 rounded-xl hover:bg-slate-200/60 dark:hover:bg-white/10 cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="inline-flex items-center gap-2 font-display text-sm font-bold">
            <img src="/keepup-logo.jpg" alt="Kee Pup" className="w-6 h-6 rounded-lg object-cover" />
            Kee Pup Admin
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadTabData(activeTab)}
            className="p-2 rounded-xl hover:bg-slate-200/60 dark:hover:bg-white/10 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${busy ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="p-2 rounded-xl hover:bg-slate-200/60 dark:hover:bg-white/10 cursor-pointer"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-slate-950/60 backdrop-blur-xs flex">
          <div className="w-72 bg-white dark:bg-slate-950 h-full p-4 flex flex-col justify-between border-r border-slate-200 dark:border-white/10">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="font-display text-base font-bold">Kee Pup Admin</span>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-1">
                {navItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileDrawerOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                      activeTab === item.id
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-xs font-semibold text-red-500 bg-red-500/10 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out ({adminMe.email})</span>
            </button>
          </div>
          <div className="flex-1" onClick={() => setMobileDrawerOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto space-y-6">
        {/* Desktop Top Action Bar */}
        <div className="hidden lg:flex items-center justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
              Kee Pup Control Plane
            </p>
            <h1 className="font-display text-2xl font-bold">
              {navItems.find((n) => n.id === activeTab)?.label}
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadTabData(activeTab)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl glass-card text-xs font-semibold hover:border-teal-500/50 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2.5 rounded-xl glass-card hover:border-teal-500/50 cursor-pointer"
              title="Toggle Day / Night"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Toast Banner */}
        {toast && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
              toast.type === 'ok'
                ? 'bg-teal-500/15 border-teal-500/40 text-teal-800 dark:text-teal-200'
                : 'bg-red-500/15 border-red-500/40 text-red-800 dark:text-red-200'
            }`}
          >
            <span>{toast.text}</span>
            <button type="button" onClick={() => setToast(null)} className="cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* TAB 1: OVERVIEW & ANALYTICS */}
        {activeTab === 'overview' && overview && (
          <div className="space-y-6">
            {/* Top KPI Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="glass-card rounded-2xl p-4 space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">Total Users</p>
                <p className="font-display text-2xl font-bold tabular-nums">{overview.users.total}</p>
                <p className="text-[11px] text-teal-600 dark:text-teal-400 tabular-nums">
                  {overview.users.active24h} active 24h · {overview.users.new7d} new 7d
                </p>
              </div>
              <div className="glass-card rounded-2xl p-4 space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">Total Revenue (USD)</p>
                <p className="font-display text-2xl font-bold tabular-nums">
                  ${overview.finance.totalRevenueUsd.toFixed(2)}
                </p>
                <p className="text-[11px] text-teal-600 dark:text-teal-400 tabular-nums">
                  ${overview.finance.revenue30dUsd.toFixed(2)} last 30d ·{' '}
                  {overview.finance.verifiedTransactions} tx
                </p>
              </div>
              <div className="glass-card rounded-2xl p-4 space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">Visits Today</p>
                <p className="font-display text-2xl font-bold tabular-nums">
                  {overview.traffic.visitsToday}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {overview.traffic.uniqueSessionsToday} unique sessions
                </p>
              </div>
              <div className="glass-card rounded-2xl p-4 space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">Contacts &amp; Waitlist</p>
                <p className="font-display text-2xl font-bold tabular-nums">
                  {overview.content.personalContacts + overview.content.businessContacts}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                  {overview.content.occasions} occasions · {overview.content.waitlistCount} waitlist
                </p>
              </div>
            </div>

            {/* Hourly & Daily Traffic Charts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="glass-card rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold flex items-center gap-2">
                    <BarChart3 className="w-4 h-4 text-teal-500" />
                    <span>Last 24 Hours (Hourly Visits)</span>
                  </h2>
                  <span className="text-[11px] text-slate-500">UTC</span>
                </div>
                <div className="h-36 flex items-end gap-1 pt-4">
                  {(() => {
                    const max = Math.max(1, ...overview.traffic.hourlyTraffic.map((h) => h.visits));
                    return overview.traffic.hourlyTraffic.map((h) => (
                      <div
                        key={h.hour}
                        className="flex-1 flex flex-col items-center gap-1 group"
                        title={`${h.hour}: ${h.visits} visits`}
                      >
                        <div
                          className="w-full rounded-t-md bg-teal-500/80 group-hover:bg-teal-400 transition-all min-h-[3px]"
                          style={{ height: `${Math.max(4, (h.visits / max) * 100)}%` }}
                        />
                        <span className="text-[9px] text-slate-400 hidden sm:block">
                          {Number(h.hour.slice(0, 2)) % 4 === 0 ? h.hour.slice(0, 2) : ''}
                        </span>
                      </div>
                    ));
                  })()}
                </div>
              </div>

              <div className="glass-card rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold flex items-center gap-2">
                    <Activity className="w-4 h-4 text-teal-500" />
                    <span>Last 14 Days (Daily Traffic)</span>
                  </h2>
                  <span className="text-[11px] text-slate-500">Sampled {overview.traffic.sampledTotal}</span>
                </div>
                <div className="h-36 flex items-end gap-1.5 pt-4">
                  {(() => {
                    const max = Math.max(1, ...overview.traffic.dailyTraffic.map((d) => d.visits));
                    return overview.traffic.dailyTraffic.map((d) => (
                      <div
                        key={d.date}
                        className="flex-1 flex flex-col items-center gap-1 group"
                        title={`${d.date}: ${d.visits} visits`}
                      >
                        <div
                          className="w-full rounded-t-md bg-cyan-500/80 group-hover:bg-cyan-400 transition-all min-h-[3px]"
                          style={{ height: `${Math.max(4, (d.visits / max) * 100)}%` }}
                        />
                        <span className="text-[9px] text-slate-400">{d.date.slice(8)}</span>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            </div>

            {/* Breakdown Grid: Subscriptions, Devices, Top Paths, Recent Audits */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="glass-card rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-sm font-bold">Plans &amp; Statuses</h3>
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Free Trial</span>
                    <span className="font-semibold tabular-nums">{overview.subscriptions.plans.free_trial}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Monthly ($1.50+)</span>
                    <span className="font-semibold tabular-nums">{overview.subscriptions.plans.monthly}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Annual ($12+)</span>
                    <span className="font-semibold text-teal-600 dark:text-teal-400 tabular-nums">
                      {overview.subscriptions.plans.annual}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 flex justify-between">
                    <span className="text-slate-500">Active / Trialing</span>
                    <span className="font-semibold tabular-nums">
                      {overview.subscriptions.statuses.active} / {overview.subscriptions.statuses.trialing}
                    </span>
                  </div>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-sm font-bold">Devices &amp; Top Paths</h3>
                <div className="flex items-center gap-3 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-teal-500/15 text-teal-700 dark:text-teal-300 font-semibold">
                    Mobile: {overview.traffic.devices.mobile}
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/10 font-semibold">
                    Desktop: {overview.traffic.devices.desktop}
                  </span>
                </div>
                <div className="space-y-1.5 pt-2 text-xs">
                  {overview.traffic.topPaths.slice(0, 5).map((p) => (
                    <div key={p.path} className="flex justify-between">
                      <span className="font-mono text-[11px] truncate">{p.path}</span>
                      <span className="font-semibold tabular-nums">{p.count}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="glass-card rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-sm font-bold">Recent Admin Audit</h3>
                <div className="space-y-2 max-h-44 overflow-y-auto text-xs">
                  {overview.recentAuditLogs.length === 0 ? (
                    <p className="text-slate-500">No admin actions recorded yet.</p>
                  ) : (
                    overview.recentAuditLogs.map((l) => (
                      <div key={l.id} className="p-2 rounded-lg bg-slate-100/70 dark:bg-white/5">
                        <p className="font-semibold truncate">{l.action}</p>
                        <p className="text-[11px] text-slate-500 truncate">
                          {l.actorEmail} · {l.detail}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: USERS */}
        {activeTab === 'users' && (
          <div className="space-y-4">
            <div className="glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search email, name, or UID..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 text-xs"
                  />
                </div>
                <select
                  value={userPlanFilter}
                  onChange={(e) => setUserPlanFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 text-xs"
                >
                  <option value="all">All Plans</option>
                  <option value="free_trial">Free Trial</option>
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                </select>
                <select
                  value={userStatusFilter}
                  onChange={(e) => setUserStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 text-xs"
                >
                  <option value="all">All Accounts</option>
                  <option value="active">Active Only</option>
                  <option value="disabled">Disabled Only</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => setCreateUserOpen(true)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer shrink-0"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add User</span>
              </button>
            </div>

            <div className="glass-card rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/80 dark:bg-white/5 border-b border-slate-200/70 dark:border-white/10 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">Mode</th>
                      <th className="px-4 py-3">Plan &amp; Status</th>
                      <th className="px-4 py-3">Last Active</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                    {filteredUsers.map((u) => (
                      <tr key={u.uid} className="hover:bg-slate-50/70 dark:hover:bg-white/5">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-teal-600/20 text-teal-600 dark:text-teal-300 flex items-center justify-center font-bold shrink-0">
                              {(u.displayName || u.email || '?').charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold truncate max-w-[180px]">
                                {u.displayName || 'Unnamed User'}
                                {u.disabled && (
                                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-red-500/15 text-red-600 dark:text-red-400 text-[10px]">
                                    Disabled
                                  </span>
                                )}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate max-w-[200px]">
                                {u.email || u.uid}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 capitalize">{u.categoryMode}</td>
                        <td className="px-4 py-3">
                          {u.subscription ? (
                            <div>
                              <span className="font-semibold capitalize">
                                {u.subscription.plan.replace('_', ' ')}
                              </span>{' '}
                              <span className="text-[11px] text-slate-500">
                                ({u.subscription.status})
                              </span>
                            </div>
                          ) : (
                            <span className="text-slate-400">No record</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-slate-500 tabular-nums">
                          {fmtDate(u.lastActiveAtIso || u.lastSignInTime)}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleInspectUser(u.uid)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:border-teal-500 cursor-pointer"
                              title="Inspect full activity & logs"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openPlanModal(u)}
                              className="px-2.5 py-1.5 rounded-lg bg-teal-600/15 text-teal-700 dark:text-teal-300 font-semibold hover:bg-teal-600/25 cursor-pointer"
                              title="Promote or edit plan"
                            >
                              Plan
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleToggleDisable(u)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:border-amber-500 cursor-pointer"
                              title={u.disabled ? 'Enable account' : 'Disable account'}
                            >
                              {u.disabled ? (
                                <UserCheck className="w-3.5 h-3.5 text-teal-500" />
                              ) : (
                                <UserMinus className="w-3.5 h-3.5 text-amber-500" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteUser(u)}
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-white/10 hover:border-red-500 text-red-500 cursor-pointer"
                              title="Delete account permanently"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {filteredUsers.length === 0 && (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-slate-500">
                          No users match the current filter.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: FINANCE & PAYMENTS */}
        {activeTab === 'payments' && (
          <div className="space-y-4">
            <div className="glass-card rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative flex-1 min-w-[200px]">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={paymentSearch}
                    onChange={(e) => setPaymentSearch(e.target.value)}
                    placeholder="Search tx ID, email, method..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 text-xs"
                  />
                </div>
                <select
                  value={paymentPlanFilter}
                  onChange={(e) => setPaymentPlanFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 text-xs"
                >
                  <option value="all">All Plans</option>
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    'keepup-payments-usd.csv',
                    ['ID', 'Email', 'Plan', 'Amount USD', 'Status', 'Mode', 'Created'],
                    filteredPayments.map((t) => [
                      String(t.id ?? ''),
                      String(t.ownerEmail ?? t.ownerId ?? ''),
                      String(t.plan ?? ''),
                      Number(t.amountUsd ?? 0),
                      String(t.status ?? ''),
                      String(t.verificationMode ?? ''),
                      String(t.createdAtIso ?? ''),
                    ]),
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export CSV</span>
              </button>
            </div>

            <div className="glass-card rounded-2xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/80 dark:bg-white/5 border-b border-slate-200/70 dark:border-white/10 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Transaction</th>
                      <th className="px-4 py-3">User</th>
                      <th className="px-4 py-3">Plan</th>
                      <th className="px-4 py-3">Amount (USD)</th>
                      <th className="px-4 py-3">Method / Mode</th>
                      <th className="px-4 py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                    {filteredPayments.map((tx) => (
                      <tr key={String(tx.id)} className="hover:bg-slate-50/70 dark:hover:bg-white/5">
                        <td className="px-4 py-3 font-mono text-[11px]">{String(tx.id)}</td>
                        <td className="px-4 py-3">{String(tx.ownerEmail || tx.ownerId || '—')}</td>
                        <td className="px-4 py-3 capitalize font-semibold">{String(tx.plan || '—')}</td>
                        <td className="px-4 py-3 font-bold tabular-nums text-teal-600 dark:text-teal-400">
                          ${Number(tx.amountUsd ?? 0).toFixed(2)}
                        </td>
                        <td className="px-4 py-3">
                          {String(tx.paymentMethodLabel || tx.verificationMode || '—')}
                        </td>
                        <td className="px-4 py-3 text-slate-500 tabular-nums">
                          {fmtDate(String(tx.createdAtIso || ''))}
                        </td>
                      </tr>
                    ))}
                    {filteredPayments.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                          No transactions recorded yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: PLANS & APP CONFIG */}
        {activeTab === 'config' && configDraft && (
          <>
          <form onSubmit={handleSaveConfig} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="glass-card rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-sm font-bold">Free Trial</h3>
                <label className="block text-xs">
                  <span className="text-slate-500">Trial Days</span>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={configDraft.trialDays}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, trialDays: Number(e.target.value) })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
                <label className="block text-xs">
                  <span className="text-slate-500">Label</span>
                  <input
                    type="text"
                    value={configDraft.trialLabel}
                    onChange={(e) => setConfigDraft({ ...configDraft, trialLabel: e.target.value })}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
                <label className="block text-xs">
                  <span className="text-slate-500">Feature Bullets (one per line)</span>
                  <textarea
                    rows={4}
                    value={trialPointsText}
                    onChange={(e) => setTrialPointsText(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
              </div>

              <div className="glass-card rounded-2xl p-5 space-y-3">
                <h3 className="font-display text-sm font-bold">Monthly Plan (USD)</h3>
                <label className="block text-xs">
                  <span className="text-slate-500">Price (USD)</span>
                  <input
                    type="number"
                    step="0.01"
                    min={0.5}
                    value={configDraft.monthlyPriceUsd}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, monthlyPriceUsd: Number(e.target.value) })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
                <label className="block text-xs">
                  <span className="text-slate-500">Label</span>
                  <input
                    type="text"
                    value={configDraft.monthlyLabel}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, monthlyLabel: e.target.value })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
                <label className="block text-xs">
                  <span className="text-slate-500">Feature Bullets (one per line)</span>
                  <textarea
                    rows={4}
                    value={monthlyPointsText}
                    onChange={(e) => setMonthlyPointsText(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
              </div>

              <div className="glass-card rounded-2xl p-5 space-y-3 border-teal-500/40">
                <h3 className="font-display text-sm font-bold text-teal-600 dark:text-teal-400">
                  Annual Plan (USD)
                </h3>
                <label className="block text-xs">
                  <span className="text-slate-500">Price (USD)</span>
                  <input
                    type="number"
                    step="0.01"
                    min={1}
                    value={configDraft.annualPriceUsd}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, annualPriceUsd: Number(e.target.value) })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
                <label className="block text-xs">
                  <span className="text-slate-500">Label</span>
                  <input
                    type="text"
                    value={configDraft.annualLabel}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, annualLabel: e.target.value })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
                <label className="block text-xs">
                  <span className="text-slate-500">Feature Bullets (one per line)</span>
                  <textarea
                    rows={4}
                    value={annualPointsText}
                    onChange={(e) => setAnnualPointsText(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
              </div>
            </div>

            <div className="glass-card rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="block text-xs">
                <span className="text-slate-500">Google Play Store URL (optional)</span>
                <input
                  type="url"
                  value={configDraft.googlePlayUrl}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, googlePlayUrl: e.target.value })
                  }
                  placeholder="https://play.google.com/store/apps/details?id=..."
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                />
              </label>
              <label className="block text-xs">
                <span className="text-slate-500">Top Announcement / Maintenance Banner</span>
                <input
                  type="text"
                  value={configDraft.maintenanceBanner}
                  onChange={(e) =>
                    setConfigDraft({ ...configDraft, maintenanceBanner: e.target.value })
                  }
                  placeholder="Leave blank to hide banner"
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                />
              </label>
              <label className="block text-xs">
                <span className="text-slate-500">AI Rate Limit (req / min)</span>
                <input
                  type="number"
                  min={5}
                  max={500}
                  value={configDraft.aiRateLimitPerMinute}
                  onChange={(e) =>
                    setConfigDraft({
                      ...configDraft,
                      aiRateLimitPerMinute: Number(e.target.value),
                    })
                  }
                  className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                />
              </label>
            </div>

            <div className="glass-card rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-bold">
                  Live Site Content &amp; Published Core Features (Web + Mobile)
                </h3>
                <p className="text-xs text-slate-500">
                  Any update here publishes instantly across the Web Landing Page, Web App, and Native Android App.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <label className="block">
                  <span className="text-slate-500">Hero Badge Text</span>
                  <input
                    type="text"
                    value={configDraft.heroBadge || ''}
                    onChange={(e) => setConfigDraft({ ...configDraft, heroBadge: e.target.value })}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-500">Hero Headline</span>
                  <input
                    type="text"
                    value={configDraft.heroHeadline || ''}
                    onChange={(e) => setConfigDraft({ ...configDraft, heroHeadline: e.target.value })}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
                <label className="block md:col-span-2">
                  <span className="text-slate-500">Hero Subtitle</span>
                  <textarea
                    rows={2}
                    value={configDraft.heroSubtitle || ''}
                    onChange={(e) => setConfigDraft({ ...configDraft, heroSubtitle: e.target.value })}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
                <label className="block md:col-span-2">
                  <span className="text-slate-500">Landing Stock Photo URL</span>
                  <input
                    type="url"
                    value={configDraft.heroImageUrl || ''}
                    onChange={(e) => setConfigDraft({ ...configDraft, heroImageUrl: e.target.value })}
                    placeholder="https://images.unsplash.com/..."
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
                <label className="block md:col-span-2">
                  <span className="text-slate-500">Published Core Features (1 per line — appears on Landing &amp; Mobile)</span>
                  <textarea
                    rows={4}
                    value={featureHighlightsText}
                    onChange={(e) => setFeatureHighlightsText(e.target.value)}
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
              </div>
              <div className="pt-2 border-t border-slate-200/60 dark:border-white/10 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500">
                  Not receiving lifecycle or trial reminder emails? Verify <code className="text-teal-600 dark:text-teal-300">RESEND_API_KEY</code> &amp; verified domain <code className="text-teal-600 dark:text-teal-300">RESEND_FROM_EMAIL</code> on Railway.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      const res = await adminApi.testEmail();
                      showToast('ok', `Test email sent from ${res.from}! Check your inbox.`);
                    } catch (err) {
                      showToast('err', err instanceof Error ? err.message : 'Test email failed.');
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-teal-600 text-white hover:bg-teal-500 cursor-pointer shrink-0"
                >
                  Send Test Email Now
                </button>
              </div>
            </div>

            <div className="glass-card rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-bold">
                  Android App Distribution (.apk Direct Download)
                </h3>
                <p className="text-xs text-slate-500">
                  Upload an .apk file or paste your Expo / GitHub Release .apk link so visitors can
                  download the Android app directly from your Landing Page before Play Store approval.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <label className="block md:col-span-2">
                  <span className="text-slate-500">Direct APK Download URL (Expo or /download/keepup.apk)</span>
                  <input
                    type="text"
                    value={configDraft.androidApkUrl || ''}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, androidApkUrl: e.target.value })
                    }
                    placeholder="https://expo.dev/artifacts/eas/...apk or /download/keepup.apk"
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-500">APK Version Label</span>
                  <input
                    type="text"
                    value={configDraft.androidApkVersion || 'v1.0.0'}
                    onChange={(e) =>
                      setConfigDraft({ ...configDraft, androidApkVersion: e.target.value })
                    }
                    placeholder="v1.0.0"
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
              </div>
              {adminMe.role === 'super_admin' && (
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600/15 border border-teal-500/40 text-teal-700 dark:text-teal-300 text-xs font-semibold cursor-pointer hover:bg-teal-600/25">
                    <span>Upload .apk File to Server</span>
                    <input
                      type="file"
                      accept=".apk,application/vnd.android.package-archive"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        e.target.value = '';
                        if (!file) return;
                        setBusy(true);
                        try {
                          const res = await adminApi.uploadApk(
                            file,
                            configDraft.androidApkVersion || 'v1.0.0',
                          );
                          setConfigDraft({
                            ...configDraft,
                            androidApkUrl: res.androidApkUrl || '/download/keepup.apk',
                            androidApkVersion: res.androidApkVersion || 'v1.0.0',
                          });
                          showToast('ok', `Uploaded ${file.name} — now live on Landing Page!`);
                        } catch (err) {
                          showToast('err', err instanceof Error ? err.message : 'APK upload failed');
                        } finally {
                          setBusy(false);
                        }
                      }}
                    />
                  </label>
                  <span className="text-[11px] text-slate-500">
                    Tip: Paste a permanent Expo / GitHub Release .apk URL above for zero-downtime persistence across server restarts.
                  </span>
                </div>
              )}
            </div>

            <div className="glass-card rounded-2xl p-5 space-y-4">
              <div>
                <h3 className="font-display text-sm font-bold">
                  Free Tier Limits &amp; Conversion Controls
                </h3>
                <p className="text-xs text-slate-500">
                  Control exactly what Free users can access so they upgrade to your 7-Day Pro Trial or Paid plans.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                <label className="block">
                  <span className="text-slate-500">Max Free Contacts</span>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={configDraft.freeLimits?.maxContacts ?? 5}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        freeLimits: {
                          maxContacts: Number(e.target.value),
                          maxAiCallsPerDay: configDraft.freeLimits?.maxAiCallsPerDay ?? 3,
                          maxTemplates: configDraft.freeLimits?.maxTemplates ?? 12,
                          allowWhatsAppHandoff: configDraft.freeLimits?.allowWhatsAppHandoff ?? false,
                          allowCsvExport: configDraft.freeLimits?.allowCsvExport ?? false,
                          allowAutoTriggers: configDraft.freeLimits?.allowAutoTriggers ?? false,
                          allowVoiceBriefing: configDraft.freeLimits?.allowVoiceBriefing ?? false,
                          allowCameraScan: configDraft.freeLimits?.allowCameraScan ?? false,
                        },
                      })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-500">Free AI Calls / Day</span>
                  <input
                    type="number"
                    min={0}
                    max={500}
                    value={configDraft.freeLimits?.maxAiCallsPerDay ?? 3}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        freeLimits: {
                          maxContacts: configDraft.freeLimits?.maxContacts ?? 5,
                          maxAiCallsPerDay: Number(e.target.value),
                          maxTemplates: configDraft.freeLimits?.maxTemplates ?? 12,
                          allowWhatsAppHandoff: configDraft.freeLimits?.allowWhatsAppHandoff ?? false,
                          allowCsvExport: configDraft.freeLimits?.allowCsvExport ?? false,
                          allowAutoTriggers: configDraft.freeLimits?.allowAutoTriggers ?? false,
                          allowVoiceBriefing: configDraft.freeLimits?.allowVoiceBriefing ?? false,
                          allowCameraScan: configDraft.freeLimits?.allowCameraScan ?? false,
                        },
                      })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
                <label className="block">
                  <span className="text-slate-500">Free Templates (of 120)</span>
                  <input
                    type="number"
                    min={1}
                    max={120}
                    value={configDraft.freeLimits?.maxTemplates ?? 12}
                    onChange={(e) =>
                      setConfigDraft({
                        ...configDraft,
                        freeLimits: {
                          maxContacts: configDraft.freeLimits?.maxContacts ?? 5,
                          maxAiCallsPerDay: configDraft.freeLimits?.maxAiCallsPerDay ?? 3,
                          maxTemplates: Number(e.target.value),
                          allowWhatsAppHandoff: configDraft.freeLimits?.allowWhatsAppHandoff ?? false,
                          allowCsvExport: configDraft.freeLimits?.allowCsvExport ?? false,
                          allowAutoTriggers: configDraft.freeLimits?.allowAutoTriggers ?? false,
                          allowVoiceBriefing: configDraft.freeLimits?.allowVoiceBriefing ?? false,
                          allowCameraScan: configDraft.freeLimits?.allowCameraScan ?? false,
                        },
                      })
                    }
                    className="mt-1 w-full px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs pt-2">
                {(
                  [
                    ['allowWhatsAppHandoff', 'WhatsApp / SMS Handoff'],
                    ['allowCsvExport', 'CSV / .vcf Export'],
                    ['allowAutoTriggers', 'Auto-Triggers'],
                    ['allowVoiceBriefing', 'Voice Briefings'],
                    ['allowCameraScan', 'AI Camera Scan'],
                  ] as const
                ).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2 p-2.5 rounded-xl bg-slate-100/70 dark:bg-white/5 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={Boolean(configDraft.freeLimits?.[key])}
                      onChange={(e) =>
                        setConfigDraft({
                          ...configDraft,
                          freeLimits: {
                            maxContacts: configDraft.freeLimits?.maxContacts ?? 5,
                            maxAiCallsPerDay: configDraft.freeLimits?.maxAiCallsPerDay ?? 3,
                            maxTemplates: configDraft.freeLimits?.maxTemplates ?? 12,
                            allowWhatsAppHandoff: configDraft.freeLimits?.allowWhatsAppHandoff ?? false,
                            allowCsvExport: configDraft.freeLimits?.allowCsvExport ?? false,
                            allowAutoTriggers: configDraft.freeLimits?.allowAutoTriggers ?? false,
                            allowVoiceBriefing: configDraft.freeLimits?.allowVoiceBriefing ?? false,
                            allowCameraScan: configDraft.freeLimits?.allowCameraScan ?? false,
                            [key]: e.target.checked,
                          },
                        })
                      }
                      className="accent-teal-600"
                    />
                    <span>{label}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between">
              <p className="text-xs text-slate-500">
                Last updated {fmtDate(config?.updatedAtIso)} by {config?.updatedBy || 'system'}
              </p>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>Save &amp; Publish Live Config</span>
              </button>
            </div>
          </form>

          <div className="glass-card rounded-2xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-bold">Referral &amp; Gift Promo Codes</h2>
                <p className="text-xs text-slate-500">
                  Users redeem these codes in Settings → Subscription to add bonus days.
                </p>
              </div>
            </div>

            {adminMe.role === 'super_admin' && (
              <form onSubmit={handleCreatePromo} className="grid grid-cols-1 sm:grid-cols-4 gap-2 text-xs">
                <input
                  type="text"
                  required
                  value={newPromoForm.code}
                  onChange={(e) =>
                    setNewPromoForm({ ...newPromoForm, code: e.target.value.toUpperCase() })
                  }
                  placeholder="CODE (e.g. LAUNCH14)"
                  className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 font-mono uppercase"
                />
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={newPromoForm.bonusDays}
                  onChange={(e) =>
                    setNewPromoForm({ ...newPromoForm, bonusDays: Number(e.target.value) })
                  }
                  placeholder="Bonus days"
                  className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                />
                <input
                  type="number"
                  min={1}
                  max={100000}
                  value={newPromoForm.maxUses}
                  onChange={(e) =>
                    setNewPromoForm({ ...newPromoForm, maxUses: Number(e.target.value) })
                  }
                  placeholder="Max uses"
                  className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Promo</span>
                </button>
              </form>
            )}

            <div className="space-y-2 text-xs">
              {promos.map((p) => (
                <div
                  key={p.code}
                  className="p-3 rounded-xl bg-slate-100/70 dark:bg-white/5 flex items-center justify-between gap-2"
                >
                  <div>
                    <span className="font-mono font-bold text-teal-600 dark:text-teal-400">
                      {p.code}
                    </span>{' '}
                    · +{p.bonusDays} days ·{' '}
                    <span className="text-slate-500 tabular-nums">
                      {p.usesCount} / {p.maxUses} used
                    </span>
                  </div>
                  {adminMe.role === 'super_admin' && (
                    <button
                      type="button"
                      onClick={() => void handleDeletePromo(p.code)}
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
              {promos.length === 0 && (
                <p className="text-slate-500">No promo codes created yet.</p>
              )}
            </div>
          </div>
          </>
        )}

        {/* TAB 5: ADMINS & AUDIT */}
        {activeTab === 'admins' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="glass-card rounded-2xl p-5 space-y-4">
              <h2 className="font-display text-sm font-bold">Administrators</h2>
              {adminMe.role === 'super_admin' && (
                <form onSubmit={handleAddAdmin} className="flex flex-wrap gap-2">
                  <input
                    type="email"
                    required
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="colleague@gmail.com"
                    className="flex-1 min-w-[180px] px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 text-xs"
                  />
                  <select
                    value={newAdminRole}
                    onChange={(e) => setNewAdminRole(e.target.value as AdminRole)}
                    className="px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-white/10 text-xs"
                  >
                    <option value="admin">Admin</option>
                    <option value="support">Support</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add</span>
                  </button>
                </form>
              )}

              <div className="space-y-2">
                {admins.map((a) => (
                  <div
                    key={a.email}
                    className="p-3 rounded-xl bg-slate-100/70 dark:bg-white/5 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-semibold">{a.email}</p>
                      <p className="text-[11px] text-slate-500">
                        {a.role} · {a.source}
                      </p>
                    </div>
                    {adminMe.role === 'super_admin' && a.source === 'firestore' && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveAdmin(a.email)}
                        className="p-1.5 rounded-lg text-red-500 hover:bg-red-500/10 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="glass-card rounded-2xl p-5 space-y-4">
              <h2 className="font-display text-sm font-bold">Security Audit Trail</h2>
              <div className="space-y-2 max-h-[460px] overflow-y-auto text-xs">
                {auditLogs.map((l) => (
                  <div
                    key={String(l.id)}
                    className="p-3 rounded-xl bg-slate-100/70 dark:bg-white/5 space-y-0.5"
                  >
                    <div className="flex justify-between gap-2">
                      <span className="font-semibold">{String(l.action)}</span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        {fmtDate(String(l.createdAtIso || ''))}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500">
                      {String(l.actorEmail)} → {String(l.target || 'system')}
                    </p>
                    {l.detail ? <p className="text-[11px]">{String(l.detail)}</p> : null}
                  </div>
                ))}
                {auditLogs.length === 0 && (
                  <p className="text-slate-500">No audit entries logged yet.</p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 6: VISITORS & WAITLIST */}
        {activeTab === 'visitors' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 glass-card rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold">Recent Site Visits</h2>
                <span className="text-[11px] text-slate-500">{visitors.length} loaded</span>
              </div>
              <div className="overflow-x-auto max-h-[520px]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100/80 dark:bg-white/5 text-[11px] uppercase text-slate-500">
                    <tr>
                      <th className="px-4 py-2.5">Path</th>
                      <th className="px-4 py-2.5">Device / Browser</th>
                      <th className="px-4 py-2.5">Country</th>
                      <th className="px-4 py-2.5">User / Session</th>
                      <th className="px-4 py-2.5">Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-white/10">
                    {visitors.map((v) => (
                      <tr key={String(v.id)}>
                        <td className="px-4 py-2.5 font-mono text-[11px]">{String(v.path)}</td>
                        <td className="px-4 py-2.5 capitalize">
                          {String(v.deviceType)} · {String(v.browser)}
                        </td>
                        <td className="px-4 py-2.5">{String(v.country || '—')}</td>
                        <td className="px-4 py-2.5 font-mono text-[11px] truncate max-w-[140px]">
                          {String(v.uid || v.sessionId || '—')}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500 tabular-nums">
                          {fmtDate(String(v.createdAtIso || ''))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="glass-card rounded-2xl overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold">Android Waitlist ({waitlist.length})</h2>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      'keepup-android-waitlist.csv',
                      ['Email', 'Platform', 'Created'],
                      waitlist.map((w) => [
                        String(w.email ?? ''),
                        String(w.platform ?? 'android'),
                        String(w.createdAtIso ?? ''),
                      ]),
                    )
                  }
                  className="p-1.5 rounded-lg bg-teal-600/15 text-teal-600 dark:text-teal-300 cursor-pointer"
                  title="Export Waitlist CSV"
                >
                  <Download className="w-4 h-4" />
                </button>
              </div>
              <div className="p-4 space-y-2 max-h-[520px] overflow-y-auto text-xs">
                {waitlist.map((w) => (
                  <div
                    key={String(w.id)}
                    className="p-2.5 rounded-xl bg-slate-100/70 dark:bg-white/5 flex justify-between gap-2"
                  >
                    <span className="font-medium truncate">{String(w.email)}</span>
                    <span className="text-[11px] text-slate-500 shrink-0">
                      {fmtDate(String(w.createdAtIso || ''))}
                    </span>
                  </div>
                ))}
                {waitlist.length === 0 && <p className="text-slate-500">No waitlist signups yet.</p>}
              </div>
            </div>
          </div>
        )}
        {/* TAB 7: SUPPORT */}
        {activeTab === 'support' && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-slate-900/60 p-5">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="font-display text-sm font-bold">User Support Tickets ({supportTickets.length})</h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Replies are saved to Firestore, emailed via Resend, and shown immediately in the user&apos;s Notification Bell.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadTabData('support')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border border-slate-200 dark:border-white/10 hover:border-teal-500/40 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Refresh
                </button>
              </div>

              <div className="space-y-3">
                {supportTickets.map((t) => {
                  const draft = replyDrafts[t.id] ?? t.adminReply ?? '';
                  return (
                    <div
                      key={t.id}
                      className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/5 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-900 dark:text-white">{t.subject}</p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {t.displayName || 'User'} · {t.email} · {fmtDate(t.createdAtIso)}
                          </p>
                        </div>
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase ${
                            t.status === 'replied'
                              ? 'bg-teal-500/15 text-teal-600 dark:text-teal-300'
                              : 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>

                      <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap bg-white dark:bg-slate-950/60 rounded-lg p-3 border border-slate-200/60 dark:border-white/10">
                        {t.message}
                      </p>

                      {t.adminReply && (
                        <div className="rounded-lg bg-teal-500/10 border border-teal-500/25 p-3 text-xs space-y-1">
                          <p className="font-semibold text-teal-700 dark:text-teal-300">
                            Previous Reply ({t.repliedBy || 'Admin'} · {fmtDate(t.repliedAtIso)})
                          </p>
                          <p className="text-slate-800 dark:text-slate-100 whitespace-pre-wrap">{t.adminReply}</p>
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-2">
                        <textarea
                          rows={2}
                          value={draft}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({ ...prev, [t.id]: e.target.value }))
                          }
                          placeholder="Write your reply to the user..."
                          className="flex-1 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-950 px-3 py-2 text-xs focus:outline-none focus:border-teal-500"
                        />
                        <button
                          type="button"
                          disabled={replySendingId === t.id || !draft.trim()}
                          onClick={async () => {
                            setReplySendingId(t.id);
                            try {
                              await adminApi.replySupportTicket(t.id, draft.trim());
                              showToast('ok', `Reply sent to ${t.email}`);
                              await loadTabData('support');
                            } catch (err) {
                              showToast('err', err instanceof Error ? err.message : 'Failed to send reply');
                            } finally {
                              setReplySendingId(null);
                            }
                          }}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {replySendingId === t.id ? 'Sending...' : 'Send Reply'}
                        </button>
                      </div>
                    </div>
                  );
                })}
                {supportTickets.length === 0 && (
                  <p className="text-xs text-slate-500">No support tickets yet.</p>
                )}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200/70 dark:border-white/10 bg-white/95 dark:bg-slate-950/95 backdrop-blur-xl px-2 pt-2.5 pb-[max(0.9rem,env(safe-area-inset-bottom))] flex items-center justify-around">
        {navItems.slice(0, 5).map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center gap-0.5 px-2.5 py-1 rounded-xl text-[10px] font-semibold cursor-pointer ${
                active ? 'text-teal-600 dark:text-teal-400' : 'text-slate-500'
              }`}
            >
              {item.icon}
              <span className="truncate max-w-[56px]">{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      {/* User Inspector Modal */}
      {(inspectedUser || inspectLoading) && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="glass-card rounded-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden bg-white dark:bg-slate-950">
            <div className="px-5 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                User Inspector {inspectedUser ? `· ${inspectedUser.auth?.email || inspectedUser.uid}` : ''}
              </h3>
              <button
                type="button"
                onClick={() => setInspectedUser(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              {inspectLoading || !inspectedUser ? (
                <p className="text-slate-500">Loading user telemetry...</p>
              ) : (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="p-3 rounded-xl bg-slate-100 dark:bg-white/5">
                      <p className="text-slate-500">Personal</p>
                      <p className="text-lg font-bold">{inspectedUser.counts.personalContacts}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-100 dark:bg-white/5">
                      <p className="text-slate-500">Business</p>
                      <p className="text-lg font-bold">{inspectedUser.counts.businessContacts}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-100 dark:bg-white/5">
                      <p className="text-slate-500">Occasions</p>
                      <p className="text-lg font-bold">{inspectedUser.counts.occasions}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-slate-100 dark:bg-white/5">
                      <p className="text-slate-500">Triggers</p>
                      <p className="text-lg font-bold">{inspectedUser.counts.triggers}</p>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="font-semibold">Recent Activity Logs ({inspectedUser.activities.length})</p>
                    <div className="max-h-40 overflow-y-auto space-y-1.5">
                      {inspectedUser.activities.map((a) => (
                        <div key={a.id} className="p-2 rounded-lg bg-slate-100 dark:bg-white/5 flex justify-between gap-2">
                          <span>
                            <strong>{a.action}</strong> · {a.detail}
                          </span>
                          <span className="text-slate-500 shrink-0">{fmtDate(a.createdAtIso)}</span>
                        </div>
                      ))}
                      {inspectedUser.activities.length === 0 && (
                        <p className="text-slate-500">No activity logs.</p>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <p className="font-semibold">Visit History ({inspectedUser.visits.length})</p>
                    <div className="max-h-36 overflow-y-auto space-y-1">
                      {inspectedUser.visits.map((v) => (
                        <div key={v.id} className="p-2 rounded-lg bg-slate-100 dark:bg-white/5 flex justify-between gap-2">
                          <span className="font-mono">{v.path}</span>
                          <span>
                            {v.deviceType} · {v.browser} · {fmtDate(v.createdAtIso)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {createUserOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateUser}
            className="glass-card rounded-2xl w-full max-w-md p-6 bg-white dark:bg-slate-950 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">Create User Account</h3>
              <button
                type="button"
                onClick={() => setCreateUserOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block">
              <span className="text-slate-500">Email</span>
              <input
                type="email"
                required
                value={newUserForm.email}
                onChange={(e) => setNewUserForm({ ...newUserForm, email: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-transparent"
              />
            </label>
            <label className="block">
              <span className="text-slate-500">Temporary Password (min 6 chars)</span>
              <input
                type="password"
                required
                minLength={6}
                value={newUserForm.password}
                onChange={(e) => setNewUserForm({ ...newUserForm, password: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-transparent"
              />
            </label>
            <label className="block">
              <span className="text-slate-500">Display Name</span>
              <input
                type="text"
                value={newUserForm.displayName}
                onChange={(e) => setNewUserForm({ ...newUserForm, displayName: e.target.value })}
                className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-transparent"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-slate-500">Mode</span>
                <select
                  value={newUserForm.categoryMode}
                  onChange={(e) =>
                    setNewUserForm({
                      ...newUserForm,
                      categoryMode: e.target.value as 'personal' | 'business' | 'both',
                    })
                  }
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900"
                >
                  <option value="personal">Personal</option>
                  <option value="business">Business</option>
                  <option value="both">Both</option>
                </select>
              </label>
              <label className="block">
                <span className="text-slate-500">Starting Plan</span>
                <select
                  value={newUserForm.plan}
                  onChange={(e) =>
                    setNewUserForm({
                      ...newUserForm,
                      plan: e.target.value as 'free_trial' | 'monthly' | 'annual',
                    })
                  }
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900"
                >
                  <option value="free_trial">Free Trial</option>
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                </select>
              </label>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer"
            >
              Create Account
            </button>
          </form>
        </div>
      )}

      {/* Promote / Edit Plan Modal */}
      {planModalUser && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleUpdateSubscription}
            className="glass-card rounded-2xl w-full max-w-md p-6 bg-white dark:bg-slate-950 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-teal-500" />
                <span>Manage Plan · {planModalUser.email}</span>
              </h3>
              <button
                type="button"
                onClick={() => setPlanModalUser(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-slate-500">Plan</span>
                <select
                  value={planForm.plan}
                  onChange={(e) => {
                    const p = e.target.value as 'free_trial' | 'monthly' | 'annual';
                    setPlanForm({
                      ...planForm,
                      plan: p,
                      status: p === 'free_trial' ? 'trialing' : 'active',
                      durationDays: p === 'annual' ? 365 : 30,
                    });
                  }}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900"
                >
                  <option value="free_trial">Free Trial</option>
                  <option value="monthly">Monthly</option>
                  <option value="annual">Annual</option>
                </select>
              </label>
              <label className="block">
                <span className="text-slate-500">Status</span>
                <select
                  value={planForm.status}
                  onChange={(e) =>
                    setPlanForm({
                      ...planForm,
                      status: e.target.value as 'trialing' | 'active' | 'cancelled' | 'expired',
                    })
                  }
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-slate-900"
                >
                  <option value="active">Active</option>
                  <option value="trialing">Trialing</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="expired">Expired</option>
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-slate-500">Duration (days)</span>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={planForm.durationDays}
                  onChange={(e) => setPlanForm({ ...planForm, durationDays: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-transparent"
                />
              </label>
              <label className="block">
                <span className="text-slate-500">Custom Price USD (optional)</span>
                <input
                  type="number"
                  step="0.01"
                  value={planForm.customPriceUsd}
                  onChange={(e) => setPlanForm({ ...planForm, customPriceUsd: e.target.value })}
                  placeholder="Default"
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-transparent"
                />
              </label>
            </div>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={planForm.recordRevenue}
                onChange={(e) => setPlanForm({ ...planForm, recordRevenue: e.target.checked })}
                className="accent-teal-600"
              />
              <span>Record a payment transaction in Finance ledger (off-platform / manual payment)</span>
            </label>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold cursor-pointer"
            >
              Apply Plan Update
            </button>
          </form>
        </div>
      )}
    </div>
  );
};

export default AdminPage;
