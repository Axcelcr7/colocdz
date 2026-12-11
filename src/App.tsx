import {
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  ExternalLink,
  FolderPlus,
  Layers,
  LogOut,
  Menu,
  Moon,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Sun,
  Trash2,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from 'react';
import { AuthScreen } from './components/AuthScreen.tsx';
import { CategoryBreakdown } from './components/CategoryBreakdown.tsx';
import { DebtGraphView } from './components/DebtGraphView.tsx';
import { ExpenseModal } from './components/ExpenseModal.tsx';
import { GroupModal } from './components/GroupModal.tsx';
import {
  AnimatedCounter,
  LuminousButton,
  ScrollReveal,
  TiltSpotlightCard,
  WorkspaceSkeleton,
} from './components/MotionPrimitives.tsx';
import { SettlementModal } from './components/SettlementModal.tsx';
import { ToastStack, type ToastItem } from './components/ToastStack.tsx';
import { ApiError, apiClient } from './services/apiClient.ts';
import type {
  DebtTransfer,
  ExpenseCategory,
  GroupDetailResponse,
  GroupSummary,
  PublicUser,
} from './types/coloc.ts';
import {
  EXPENSE_CATEGORY_LABELS,
  GROUP_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  UI_TEXT,
  formatCentimesPlain,
  formatMoney,
  type Locale,
} from './utils/format.ts';
import { useTheme } from './utils/theme.ts';

type WorkspaceTab = 'overview' | 'expenses' | 'settlements' | 'members';

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const prefersReducedMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const workspaceAmbientY = useTransform(scrollY, [0, 500], [0, 44]);

  const [user, setUser] = useState<PublicUser | null>(null);
  const [locale, setLocale] = useState<Locale>('fr');
  const [isServerWaking, setIsServerWaking] = useState(false);

  const [groups, setGroups] = useState<GroupSummary[]>([]);
  const [activeGroupId, setActiveGroupId] = useState<number | null>(null);
  const [groupDetail, setGroupDetail] = useState<GroupDetailResponse | null>(
    null
  );
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [loadingGroups, setLoadingGroups] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  // Filters for expenses ledger
  const [expenseSearch, setExpenseSearch] = useState('');
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<
    'ALL' | ExpenseCategory
  >('ALL');
  const [expandedExpenseId, setExpandedExpenseId] = useState<number | null>(
    null
  );

  // Modals
  const [showGroupModal, setShowGroupModal] = useState(false);
  const [showExpenseModal, setShowExpenseModal] = useState(false);
  const [settlementDraft, setSettlementDraft] = useState<{
    open: boolean;
    transfer: DebtTransfer | null;
  }>({ open: false, transfer: null });

  // Add member state
  const [memberEmailInput, setMemberEmailInput] = useState('');
  const [memberSuggestions, setMemberSuggestions] = useState<PublicUser[]>([]);
  const [addingMember, setAddingMember] = useState(false);

  const t = UI_TEXT[locale];

  const pushToast = useCallback(
    (tone: ToastItem['tone'], message: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, tone, message }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, 4200);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  // Cold start /health monitor
  useEffect(() => {
    let settled = false;
    const slowTimer = setTimeout(() => {
      if (!settled) setIsServerWaking(true);
    }, 1200);

    apiClient
      .checkHealth()
      .catch(() => {
        // Ignore transient startup error; UI stays interactive
      })
      .finally(() => {
        settled = true;
        clearTimeout(slowTimer);
        setIsServerWaking(false);
      });

    return () => clearTimeout(slowTimer);
  }, []);

  const loadGroups = useCallback(async (preferredGroupId?: number) => {
    setLoadingGroups(true);
    setBannerError(null);
    try {
      const res = await apiClient.listGroups();
      setGroups(res.groups);
      if (res.groups.length > 0) {
        setActiveGroupId((prev) => {
          if (
            preferredGroupId &&
            res.groups.some((g) => g.id === preferredGroupId)
          ) {
            return preferredGroupId;
          }
          if (prev && res.groups.some((g) => g.id === prev)) {
            return prev;
          }
          return res.groups[0].id;
        });
      } else {
        setActiveGroupId(null);
        setGroupDetail(null);
      }
    } catch (err) {
      setBannerError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger vos groupes.'
      );
    } finally {
      setLoadingGroups(false);
    }
  }, []);

  const loadGroupDetail = useCallback(async (groupId: number) => {
    setLoadingDetail(true);
    setBannerError(null);
    try {
      const detail = await apiClient.getGroupDetail(groupId);
      setGroupDetail(detail);
    } catch (err) {
      setBannerError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de charger les détails du groupe.'
      );
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void loadGroups();
    }
  }, [user, loadGroups]);

  useEffect(() => {
    if (user && activeGroupId) {
      void loadGroupDetail(activeGroupId);
    }
  }, [user, activeGroupId, loadGroupDetail]);

  // Member search autocomplete
  useEffect(() => {
    if (!user || memberEmailInput.trim().length < 2) {
      setMemberSuggestions([]);
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const res = await apiClient.searchUsers(memberEmailInput);
        if (active) setMemberSuggestions(res.users);
      } catch {
        if (active) setMemberSuggestions([]);
      }
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [user, memberEmailInput]);

  function handleLogout() {
    apiClient.setToken(null);
    setUser(null);
    setGroups([]);
    setActiveGroupId(null);
    setGroupDetail(null);
    setBannerError(null);
  }

  async function refreshCurrentGroup() {
    if (!activeGroupId) return;
    await Promise.all([
      loadGroups(activeGroupId),
      loadGroupDetail(activeGroupId),
    ]);
  }

  async function handleDeleteExpense(expenseId: number) {
    if (!activeGroupId) return;
    setBannerError(null);
    try {
      await apiClient.deleteExpense(activeGroupId, expenseId);
      await refreshCurrentGroup();
      pushToast('info', 'Dépense supprimée et soldes mis à jour.');
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Suppression de la dépense impossible.';
      setBannerError(msg);
      pushToast('error', msg);
    }
  }

  async function handleTransitionSettlement(
    settlementId: number,
    status: 'CONFIRME' | 'ANNULE'
  ) {
    if (!activeGroupId) return;
    setBannerError(null);
    try {
      await apiClient.transitionSettlement(activeGroupId, settlementId, status);
      await refreshCurrentGroup();
      pushToast(
        status === 'CONFIRME' ? 'success' : 'info',
        status === 'CONFIRME'
          ? 'Règlement confirmé. Les dettes ont été recalculées.'
          : 'Règlement annulé.'
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Impossible de mettre à jour le statut du règlement.';
      setBannerError(msg);
      pushToast('error', msg);
    }
  }

  async function handleAddMember(e: FormEvent) {
    e.preventDefault();
    if (!activeGroupId || !memberEmailInput.trim()) return;
    setAddingMember(true);
    setBannerError(null);
    try {
      await apiClient.addMember(activeGroupId, memberEmailInput.trim());
      setMemberEmailInput('');
      setMemberSuggestions([]);
      await refreshCurrentGroup();
      pushToast('success', 'Nouveau membre ajouté au groupe.');
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Impossible d’ajouter ce membre.';
      setBannerError(msg);
      pushToast('error', msg);
    } finally {
      setAddingMember(false);
    }
  }

  async function handleRemoveMember(targetUserId: number) {
    if (!activeGroupId) return;
    setBannerError(null);
    try {
      await apiClient.removeMember(activeGroupId, targetUserId);
      await refreshCurrentGroup();
      pushToast('info', 'Membre retiré du groupe.');
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Impossible de retirer ce membre.';
      setBannerError(msg);
      pushToast('error', msg);
    }
  }

  function handleExportCsv() {
    if (!groupDetail) return;
    const header = [
      'Date',
      'Description',
      'Categorie',
      'Payeur',
      'Devise_Origine',
      'Montant_Origine',
      'Montant_DZD',
      'Mode_Repartition',
    ];
    const rows = groupDetail.expenses.map((exp) => [
      exp.expenseDate,
      `"${exp.description.replace(/"/g, '""')}"`,
      exp.category,
      `"${exp.paidByFullName.replace(/"/g, '""')}"`,
      exp.originalCurrency,
      formatCentimesPlain(exp.originalAmountCentimes),
      formatCentimesPlain(exp.amountDzdCentimes),
      exp.splitMode,
    ]);
    const csvContent = [header.join(','), ...rows.map((r) => r.join(','))].join(
      '\n'
    );
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `colocdz-${groupDetail.group.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    pushToast('success', 'Export CSV téléchargé.');
  }

  const filteredExpenses = useMemo(() => {
    if (!groupDetail) return [];
    const q = expenseSearch.trim().toLowerCase();
    return groupDetail.expenses.filter((exp) => {
      if (
        expenseCategoryFilter !== 'ALL' &&
        exp.category !== expenseCategoryFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        exp.description.toLowerCase().includes(q) ||
        exp.paidByFullName.toLowerCase().includes(q)
      );
    });
  }, [groupDetail, expenseSearch, expenseCategoryFilter]);

  const maxAbsBalance = useMemo(() => {
    if (!groupDetail) return 1;
    return Math.max(
      1,
      ...groupDetail.debtSummary.balances.map((b) =>
        Math.abs(b.netBalanceCentimes)
      )
    );
  }, [groupDetail]);

  if (!user) {
    return (
      <>
        <AuthScreen
          isServerWaking={isServerWaking}
          isDark={isDark}
          onToggleTheme={toggleTheme}
          onAuthenticated={(loggedUser, token) => {
            apiClient.setToken(token);
            setUser(loggedUser);
            pushToast('success', `Bienvenue, ${loggedUser.fullName}.`);
          }}
        />
        <ToastStack toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  const activeGroup = groups.find((g) => g.id === activeGroupId) ?? null;
  const myBalance =
    groupDetail?.debtSummary.balances.find((b) => b.userId === user.id)
      ?.netBalanceCentimes ?? 0;
  const totalGroupSpent =
    groupDetail?.expenses.reduce((sum, e) => sum + e.amountDzdCentimes, 0) ?? 0;
  const currentUserMemberRole =
    groupDetail?.members.find((m) => m.userId === user.id)?.role ?? 'MEMBER';

  const beforeCount = groupDetail?.debtSummary.transactionsBeforeCount ?? 0;
  const savedCount = groupDetail?.debtSummary.transactionsSaved ?? 0;
  const reductionPct =
    beforeCount > 0 ? Math.round((savedCount / beforeCount) * 100) : 0;

  const navItems = [
    ['overview', t.overview, Layers],
    ['expenses', t.expenses, Receipt],
    ['settlements', t.settlements, ArrowLeftRight],
    ['members', t.members, Users],
  ] as const;

  return (
    <div
      dir={locale === 'ar' ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#f6f7f5] dark:bg-[#060b0a] text-slate-900 dark:text-slate-100 flex relative"
    >
      {/* Subtle scroll-parallax radial ambient background */}
      <motion.div
        aria-hidden="true"
        style={prefersReducedMotion ? undefined : { y: workspaceAmbientY }}
        className="pointer-events-none fixed inset-x-0 top-0 h-80 opacity-45 dark:opacity-30 z-0"
      >
        <div
          className="w-full h-full"
          style={{
            background:
              'radial-gradient(ellipse 65% 55% at 60% -15%, rgba(16, 185, 129, 0.14), transparent)',
          }}
        />
      </motion.div>

      {/* Mobile Sidebar Backdrop with AnimatePresence */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Sidebar — Deep Obsidian-Emerald Anchor */}
      <aside
        className={`fixed inset-y-0 z-50 w-72 bg-[#071512] dark:bg-[#050a09] text-slate-200 border-e border-white/10 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen
            ? 'translate-x-0'
            : locale === 'ar'
              ? 'translate-x-full lg:translate-x-0'
              : '-translate-x-full lg:translate-x-0'
        }`}
        style={{
          backgroundImage:
            'radial-gradient(circle at 20% 0%, rgba(16, 185, 129, 0.14), transparent 42%)',
        }}
      >
        <div className="px-5 py-4 border-b border-white/10 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <motion.span
              whileHover={prefersReducedMotion ? undefined : { rotate: -4, scale: 1.05 }}
              transition={{ duration: 0.16 }}
              className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/35 text-emerald-300 font-display text-sm font-extrabold flex items-center justify-center shrink-0"
            >
              DZ
            </motion.span>
            <span className="font-display text-lg font-extrabold tracking-tight text-white">
              ColocDZ
            </span>
          </div>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-lg"
            aria-label="Fermer le menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 flex-1 overflow-y-auto space-y-6">
          {/* Group Navigation */}
          <div className="space-y-2.5">
            <div className="px-2 flex items-center justify-between">
              <span className="text-[11px] font-semibold tracking-wider text-slate-400">
                {t.myGroups}
              </span>
              <motion.button
                type="button"
                whileHover={prefersReducedMotion ? undefined : { scale: 1.04 }}
                whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                onClick={() => setShowGroupModal(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300 hover:text-emerald-200 transition-colors"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>{locale === 'fr' ? 'Créer' : 'إنشاء'}</span>
              </motion.button>
            </div>

            {loadingGroups && groups.length === 0 ? (
              <div className="space-y-2 px-2">
                <div className="h-12 bg-white/10 rounded-xl animate-pulse" />
                <div className="h-12 bg-white/10 rounded-xl animate-pulse" />
              </div>
            ) : groups.length === 0 ? (
              <p className="px-2 text-xs text-slate-400">
                Aucun groupe pour le moment.
              </p>
            ) : (
              <div className="space-y-1.5">
                {groups.map((grp) => {
                  const selected = grp.id === activeGroupId;
                  return (
                    <motion.button
                      key={grp.id}
                      type="button"
                      whileHover={prefersReducedMotion ? undefined : { x: 2 }}
                      whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                      onClick={() => {
                        setActiveGroupId(grp.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`relative w-full text-start px-3.5 py-2.5 rounded-xl text-sm transition-colors ${
                        selected
                          ? 'text-white font-semibold'
                          : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                      }`}
                    >
                      {selected && (
                        <motion.span
                          layoutId="sidebar-active-group"
                          transition={{
                            type: 'spring',
                            stiffness: 380,
                            damping: 32,
                          }}
                          className="absolute inset-0 bg-emerald-500/15 border border-emerald-400/35 rounded-xl shadow-xs"
                        />
                      )}
                      <div className="relative z-10 truncate">{grp.name}</div>
                      <div
                        className={`relative z-10 text-[11px] font-normal truncate mt-0.5 ${
                          selected ? 'text-emerald-200/80' : 'text-slate-400'
                        }`}
                      >
                        {GROUP_CATEGORY_LABELS[grp.category][locale]} ·{' '}
                        {grp.memberCount}{' '}
                        {locale === 'fr' ? 'membres' : 'أعضاء'}
                      </div>
                    </motion.button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Workspace Sections */}
          {activeGroup && (
            <div className="space-y-1 border-t border-white/10 pt-5">
              <div className="px-2 pb-1.5 text-[11px] font-semibold tracking-wider text-slate-400">
                {locale === 'fr' ? 'Navigation' : 'القائمة'}
              </div>
              {navItems.map(([tabKey, label, Icon]) => {
                const isActive = activeTab === tabKey;
                return (
                  <motion.button
                    key={tabKey}
                    type="button"
                    whileHover={prefersReducedMotion ? undefined : { x: 2 }}
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.985 }}
                    onClick={() => {
                      setActiveTab(tabKey);
                      setMobileMenuOpen(false);
                    }}
                    className={`relative w-full flex items-center justify-between gap-2.5 px-3.5 py-2.5 rounded-xl text-sm transition-colors ${
                      isActive
                        ? 'text-white font-medium'
                        : 'text-slate-300 hover:bg-white/[0.06] hover:text-white'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="sidebar-active-tab"
                        transition={{
                          type: 'spring',
                          stiffness: 400,
                          damping: 32,
                        }}
                        className="absolute inset-0 bg-gradient-to-r from-emerald-600 to-teal-700 rounded-xl shadow-sm"
                      />
                    )}
                    <span className="relative z-10 flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{label}</span>
                    </span>
                    {tabKey === 'expenses' && groupDetail && (
                      <span className="relative z-10 font-mono-num text-[11px] opacity-85">
                        {groupDetail.expenses.length}
                      </span>
                    )}
                    {tabKey === 'settlements' && groupDetail && (
                      <span className="relative z-10 font-mono-num text-[11px] opacity-85">
                        {groupDetail.settlements.length}
                      </span>
                    )}
                  </motion.button>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-white/10 space-y-2.5">
          <div className="px-3 py-2.5 flex items-center gap-2.5 rounded-xl bg-white/[0.04] border border-white/10">
            <span className="w-8 h-8 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-200 font-display text-xs font-bold flex items-center justify-center shrink-0">
              {getInitials(user.fullName)}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-white truncate">
                {user.fullName}
              </div>
              <div className="text-[11px] text-slate-400 truncate">
                {user.email}
              </div>
            </div>
          </div>

          <a
            href="/docs"
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-300 hover:text-white hover:bg-white/[0.08] rounded-xl transition-colors"
          >
            <span className="flex items-center gap-2">
              <BookOpen className="w-4 h-4" />
              <span>{t.apiDocs}</span>
            </span>
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
        <header className="sticky top-0 z-30 bg-white/85 dark:bg-[#08100e]/85 backdrop-blur-md border-b border-slate-200/80 dark:border-white/10 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
          {/* Zone 1: Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
              aria-label="Ouvrir le menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 dark:text-slate-500 hidden sm:inline whitespace-nowrap">
                ColocDZ
              </span>
              <span className="text-slate-300 dark:text-slate-600 hidden sm:inline">
                /
              </span>
              <span className="font-display font-bold text-slate-900 dark:text-white truncate">
                {activeGroup ? activeGroup.name : t.myGroups}
              </span>
            </div>
          </div>

          {/* Zone 2: Quiet utility controls */}
          <div className="hidden md:flex items-center gap-4 text-sm text-slate-600 dark:text-slate-300 shrink-0">
            <motion.button
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
              onClick={toggleTheme}
              className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 font-medium"
            >
              {isDark ? (
                <Sun className="w-4 h-4 text-amber-400" />
              ) : (
                <Moon className="w-4 h-4 text-slate-600" />
              )}
              <span>{isDark ? 'Clair' : 'Sombre'}</span>
            </motion.button>
            <span className="text-slate-300 dark:text-white/15" aria-hidden="true">
              |
            </span>
            <motion.button
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
              onClick={() => setLocale((l) => (l === 'fr' ? 'ar' : 'fr'))}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 font-medium"
            >
              {locale === 'fr' ? 'العربية (RTL)' : 'Français (LTR)'}
            </motion.button>
            <span className="text-slate-300 dark:text-white/15" aria-hidden="true">
              |
            </span>
            <motion.button
              type="button"
              whileTap={prefersReducedMotion ? undefined : { scale: 0.94 }}
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 text-slate-500 dark:text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.logout}</span>
            </motion.button>
          </div>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0 flex items-center gap-2">
            {activeGroup ? (
              <LuminousButton
                type="button"
                onClick={() => setShowExpenseModal(true)}
                className="px-4 py-2 text-sm font-semibold text-white bg-gradient-to-b from-emerald-700 to-teal-800 hover:from-emerald-600 hover:to-teal-700 rounded-xl shadow-sm hover:shadow-md transition-all whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{t.newExpense}</span>
              </LuminousButton>
            ) : (
              <LuminousButton
                type="button"
                onClick={() => setShowGroupModal(true)}
                className="px-4 py-2 text-sm font-semibold text-white bg-gradient-to-b from-emerald-700 to-teal-800 hover:from-emerald-600 hover:to-teal-700 rounded-xl shadow-sm hover:shadow-md transition-all whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{t.newGroup}</span>
              </LuminousButton>
            )}
          </div>
        </header>

        {isServerWaking && (
          <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800/60 px-6 py-2.5 text-sm text-amber-900 dark:text-amber-200 flex items-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
            <span>{t.loadingServer}</span>
          </div>
        )}

        <AnimatePresence>
          {bannerError && (
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              role="alert"
              className="mx-4 sm:mx-6 mt-4 p-3.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/70 rounded-xl flex items-center justify-between gap-3 text-sm text-rose-800 dark:text-rose-200"
            >
              <span>{bannerError}</span>
              <button
                type="button"
                onClick={() => setBannerError(null)}
                className="p-1 text-rose-600 dark:text-rose-300 hover:text-rose-900 dark:hover:text-white"
                aria-label="Fermer l’alerte"
              >
                <X className="w-4 h-4" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto space-y-6">
          {/* Empty State if no groups */}
          {!loadingGroups && groups.length === 0 && (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/10 rounded-2xl p-10 text-center space-y-4 shadow-xs"
            >
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Aucun groupe de dépenses actif
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                Créez votre premier groupe pour suivre vos dépenses de colocation
                ou de voyage étudiant et calculer les remboursements optimaux.
              </p>
              <LuminousButton
                type="button"
                onClick={() => setShowGroupModal(true)}
                className="px-5 py-2.5 text-sm font-semibold text-white bg-gradient-to-b from-emerald-700 to-teal-800 hover:from-emerald-600 hover:to-teal-700 rounded-xl shadow-sm transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>{t.newGroup}</span>
              </LuminousButton>
            </motion.div>
          )}

          {/* Modern Shimmer Skeleton Loading */}
          {activeGroup && loadingDetail && !groupDetail && (
            <WorkspaceSkeleton locale={locale} />
          )}

          {/* Active Group Workspace */}
          {activeGroup && groupDetail && (
            <>
              {/* Group Subheader + Quick Controls */}
              <motion.div
                key={`header-${groupDetail.group.id}`}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
              >
                <div>
                  <h1 className="font-display text-2xl sm:text-[28px] font-extrabold tracking-tight text-slate-900 dark:text-white text-balance">
                    {groupDetail.group.name}
                  </h1>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                    {GROUP_CATEGORY_LABELS[groupDetail.group.category][locale]} ·{' '}
                    {groupDetail.members.length}{' '}
                    {locale === 'fr' ? 'membres' : 'أعضاء'}
                    {groupDetail.group.description
                      ? ` · ${groupDetail.group.description}`
                      : ''}
                  </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label={isDark ? 'Mode clair' : 'Mode sombre'}
                    className="md:hidden p-2 bg-white dark:bg-[#0e1715] border border-slate-300 dark:border-white/15 rounded-xl text-slate-700 dark:text-slate-200"
                  >
                    {isDark ? (
                      <Sun className="w-4 h-4 text-amber-400" />
                    ) : (
                      <Moon className="w-4 h-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLocale((l) => (l === 'fr' ? 'ar' : 'fr'))}
                    className="md:hidden px-3 py-2 text-xs font-medium bg-white dark:bg-[#0e1715] border border-slate-300 dark:border-white/15 rounded-xl text-slate-700 dark:text-slate-200"
                  >
                    {locale === 'fr' ? 'العربية' : 'FR'}
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="md:hidden px-3 py-2 text-xs font-medium bg-white dark:bg-[#0e1715] border border-slate-300 dark:border-white/15 rounded-xl text-rose-700 dark:text-rose-400"
                  >
                    {t.logout}
                  </button>
                  <motion.button
                    type="button"
                    whileHover={prefersReducedMotion ? undefined : { y: -1 }}
                    whileTap={prefersReducedMotion ? undefined : { scale: 0.975 }}
                    onClick={() =>
                      setSettlementDraft({ open: true, transfer: null })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#0e1715] border border-slate-300 dark:border-white/15 rounded-xl hover:bg-slate-50 dark:hover:bg-white/[0.06] hover:border-slate-400 dark:hover:border-white/25 shadow-2xs transition-colors whitespace-nowrap"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400" />
                    <span>
                      {locale === 'fr'
                        ? 'Enregistrer un règlement'
                        : 'تسجيل تسوية'}
                    </span>
                  </motion.button>
                </div>
              </motion.div>

              {/* Mobile segmented tab strip */}
              <div className="lg:hidden flex items-center gap-1 p-1 bg-slate-200/80 dark:bg-white/[0.06] border border-slate-200/60 dark:border-white/10 rounded-xl overflow-x-auto">
                {navItems.map(([tabKey, label]) => (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setActiveTab(tabKey)}
                    className={`relative flex-1 px-3 py-2 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                      activeTab === tabKey
                        ? 'text-slate-900 dark:text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {activeTab === tabKey && (
                      <motion.span
                        layoutId="mobile-tab-pill"
                        transition={{
                          type: 'spring',
                          stiffness: 420,
                          damping: 32,
                        }}
                        className="absolute inset-0 bg-white dark:bg-[#162420] rounded-lg shadow-xs"
                      />
                    )}
                    <span className="relative z-10">{label}</span>
                  </button>
                ))}
              </div>

              {/* Animated Page Transitions across Tabs */}
              <AnimatePresence mode="wait">
                {/* TAB 1: OVERVIEW */}
                {activeTab === 'overview' && (
                  <motion.div
                    key={`tab-overview-${groupDetail.group.id}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-6"
                  >
                    {/* 4-column 3D Tilt Spotlight KPI strip with Animated Counters */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                      <div className="group">
                        <TiltSpotlightCard
                          isDark={isDark}
                          className="bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/10 rounded-2xl p-5 shadow-xs hover:shadow-md dark:hover:border-emerald-500/30 transition-shadow"
                        >
                          <div className="space-y-1.5">
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              {t.totalSpent}
                            </span>
                            <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                              <AnimatedCounter
                                value={totalGroupSpent}
                                kind="money"
                              />
                            </div>
                            <span className="text-xs text-slate-500 dark:text-slate-400 block">
                              {groupDetail.expenses.length}{' '}
                              {locale === 'fr' ? 'dépenses' : 'مصاريف'}
                            </span>
                          </div>
                        </TiltSpotlightCard>
                      </div>

                      <div className="group">
                        <TiltSpotlightCard
                          isDark={isDark}
                          className="bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/10 rounded-2xl p-5 shadow-xs hover:shadow-md dark:hover:border-emerald-500/30 transition-shadow"
                        >
                          <div className="space-y-1.5">
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              {t.myBalance}
                            </span>
                            <div
                              className={`font-mono-num text-2xl font-bold tracking-tight ${
                                myBalance > 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : myBalance < 0
                                    ? 'text-rose-700 dark:text-rose-400'
                                    : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              <AnimatedCounter
                                value={myBalance}
                                kind="money"
                                showPlus
                              />
                            </div>
                            <span className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400">
                              {myBalance > 0 ? (
                                <>
                                  <ArrowUpRight className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  <span>
                                    {locale === 'fr' ? 'À recevoir' : 'مستحق لك'}
                                  </span>
                                </>
                              ) : myBalance < 0 ? (
                                <>
                                  <ArrowDownRight className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                                  <span>
                                    {locale === 'fr'
                                      ? 'À rembourser'
                                      : 'مستحق عليك'}
                                  </span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                  <span>
                                    {locale === 'fr'
                                      ? 'Compte équilibré'
                                      : 'متوازن'}
                                  </span>
                                </>
                              )}
                            </span>
                          </div>
                        </TiltSpotlightCard>
                      </div>

                      <div className="group">
                        <TiltSpotlightCard
                          isDark={isDark}
                          className="bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/10 rounded-2xl p-5 shadow-xs hover:shadow-md dark:hover:border-emerald-500/30 transition-shadow"
                        >
                          <div className="space-y-1.5">
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              {t.transfersAfter}
                            </span>
                            <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
                              <AnimatedCounter
                                value={
                                  groupDetail.debtSummary.transactionsAfterCount
                                }
                                kind="integer"
                              />
                            </div>
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num block">
                              {locale === 'fr' ? 'Au lieu de' : 'بدلاً من'}{' '}
                              {groupDetail.debtSummary.transactionsBeforeCount}
                            </span>
                          </div>
                        </TiltSpotlightCard>
                      </div>

                      <div className="group">
                        <TiltSpotlightCard
                          isDark={isDark}
                          className="bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/10 rounded-2xl p-5 shadow-xs hover:shadow-md dark:hover:border-emerald-500/30 transition-shadow"
                        >
                          <div className="space-y-1.5">
                            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                              {t.transfersSaved}
                            </span>
                            <div className="font-mono-num text-2xl font-bold text-emerald-700 dark:text-emerald-400 tracking-tight">
                              <AnimatedCounter
                                value={savedCount}
                                kind="integer"
                                prefix="-"
                              />
                            </div>
                            <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-num block">
                              {reductionPct > 0
                                ? `-${reductionPct}% ${locale === 'fr' ? 'de flux' : 'تحويلات'}`
                                : locale === 'fr'
                                  ? 'Graphe optimisé'
                                  : 'تبسيط الرسم البياني'}
                            </span>
                          </div>
                        </TiltSpotlightCard>
                      </div>
                    </div>

                    {/* Debt Simplification Engine View */}
                    <DebtGraphView
                      summary={groupDetail.debtSummary}
                      currentUserId={user.id}
                      locale={locale}
                      isDark={isDark}
                      onProposeTransfer={(tr) =>
                        setSettlementDraft({ open: true, transfer: tr })
                      }
                    />

                    {/* Category Spending Distribution */}
                    <CategoryBreakdown
                      expenses={groupDetail.expenses}
                      locale={locale}
                    />

                    {/* Member Balance Sheet with ScrollReveal & animated divergence bars */}
                    <ScrollReveal delay={0.05}>
                      <div className="bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/10 rounded-2xl overflow-hidden shadow-xs">
                        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-4">
                          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                            {t.memberBalances}
                          </h3>
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {locale === 'fr'
                              ? 'Calcul exact en centimes DZD'
                              : 'حساب دقيق بالسنتيم'}
                          </span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead className="bg-slate-50/80 dark:bg-white/[0.03] border-b border-slate-200 dark:border-white/10 text-xs text-slate-500 dark:text-slate-400">
                              <tr>
                                <th className="text-start font-medium px-5 sm:px-6 py-3">
                                  {locale === 'fr' ? 'Membre' : 'العضو'}
                                </th>
                                <th className="text-end font-medium px-4 py-3">
                                  {t.paid}
                                </th>
                                <th className="text-end font-medium px-4 py-3">
                                  {t.share}
                                </th>
                                <th className="text-end font-medium px-4 py-3">
                                  {t.settledNet}
                                </th>
                                <th className="text-center font-medium px-4 py-3 hidden md:table-cell">
                                  {locale === 'fr' ? 'Position' : 'التوازن'}
                                </th>
                                <th className="text-end font-medium px-5 sm:px-6 py-3">
                                  {t.balance}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200 dark:divide-white/10">
                              {groupDetail.debtSummary.balances.map(
                                (b, idx) => {
                                  const netSettlement =
                                    b.settlementsPaidCentimes -
                                    b.settlementsReceivedCentimes;
                                  const barPct = Math.min(
                                    100,
                                    Math.round(
                                      (Math.abs(b.netBalanceCentimes) /
                                        maxAbsBalance) *
                                        100
                                    )
                                  );

                                  return (
                                    <tr
                                      key={b.userId}
                                      className="hover:bg-slate-50/80 dark:hover:bg-white/[0.03] transition-colors"
                                    >
                                      <td className="px-5 sm:px-6 py-3.5">
                                        <div className="flex items-center gap-3">
                                          <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200/70 dark:border-emerald-500/25 text-emerald-800 dark:text-emerald-300 font-display text-xs font-bold flex items-center justify-center shrink-0">
                                            {getInitials(b.fullName)}
                                          </span>
                                          <div>
                                            <div className="font-medium text-slate-900 dark:text-white">
                                              {b.fullName}
                                              {b.userId === user.id && (
                                                <span className="text-xs font-normal text-slate-500 dark:text-slate-400 ms-1.5">
                                                  (
                                                  {locale === 'fr'
                                                    ? 'Vous'
                                                    : 'أنت'}
                                                  )
                                                </span>
                                              )}
                                            </div>
                                            <div className="text-xs text-slate-500 dark:text-slate-400">
                                              {b.email}
                                            </div>
                                          </div>
                                        </div>
                                      </td>
                                      <td className="px-4 py-3.5 text-end font-mono-num text-slate-700 dark:text-slate-200">
                                        {formatMoney(b.totalPaidCentimes, 'DZD')}
                                      </td>
                                      <td className="px-4 py-3.5 text-end font-mono-num text-slate-700 dark:text-slate-200">
                                        {formatMoney(
                                          b.totalShareCentimes,
                                          'DZD'
                                        )}
                                      </td>
                                      <td className="px-4 py-3.5 text-end font-mono-num text-slate-600 dark:text-slate-300">
                                        {formatMoney(netSettlement, 'DZD', true)}
                                      </td>
                                      <td className="px-4 py-3.5 hidden md:table-cell">
                                        <div className="w-32 mx-auto grid grid-cols-2 items-center h-2 bg-slate-100 dark:bg-white/[0.08] rounded-full overflow-hidden">
                                          <div className="flex justify-end h-full border-e border-slate-300 dark:border-white/20">
                                            {b.netBalanceCentimes < 0 && (
                                              <motion.div
                                                initial={
                                                  prefersReducedMotion
                                                    ? false
                                                    : { scaleX: 0 }
                                                }
                                                whileInView={{ scaleX: 1 }}
                                                viewport={{
                                                  once: true,
                                                  amount: 0.2,
                                                }}
                                                transition={{
                                                  duration: 0.45,
                                                  delay: idx * 0.04,
                                                  ease: [0.16, 1, 0.3, 1],
                                                }}
                                                className="h-full bg-rose-500 rounded-s-full origin-right"
                                                style={{ width: `${barPct}%` }}
                                              />
                                            )}
                                          </div>
                                          <div className="flex justify-start h-full">
                                            {b.netBalanceCentimes > 0 && (
                                              <motion.div
                                                initial={
                                                  prefersReducedMotion
                                                    ? false
                                                    : { scaleX: 0 }
                                                }
                                                whileInView={{ scaleX: 1 }}
                                                viewport={{
                                                  once: true,
                                                  amount: 0.2,
                                                }}
                                                transition={{
                                                  duration: 0.45,
                                                  delay: idx * 0.04,
                                                  ease: [0.16, 1, 0.3, 1],
                                                }}
                                                className="h-full bg-emerald-500 rounded-e-full origin-left"
                                                style={{ width: `${barPct}%` }}
                                              />
                                            )}
                                          </div>
                                        </div>
                                      </td>
                                      <td className="px-5 sm:px-6 py-3.5 text-end">
                                        <span
                                          className={`font-mono-num font-semibold ${
                                            b.netBalanceCentimes > 0
                                              ? 'text-emerald-700 dark:text-emerald-400'
                                              : b.netBalanceCentimes < 0
                                                ? 'text-rose-700 dark:text-rose-400'
                                                : 'text-slate-600 dark:text-slate-300'
                                          }`}
                                        >
                                          {formatMoney(
                                            b.netBalanceCentimes,
                                            'DZD',
                                            true
                                          )}
                                        </span>
                                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                                          {b.netBalanceCentimes > 0
                                            ? locale === 'fr'
                                              ? 'Créditeur'
                                              : 'دائن'
                                            : b.netBalanceCentimes < 0
                                              ? locale === 'fr'
                                                ? 'Débiteur'
                                                : 'مدين'
                                              : locale === 'fr'
                                                ? 'Équilibré'
                                                : 'متوازن'}
                                        </div>
                                      </td>
                                    </tr>
                                  );
                                }
                              )}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </ScrollReveal>
                  </motion.div>
                )}

                {/* TAB 2: EXPENSES */}
                {activeTab === 'expenses' && (
                  <motion.div
                    key={`tab-expenses-${groupDetail.group.id}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/10 rounded-2xl overflow-hidden shadow-xs"
                  >
                    <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-white/10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                      <div className="relative flex-1 max-w-sm">
                        <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={expenseSearch}
                          onChange={(e) => setExpenseSearch(e.target.value)}
                          placeholder={
                            locale === 'fr'
                              ? 'Rechercher une dépense ou un payeur…'
                              : 'البحث عن مصروف أو دافع…'
                          }
                          className="w-full ps-10 pe-3.5 py-2 text-sm bg-white dark:bg-[#080f0d] text-slate-900 dark:text-white border border-slate-300 dark:border-white/15 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600 dark:focus:border-emerald-400 transition-all"
                        />
                      </div>

                      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-white/[0.06] border border-slate-200/60 dark:border-white/10 rounded-xl overflow-x-auto">
                        <button
                          type="button"
                          onClick={() => setExpenseCategoryFilter('ALL')}
                          className={`relative px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                            expenseCategoryFilter === 'ALL'
                              ? 'text-slate-900 dark:text-white font-semibold'
                              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          {expenseCategoryFilter === 'ALL' && (
                            <motion.span
                              layoutId="expense-cat-pill"
                              transition={{
                                type: 'spring',
                                stiffness: 420,
                                damping: 32,
                              }}
                              className="absolute inset-0 bg-white dark:bg-[#162420] rounded-lg shadow-xs"
                            />
                          )}
                          <span className="relative z-10">
                            {locale === 'fr' ? 'Toutes' : 'الكل'}
                          </span>
                        </button>
                        {(
                          Object.keys(
                            EXPENSE_CATEGORY_LABELS
                          ) as ExpenseCategory[]
                        ).map((cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setExpenseCategoryFilter(cat)}
                            className={`relative px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap transition-colors ${
                              expenseCategoryFilter === cat
                                ? 'text-slate-900 dark:text-white font-semibold'
                                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                            }`}
                          >
                            {expenseCategoryFilter === cat && (
                              <motion.span
                                layoutId="expense-cat-pill"
                                transition={{
                                  type: 'spring',
                                  stiffness: 420,
                                  damping: 32,
                                }}
                                className="absolute inset-0 bg-white dark:bg-[#162420] rounded-lg shadow-xs"
                              />
                            )}
                            <span className="relative z-10">
                              {EXPENSE_CATEGORY_LABELS[cat][locale]}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {filteredExpenses.length === 0 ? (
                      <div className="p-12 text-center space-y-3">
                        <p className="text-sm text-slate-600 dark:text-slate-300">
                          {locale === 'fr'
                            ? 'Aucune dépense ne correspond à vos critères.'
                            : 'لا توجد مصاريف مطابقة.'}
                        </p>
                        <LuminousButton
                          type="button"
                          onClick={() => setShowExpenseModal(true)}
                          className="px-4 py-2 text-sm font-semibold text-white bg-gradient-to-b from-emerald-700 to-teal-800 hover:from-emerald-600 hover:to-teal-700 rounded-xl shadow-sm transition-all"
                        >
                          <Plus className="w-4 h-4" />
                          <span>{t.newExpense}</span>
                        </LuminousButton>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200 dark:divide-white/10">
                        {filteredExpenses.map((exp, idx) => {
                          const isExpanded = expandedExpenseId === exp.id;
                          const canDelete =
                            currentUserMemberRole === 'OWNER' ||
                            exp.paidByUserId === user.id ||
                            exp.createdByUserId === user.id;

                          return (
                            <motion.div
                              key={exp.id}
                              initial={
                                prefersReducedMotion
                                  ? false
                                  : { opacity: 0, y: 6 }
                              }
                              animate={{ opacity: 1, y: 0 }}
                              transition={{
                                duration: 0.2,
                                delay: Math.min(idx * 0.03, 0.25),
                              }}
                              className="p-5 sm:px-6 space-y-3 hover:bg-slate-50/70 dark:hover:bg-white/[0.025] transition-colors"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                                <div className="min-w-0 space-y-1">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedExpenseId(
                                        isExpanded ? null : exp.id
                                      )
                                    }
                                    className="text-start font-semibold text-slate-900 dark:text-white hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors"
                                  >
                                    {exp.description}
                                  </button>
                                  <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                                    <span>
                                      {
                                        EXPENSE_CATEGORY_LABELS[exp.category][
                                          locale
                                        ]
                                      }
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono-num">
                                      {exp.expenseDate}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      Payé par{' '}
                                      <strong className="font-medium text-slate-700 dark:text-slate-200">
                                        {exp.paidByFullName}
                                      </strong>
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {exp.splitMode === 'EQUAL'
                                        ? 'Parts égales'
                                        : exp.splitMode === 'EXACT'
                                          ? 'Montants exacts'
                                          : 'Pourcentages'}
                                    </span>
                                    {exp.originalCurrency !== 'DZD' && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono-num text-emerald-700 dark:text-emerald-400">
                                          {formatMoney(
                                            exp.originalAmountCentimes,
                                            exp.originalCurrency
                                          )}{' '}
                                          @{' '}
                                          {(
                                            exp.exchangeRateMicros / 1_000_000
                                          ).toFixed(2)}{' '}
                                          ({exp.rateSource})
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-4 shrink-0">
                                  <div className="text-end">
                                    <div className="font-mono-num text-base font-bold text-slate-900 dark:text-white">
                                      {formatMoney(exp.amountDzdCentimes, 'DZD')}
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedExpenseId(
                                          isExpanded ? null : exp.id
                                        )
                                      }
                                      className="inline-flex items-center gap-1 text-xs text-emerald-700 dark:text-emerald-400 hover:underline"
                                    >
                                      <span>
                                        {isExpanded
                                          ? 'Masquer les parts'
                                          : `Voir ${exp.shares.length} parts`}
                                      </span>
                                      <ChevronDown
                                        className={`w-3.5 h-3.5 transition-transform ${
                                          isExpanded ? 'rotate-180' : ''
                                        }`}
                                      />
                                    </button>
                                  </div>

                                  {canDelete && (
                                    <motion.button
                                      type="button"
                                      whileHover={
                                        prefersReducedMotion
                                          ? undefined
                                          : { scale: 1.08 }
                                      }
                                      whileTap={
                                        prefersReducedMotion
                                          ? undefined
                                          : { scale: 0.92 }
                                      }
                                      onClick={() => handleDeleteExpense(exp.id)}
                                      aria-label={`Supprimer ${exp.description}`}
                                      className="p-2 text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 rounded-lg transition-colors"
                                    >
                                      <Trash2 className="w-4 h-4" />
                                    </motion.button>
                                  )}
                                </div>
                              </div>

                              <AnimatePresence>
                                {isExpanded && (
                                  <motion.div
                                    initial={{ opacity: 0, y: -4 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -4 }}
                                    transition={{ duration: 0.16 }}
                                    className="bg-slate-50 dark:bg-[#09110f] border border-slate-200 dark:border-white/10 rounded-xl p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs"
                                  >
                                    {exp.shares.map((s) => (
                                      <div
                                        key={s.id}
                                        className="flex items-center justify-between px-3 py-2 bg-white dark:bg-[#0e1715] border border-slate-200 dark:border-white/10 rounded-lg"
                                      >
                                        <span className="text-slate-700 dark:text-slate-200 truncate">
                                          {s.userFullName}
                                        </span>
                                        <span className="font-mono-num font-semibold text-slate-900 dark:text-white">
                                          {formatMoney(
                                            s.shareDzdCentimes,
                                            'DZD'
                                          )}
                                          {s.percentageBps !== null
                                            ? ` (${(s.percentageBps / 100).toFixed(2)}%)`
                                            : ''}
                                        </span>
                                      </div>
                                    ))}
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </motion.div>
                          );
                        })}
                      </div>
                    )}
                  </motion.div>
                )}

                {/* TAB 3: SETTLEMENTS (STATE MACHINE) */}
                {activeTab === 'settlements' && (
                  <motion.div
                    key={`tab-settlements-${groupDetail.group.id}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="space-y-4"
                  >
                    <div className="bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/10 rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs">
                      <div>
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                          {locale === 'fr'
                            ? 'Cycle de vie des règlements'
                            : 'دورة حياة التسويات'}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Machine à états stricte : PROPOSE → CONFIRME (validé
                          par le bénéficiaire) ou ANNULE. Seuls les règlements
                          CONFIRME soldent la dette.
                        </p>
                      </div>
                      <LuminousButton
                        type="button"
                        onClick={() =>
                          setSettlementDraft({ open: true, transfer: null })
                        }
                        className="px-4 py-2 text-sm font-semibold text-white bg-gradient-to-b from-emerald-700 to-teal-800 hover:from-emerald-600 hover:to-teal-700 rounded-xl shadow-sm transition-all whitespace-nowrap shrink-0"
                      >
                        <Plus className="w-4 h-4" />
                        <span>
                          {locale === 'fr'
                            ? 'Proposer un règlement'
                            : 'اقتراح تسوية'}
                        </span>
                      </LuminousButton>
                    </div>

                    <div className="bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/10 rounded-2xl overflow-hidden shadow-xs">
                      {groupDetail.settlements.length === 0 ? (
                        <div className="p-12 text-center text-sm text-slate-500 dark:text-slate-400">
                          Aucun règlement enregistré dans ce groupe pour
                          l’instant.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-200 dark:divide-white/10">
                          {groupDetail.settlements.map((st, idx) => {
                            const isPending = st.status === 'PROPOSE';
                            const canConfirm =
                              isPending &&
                              (user.id === st.toUserId ||
                                currentUserMemberRole === 'OWNER');
                            const canCancel =
                              isPending &&
                              (user.id === st.fromUserId ||
                                user.id === st.proposedByUserId ||
                                currentUserMemberRole === 'OWNER');

                            return (
                              <motion.div
                                key={st.id}
                                initial={
                                  prefersReducedMotion
                                    ? false
                                    : { opacity: 0, y: 6 }
                                }
                                animate={{ opacity: 1, y: 0 }}
                                transition={{
                                  duration: 0.2,
                                  delay: Math.min(idx * 0.03, 0.25),
                                }}
                                className="p-5 sm:px-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 hover:bg-slate-50/70 dark:hover:bg-white/[0.025] transition-colors"
                              >
                                <div className="space-y-1">
                                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                                    {st.fromUserFullName} → {st.toUserFullName}
                                  </div>
                                  <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-1.5">
                                    <span
                                      className={`inline-flex items-center gap-1 font-semibold ${
                                        st.status === 'CONFIRME'
                                          ? 'text-emerald-700 dark:text-emerald-400'
                                          : st.status === 'PROPOSE'
                                            ? 'text-amber-700 dark:text-amber-400'
                                            : 'text-slate-500 dark:text-slate-400'
                                      }`}
                                    >
                                      {st.status === 'CONFIRME' ? (
                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                      ) : st.status === 'PROPOSE' ? (
                                        <Clock className="w-3.5 h-3.5" />
                                      ) : (
                                        <XCircle className="w-3.5 h-3.5" />
                                      )}
                                      <span>
                                        {st.status === 'CONFIRME'
                                          ? 'CONFIRME (Validé)'
                                          : st.status === 'PROPOSE'
                                            ? 'PROPOSE (En attente)'
                                            : 'ANNULE'}
                                      </span>
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {PAYMENT_METHOD_LABELS[st.method][locale]}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono-num">
                                      {st.createdAt.slice(0, 10)}
                                    </span>
                                    {st.note && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>{st.note}</span>
                                      </>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-3 shrink-0 flex-wrap">
                                  <span className="font-mono-num text-base font-bold text-slate-900 dark:text-white">
                                    {formatMoney(st.amountDzdCentimes, 'DZD')}
                                  </span>

                                  {canConfirm && (
                                    <motion.button
                                      type="button"
                                      whileHover={
                                        prefersReducedMotion
                                          ? undefined
                                          : { scale: 1.03 }
                                      }
                                      whileTap={
                                        prefersReducedMotion
                                          ? undefined
                                          : { scale: 0.96 }
                                      }
                                      onClick={() =>
                                        handleTransitionSettlement(
                                          st.id,
                                          'CONFIRME'
                                        )
                                      }
                                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-lg shadow-2xs transition-colors whitespace-nowrap"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>Confirmer réception</span>
                                    </motion.button>
                                  )}

                                  {canCancel && (
                                    <motion.button
                                      type="button"
                                      whileTap={
                                        prefersReducedMotion
                                          ? undefined
                                          : { scale: 0.96 }
                                      }
                                      onClick={() =>
                                        handleTransitionSettlement(
                                          st.id,
                                          'ANNULE'
                                        )
                                      }
                                      className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/15 rounded-lg hover:bg-slate-50 dark:hover:bg-white/10 transition-colors whitespace-nowrap"
                                    >
                                      Annuler
                                    </motion.button>
                                  )}
                                </div>
                              </motion.div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </motion.div>
                )}

                {/* TAB 4: MEMBERS & EXPORT */}
                {activeTab === 'members' && (
                  <motion.div
                    key={`tab-members-${groupDetail.group.id}`}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    className="grid grid-cols-1 lg:grid-cols-12 gap-6"
                  >
                    <div className="lg:col-span-7 bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/10 rounded-2xl overflow-hidden shadow-xs">
                      <div className="px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-4">
                        <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                          Membres du groupe ({groupDetail.members.length})
                        </h3>
                        <motion.button
                          type="button"
                          whileHover={
                            prefersReducedMotion ? undefined : { y: -1 }
                          }
                          whileTap={
                            prefersReducedMotion ? undefined : { scale: 0.96 }
                          }
                          onClick={handleExportCsv}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/15 rounded-xl hover:bg-slate-50 dark:hover:bg-white/10 transition-colors"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{t.exportCsv}</span>
                        </motion.button>
                      </div>
                      <ul className="divide-y divide-slate-200 dark:divide-white/10">
                        {groupDetail.members.map((m, idx) => {
                          const canRemove =
                            m.role !== 'OWNER' &&
                            (currentUserMemberRole === 'OWNER' ||
                              m.userId === user.id);

                          return (
                            <motion.li
                              key={m.id}
                              initial={
                                prefersReducedMotion
                                  ? false
                                  : { opacity: 0, x: -6 }
                              }
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ duration: 0.18, delay: idx * 0.03 }}
                              className="px-5 sm:px-6 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-white/[0.025] transition-colors"
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <span className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-500/25 font-display text-xs font-bold flex items-center justify-center shrink-0">
                                  {getInitials(m.fullName)}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                    {m.fullName}
                                  </div>
                                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                                    {m.email} ·{' '}
                                    {m.role === 'OWNER' ? 'Créateur' : 'Membre'}
                                  </div>
                                </div>
                              </div>
                              {canRemove && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveMember(m.userId)}
                                  className="text-xs font-medium text-rose-700 dark:text-rose-400 hover:underline shrink-0"
                                >
                                  Retirer
                                </button>
                              )}
                            </motion.li>
                          );
                        })}
                      </ul>
                    </div>

                    <div className="lg:col-span-5 bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/10 rounded-2xl p-5 sm:p-6 space-y-4 h-fit shadow-xs">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                        {t.addMember}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Ajoutez un colocataire ou camarade déjà inscrit sur
                        ColocDZ (ex. mehdi@colocdz.dz).
                      </p>
                      <form onSubmit={handleAddMember} className="space-y-3">
                        <input
                          type="email"
                          required
                          value={memberEmailInput}
                          onChange={(e) => setMemberEmailInput(e.target.value)}
                          placeholder="email@colocdz.dz"
                          className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#080f0d] text-slate-900 dark:text-white border border-slate-300 dark:border-white/15 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600 dark:focus:border-emerald-400 transition-all"
                        />

                        <AnimatePresence>
                          {memberSuggestions.length > 0 && (
                            <motion.div
                              initial={{ opacity: 0, y: -4 }}
                              animate={{ opacity: 1, y: 0 }}
                              exit={{ opacity: 0, y: -4 }}
                              className="border border-slate-200 dark:border-white/10 bg-white dark:bg-[#080f0d] rounded-xl divide-y divide-slate-100 dark:divide-white/10 overflow-hidden"
                            >
                              {memberSuggestions.map((u) => (
                                <button
                                  key={u.id}
                                  type="button"
                                  onClick={() => {
                                    setMemberEmailInput(u.email);
                                    setMemberSuggestions([]);
                                  }}
                                  className="w-full text-start px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-white/[0.06] flex items-center justify-between transition-colors"
                                >
                                  <span className="font-medium text-slate-800 dark:text-slate-200">
                                    {u.fullName}
                                  </span>
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {u.email}
                                  </span>
                                </button>
                              ))}
                            </motion.div>
                          )}
                        </AnimatePresence>

                        <LuminousButton
                          type="submit"
                          disabled={addingMember}
                          className="w-full px-4 py-2.5 text-sm font-semibold text-white bg-gradient-to-b from-emerald-700 to-teal-800 hover:from-emerald-600 hover:to-teal-700 rounded-xl shadow-sm disabled:opacity-60 transition-all"
                        >
                          <UserPlus className="w-4 h-4" />
                          <span>
                            {addingMember ? 'Ajout…' : 'Ajouter au groupe'}
                          </span>
                        </LuminousButton>
                      </form>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </>
          )}
        </main>
      </div>

      {/* Modals wrapped in AnimatePresence for smooth open & close animations */}
      <AnimatePresence>
        {showGroupModal && (
          <GroupModal
            key="modal-group"
            onClose={() => setShowGroupModal(false)}
            onCreated={(newGroupId) => {
              setShowGroupModal(false);
              pushToast('success', 'Groupe créé avec succès.');
              void loadGroups(newGroupId);
            }}
          />
        )}

        {showExpenseModal && groupDetail && (
          <ExpenseModal
            key="modal-expense"
            groupId={groupDetail.group.id}
            members={groupDetail.members}
            currentUserId={user.id}
            locale={locale}
            onClose={() => setShowExpenseModal(false)}
            onCreated={() => {
              setShowExpenseModal(false);
              pushToast(
                'success',
                'Dépense enregistrée et graphe des dettes mis à jour.'
              );
              void refreshCurrentGroup();
            }}
          />
        )}

        {settlementDraft.open && groupDetail && (
          <SettlementModal
            key="modal-settlement"
            groupId={groupDetail.group.id}
            members={groupDetail.members}
            initialTransfer={settlementDraft.transfer}
            currentUserId={user.id}
            onClose={() => setSettlementDraft({ open: false, transfer: null })}
            onCreated={() => {
              setSettlementDraft({ open: false, transfer: null });
              setActiveTab('settlements');
              pushToast(
                'success',
                'Proposition de règlement enregistrée (statut PROPOSE).'
              );
              void refreshCurrentGroup();
            }}
          />
        )}
      </AnimatePresence>

      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
