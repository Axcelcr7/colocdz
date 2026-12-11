import {
  ArrowLeftRight,
  BookOpen,
  Check,
  Download,
  ExternalLink,
  FolderPlus,
  Layers,
  LogOut,
  Menu,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AuthScreen } from './components/AuthScreen.tsx';
import { CategoryBreakdown } from './components/CategoryBreakdown.tsx';
import { DebtGraphView } from './components/DebtGraphView.tsx';
import { ExpenseModal } from './components/ExpenseModal.tsx';
import { GroupModal } from './components/GroupModal.tsx';
import { SettlementModal } from './components/SettlementModal.tsx';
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
    await Promise.all([loadGroups(activeGroupId), loadGroupDetail(activeGroupId)]);
  }

  async function handleDeleteExpense(expenseId: number) {
    if (!activeGroupId) return;
    setBannerError(null);
    try {
      await apiClient.deleteExpense(activeGroupId, expenseId);
      await refreshCurrentGroup();
    } catch (err) {
      setBannerError(
        err instanceof ApiError
          ? err.message
          : 'Suppression de la dépense impossible.'
      );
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
    } catch (err) {
      setBannerError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de mettre à jour le statut du règlement.'
      );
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
    } catch (err) {
      setBannerError(
        err instanceof ApiError
          ? err.message
          : 'Impossible d’ajouter ce membre.'
      );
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
    } catch (err) {
      setBannerError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de retirer ce membre.'
      );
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
    const maxVal = Math.max(
      1,
      ...groupDetail.debtSummary.balances.map((b) =>
        Math.abs(b.netBalanceCentimes)
      )
    );
    return maxVal;
  }, [groupDetail]);

  if (!user) {
    return (
      <AuthScreen
        isServerWaking={isServerWaking}
        onAuthenticated={(loggedUser, token) => {
          apiClient.setToken(token);
          setUser(loggedUser);
        }}
      />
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

  const navItems = [
    ['overview', t.overview, Layers],
    ['expenses', t.expenses, Receipt],
    ['settlements', t.settlements, ArrowLeftRight],
    ['members', t.members, Users],
  ] as const;

  return (
    <div
      dir={locale === 'ar' ? 'rtl' : 'ltr'}
      className="min-h-screen bg-[#f4f6f8] flex"
    >
      {/* Mobile Sidebar Backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 z-50 w-64 bg-white border-e border-slate-200 flex flex-col transition-transform duration-200 lg:static lg:translate-x-0 ${
          mobileMenuOpen
            ? 'translate-x-0'
            : locale === 'ar'
              ? 'translate-x-full lg:translate-x-0'
              : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <span className="font-display text-lg font-extrabold tracking-tight text-slate-900">
            ColocDZ
          </span>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1 text-slate-500 hover:text-slate-900"
            aria-label="Fermer le menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 flex-1 overflow-y-auto space-y-6">
          {/* Group Navigation */}
          <div className="space-y-2">
            <div className="px-2 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">
                {t.myGroups}
              </span>
              <button
                type="button"
                onClick={() => setShowGroupModal(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                <span>{locale === 'fr' ? 'Créer' : 'إنشاء'}</span>
              </button>
            </div>

            {loadingGroups && groups.length === 0 ? (
              <div className="space-y-2 px-2">
                <div className="h-11 bg-slate-100 rounded-lg animate-pulse" />
                <div className="h-11 bg-slate-100 rounded-lg animate-pulse" />
              </div>
            ) : groups.length === 0 ? (
              <p className="px-2 text-xs text-slate-500">
                Aucun groupe pour le moment.
              </p>
            ) : (
              <div className="space-y-1.5">
                {groups.map((grp) => {
                  const selected = grp.id === activeGroupId;
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => {
                        setActiveGroupId(grp.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full text-start px-3 py-2.5 rounded-lg text-sm transition-colors ${
                        selected
                          ? 'bg-teal-50/80 text-teal-950 font-semibold border border-teal-200'
                          : 'text-slate-700 hover:bg-slate-100 border border-transparent'
                      }`}
                    >
                      <div className="truncate">{grp.name}</div>
                      <div className="text-[11px] text-slate-500 font-normal truncate mt-0.5">
                        {GROUP_CATEGORY_LABELS[grp.category][locale]} ·{' '}
                        {grp.memberCount}{' '}
                        {locale === 'fr' ? 'membres' : 'أعضاء'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Workspace Sections */}
          {activeGroup && (
            <div className="space-y-1 border-t border-slate-200 pt-4">
              <div className="px-2 pb-1 text-xs font-medium text-slate-500">
                {locale === 'fr' ? 'Navigation' : 'القائمة'}
              </div>
              {navItems.map(([tabKey, label, Icon]) => (
                <button
                  key={tabKey}
                  type="button"
                  onClick={() => {
                    setActiveTab(tabKey);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors ${
                    activeTab === tabKey
                      ? 'bg-slate-900 text-white font-medium'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-200 space-y-2">
          <div className="px-3 py-2 flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-md bg-slate-100 text-slate-700 font-display text-xs font-bold flex items-center justify-center shrink-0">
              {getInitials(user.fullName)}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900 truncate">
                {user.fullName}
              </div>
              <div className="text-[11px] text-slate-500 truncate">
                {user.email}
              </div>
            </div>
          </div>

          <a
            href="/docs"
            target="_blank"
            rel="noreferrer"
            className="flex items-center justify-between px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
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
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: 3 zones */}
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
          {/* Zone 1: Breadcrumb */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:text-slate-900 rounded-md"
              aria-label="Ouvrir le menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">
                ColocDZ
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="font-display font-bold text-slate-900 truncate">
                {activeGroup ? activeGroup.name : t.myGroups}
              </span>
            </div>
          </div>

          {/* Zone 2: Quiet utility links */}
          <div className="hidden md:flex items-center gap-5 text-sm text-slate-600 shrink-0">
            <button
              type="button"
              onClick={() => setLocale((l) => (l === 'fr' ? 'ar' : 'fr'))}
              className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 font-medium"
            >
              {locale === 'fr' ? 'العربية (RTL)' : 'Français (LTR)'}
            </button>
            <span className="text-slate-300" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-red-700 transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-4 h-4" />
              <span>{t.logout}</span>
            </button>
          </div>

          {/* Zone 3: 1 Primary Action */}
          <div className="shrink-0 flex items-center gap-2">
            {activeGroup ? (
              <button
                type="button"
                onClick={() => setShowExpenseModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{t.newExpense}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowGroupModal(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>{t.newGroup}</span>
              </button>
            )}
          </div>
        </header>

        {isServerWaking && (
          <div className="bg-amber-50 border-b border-amber-200 px-6 py-2.5 text-sm text-amber-900 flex items-center gap-2">
            <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
            <span>{t.loadingServer}</span>
          </div>
        )}

        {bannerError && (
          <div
            role="alert"
            className="mx-6 mt-4 p-3.5 bg-red-50 border border-red-200 rounded-lg flex items-center justify-between gap-3 text-sm text-red-800"
          >
            <span>{bannerError}</span>
            <button
              type="button"
              onClick={() => setBannerError(null)}
              className="p-1 text-red-600 hover:text-red-900"
              aria-label="Fermer l’alerte"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 max-w-6xl w-full mx-auto space-y-6">
          {/* Empty State if no groups */}
          {!loadingGroups && groups.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-4 shadow-xs">
              <h2 className="font-display text-xl font-bold text-slate-900">
                Aucun groupe de dépenses actif
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Créez votre premier groupe pour suivre vos dépenses de colocation
                ou de voyage étudiant et calculer les remboursements optimaux.
              </p>
              <button
                type="button"
                onClick={() => setShowGroupModal(true)}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800"
              >
                <Plus className="w-4 h-4" />
                <span>{t.newGroup}</span>
              </button>
            </div>
          )}

          {/* Loading Skeleton */}
          {activeGroup && loadingDetail && !groupDetail && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-24 bg-white border border-slate-200 rounded-xl animate-pulse"
                  />
                ))}
              </div>
              <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          )}

          {/* Active Group Workspace */}
          {activeGroup && groupDetail && (
            <>
              {/* Group Subheader + Quick Controls */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-extrabold text-slate-900">
                    {groupDetail.group.name}
                  </h1>
                  <p className="text-sm text-slate-500 mt-0.5">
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
                    onClick={() => setLocale((l) => (l === 'fr' ? 'ar' : 'fr'))}
                    className="md:hidden px-3 py-1.5 text-xs font-medium bg-white border border-slate-300 rounded-lg text-slate-700"
                  >
                    {locale === 'fr' ? 'العربية' : 'FR'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSettlementDraft({ open: true, transfer: null })
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>
                      {locale === 'fr'
                        ? 'Enregistrer un règlement'
                        : 'تسجيل تسوية'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Mobile segmented tab strip */}
              <div className="lg:hidden flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
                {navItems.map(([tabKey, label]) => (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setActiveTab(tabKey)}
                    className={`flex-1 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                      activeTab === tabKey
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {/* TAB 1: OVERVIEW */}
              {activeTab === 'overview' && (
                <motion.div
                  key="tab-overview"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-6"
                >
                  {/* 4-column KPI strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1 shadow-xs">
                      <span className="text-xs text-slate-500">
                        {t.totalSpent}
                      </span>
                      <div className="font-mono-num text-xl font-bold text-slate-900">
                        {formatMoney(totalGroupSpent, 'DZD')}
                      </div>
                      <span className="text-xs text-slate-400">
                        {groupDetail.expenses.length}{' '}
                        {locale === 'fr' ? 'dépenses' : 'مصاريف'}
                      </span>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1 shadow-xs">
                      <span className="text-xs text-slate-500">
                        {t.myBalance}
                      </span>
                      <div
                        className={`font-mono-num text-xl font-bold ${
                          myBalance > 0
                            ? 'text-emerald-700'
                            : myBalance < 0
                              ? 'text-red-700'
                              : 'text-slate-900'
                        }`}
                      >
                        {formatMoney(myBalance, 'DZD', true)}
                      </div>
                      <span className="text-xs text-slate-500">
                        {myBalance > 0
                          ? locale === 'fr'
                            ? 'À recevoir'
                            : 'مستحق لك'
                          : myBalance < 0
                            ? locale === 'fr'
                              ? 'À rembourser'
                              : 'مستحق عليك'
                            : locale === 'fr'
                              ? 'Compte équilibré'
                              : 'متوازن'}
                      </span>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1 shadow-xs">
                      <span className="text-xs text-slate-500">
                        {t.transfersAfter}
                      </span>
                      <div className="font-mono-num text-xl font-bold text-slate-900">
                        {groupDetail.debtSummary.transactionsAfterCount}
                      </div>
                      <span className="text-xs text-slate-500 font-mono-num">
                        {locale === 'fr' ? 'Au lieu de' : 'بدلاً من'}{' '}
                        {groupDetail.debtSummary.transactionsBeforeCount}
                      </span>
                    </div>

                    <div className="bg-white border border-slate-200 rounded-xl p-4 space-y-1 shadow-xs">
                      <span className="text-xs text-slate-500">
                        {t.transfersSaved}
                      </span>
                      <div className="font-mono-num text-xl font-bold text-teal-700">
                        -{groupDetail.debtSummary.transactionsSaved}
                      </div>
                      <span className="text-xs text-slate-500">
                        {locale === 'fr'
                          ? 'Graphe optimisé'
                          : 'تبسيط الرسم البياني'}
                      </span>
                    </div>
                  </div>

                  {/* Debt Simplification Engine View (with SVG graph) */}
                  <DebtGraphView
                    summary={groupDetail.debtSummary}
                    currentUserId={user.id}
                    locale={locale}
                    onProposeTransfer={(tr) =>
                      setSettlementDraft({ open: true, transfer: tr })
                    }
                  />

                  {/* Category Spending Distribution */}
                  <CategoryBreakdown
                    expenses={groupDetail.expenses}
                    locale={locale}
                  />

                  {/* Member Balance Sheet with divergence bars */}
                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                    <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {t.memberBalances}
                      </h3>
                      <span className="text-xs text-slate-500">
                        {locale === 'fr'
                          ? 'Calcul exact en centimes DZD'
                          : 'حساب دقيق بالسنتيم'}
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                          <tr>
                            <th className="text-start font-medium px-5 py-3">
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
                            <th className="text-end font-medium px-5 py-3">
                              {t.balance}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {groupDetail.debtSummary.balances.map((b) => {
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
                                className="hover:bg-slate-50/80 transition-colors"
                              >
                                <td className="px-5 py-3.5">
                                  <div className="flex items-center gap-3">
                                    <span className="w-8 h-8 rounded-md bg-slate-100 text-slate-700 font-display text-xs font-bold flex items-center justify-center shrink-0">
                                      {getInitials(b.fullName)}
                                    </span>
                                    <div>
                                      <div className="font-medium text-slate-900">
                                        {b.fullName}
                                        {b.userId === user.id && (
                                          <span className="text-xs font-normal text-slate-500 ms-1.5">
                                            ({locale === 'fr' ? 'Vous' : 'أنت'})
                                          </span>
                                        )}
                                      </div>
                                      <div className="text-xs text-slate-500">
                                        {b.email}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 text-end font-mono-num text-slate-700">
                                  {formatMoney(b.totalPaidCentimes, 'DZD')}
                                </td>
                                <td className="px-4 py-3.5 text-end font-mono-num text-slate-700">
                                  {formatMoney(b.totalShareCentimes, 'DZD')}
                                </td>
                                <td className="px-4 py-3.5 text-end font-mono-num text-slate-600">
                                  {formatMoney(netSettlement, 'DZD', true)}
                                </td>
                                <td className="px-4 py-3.5 hidden md:table-cell">
                                  <div className="w-32 mx-auto grid grid-cols-2 items-center h-2 bg-slate-100 rounded-full overflow-hidden">
                                    <div className="flex justify-end h-full border-e border-slate-300">
                                      {b.netBalanceCentimes < 0 && (
                                        <div
                                          className="h-full bg-red-500 rounded-s-full"
                                          style={{ width: `${barPct}%` }}
                                        />
                                      )}
                                    </div>
                                    <div className="flex justify-start h-full">
                                      {b.netBalanceCentimes > 0 && (
                                        <div
                                          className="h-full bg-emerald-600 rounded-e-full"
                                          style={{ width: `${barPct}%` }}
                                        />
                                      )}
                                    </div>
                                  </div>
                                </td>
                                <td className="px-5 py-3.5 text-end">
                                  <span
                                    className={`font-mono-num font-semibold ${
                                      b.netBalanceCentimes > 0
                                        ? 'text-emerald-700'
                                        : b.netBalanceCentimes < 0
                                          ? 'text-red-700'
                                          : 'text-slate-600'
                                    }`}
                                  >
                                    {formatMoney(
                                      b.netBalanceCentimes,
                                      'DZD',
                                      true
                                    )}
                                  </span>
                                  <div className="text-[11px] text-slate-500">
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
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </motion.div>
              )}

              {/* TAB 2: EXPENSES */}
              {activeTab === 'expenses' && (
                <motion.div
                  key="tab-expenses"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs"
                >
                  <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="relative flex-1 max-w-sm">
                      <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={expenseSearch}
                        onChange={(e) => setExpenseSearch(e.target.value)}
                        placeholder={
                          locale === 'fr'
                            ? 'Rechercher une dépense ou un payeur…'
                            : 'البحث عن مصروف أو دافع…'
                        }
                        className="w-full ps-9 pe-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                      />
                    </div>

                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
                      <button
                        type="button"
                        onClick={() => setExpenseCategoryFilter('ALL')}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                          expenseCategoryFilter === 'ALL'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {locale === 'fr' ? 'Toutes' : 'الكل'}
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
                          className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                            expenseCategoryFilter === cat
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {EXPENSE_CATEGORY_LABELS[cat][locale]}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredExpenses.length === 0 ? (
                    <div className="p-10 text-center space-y-3">
                      <p className="text-sm text-slate-600">
                        {locale === 'fr'
                          ? 'Aucune dépense ne correspond à vos critères.'
                          : 'لا توجد مصاريف مطابقة.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowExpenseModal(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800"
                      >
                        <Plus className="w-4 h-4" />
                        <span>{t.newExpense}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-200">
                      {filteredExpenses.map((exp) => {
                        const isExpanded = expandedExpenseId === exp.id;
                        const canDelete =
                          currentUserMemberRole === 'OWNER' ||
                          exp.paidByUserId === user.id ||
                          exp.createdByUserId === user.id;

                        return (
                          <div key={exp.id} className="p-5 space-y-3 hover:bg-slate-50/50 transition-colors">
                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                              <div className="min-w-0 space-y-1">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setExpandedExpenseId(
                                      isExpanded ? null : exp.id
                                    )
                                  }
                                  className="text-start font-semibold text-slate-900 hover:text-teal-700 transition-colors"
                                >
                                  {exp.description}
                                </button>
                                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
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
                                    <strong className="font-medium text-slate-700">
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
                                      <span className="font-mono-num text-teal-700">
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
                                  <div className="font-mono-num text-base font-bold text-slate-900">
                                    {formatMoney(exp.amountDzdCentimes, 'DZD')}
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedExpenseId(
                                        isExpanded ? null : exp.id
                                      )
                                    }
                                    className="text-xs text-teal-700 hover:underline"
                                  >
                                    {isExpanded
                                      ? 'Masquer les parts'
                                      : `Voir ${exp.shares.length} parts`}
                                  </button>
                                </div>

                                {canDelete && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteExpense(exp.id)}
                                    aria-label={`Supprimer ${exp.description}`}
                                    className="p-2 text-slate-400 hover:text-red-700 rounded-md transition-colors"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                            </div>

                            {isExpanded && (
                              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3.5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 text-xs">
                                {exp.shares.map((s) => (
                                  <div
                                    key={s.id}
                                    className="flex items-center justify-between px-3 py-2 bg-white border border-slate-200 rounded-md"
                                  >
                                    <span className="text-slate-700 truncate">
                                      {s.userFullName}
                                    </span>
                                    <span className="font-mono-num font-semibold text-slate-900">
                                      {formatMoney(s.shareDzdCentimes, 'DZD')}
                                      {s.percentageBps !== null
                                        ? ` (${(s.percentageBps / 100).toFixed(2)}%)`
                                        : ''}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </motion.div>
              )}

              {/* TAB 3: SETTLEMENTS (STATE MACHINE) */}
              {activeTab === 'settlements' && (
                <motion.div
                  key="tab-settlements"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-4"
                >
                  <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 shadow-xs">
                    <div>
                      <h3 className="font-display text-base font-bold text-slate-900">
                        {locale === 'fr'
                          ? 'Cycle de vie des règlements'
                          : 'دورة حياة التسويات'}
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Machine à états stricte : PROPOSE → CONFIRME (validé par
                        le bénéficiaire) ou ANNULE. Seuls les règlements
                        CONFIRME soldent la dette.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setSettlementDraft({ open: true, transfer: null })
                      }
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-4 h-4" />
                      <span>
                        {locale === 'fr'
                          ? 'Proposer un règlement'
                          : 'اقتراح تسوية'}
                      </span>
                    </button>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                    {groupDetail.settlements.length === 0 ? (
                      <div className="p-10 text-center text-sm text-slate-500">
                        Aucun règlement enregistré dans ce groupe pour
                        l’instant.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-200">
                        {groupDetail.settlements.map((st) => {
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
                            <div
                              key={st.id}
                              className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
                            >
                              <div className="space-y-1">
                                <div className="text-sm font-semibold text-slate-900">
                                  {st.fromUserFullName} → {st.toUserFullName}
                                </div>
                                <div className="text-xs text-slate-500 flex flex-wrap items-center gap-1.5">
                                  <span
                                    className={`font-semibold ${
                                      st.status === 'CONFIRME'
                                        ? 'text-emerald-700'
                                        : st.status === 'PROPOSE'
                                          ? 'text-amber-700'
                                          : 'text-slate-500'
                                    }`}
                                  >
                                    {st.status === 'CONFIRME'
                                      ? 'CONFIRME (Validé)'
                                      : st.status === 'PROPOSE'
                                        ? 'PROPOSE (En attente)'
                                        : 'ANNULE'}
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
                                <span className="font-mono-num text-base font-bold text-slate-900">
                                  {formatMoney(st.amountDzdCentimes, 'DZD')}
                                </span>

                                {canConfirm && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleTransitionSettlement(
                                        st.id,
                                        'CONFIRME'
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 whitespace-nowrap"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Confirmer réception</span>
                                  </button>
                                )}

                                {canCancel && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleTransitionSettlement(
                                        st.id,
                                        'ANNULE'
                                      )
                                    }
                                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 whitespace-nowrap"
                                  >
                                    Annuler
                                  </button>
                                )}
                              </div>
                            </div>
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
                  key="tab-members"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                  className="grid grid-cols-1 lg:grid-cols-12 gap-6"
                >
                  <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                    <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                      <h3 className="font-display text-base font-bold text-slate-900">
                        Membres du groupe ({groupDetail.members.length})
                      </h3>
                      <button
                        type="button"
                        onClick={handleExportCsv}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{t.exportCsv}</span>
                      </button>
                    </div>
                    <ul className="divide-y divide-slate-200">
                      {groupDetail.members.map((m) => {
                        const canRemove =
                          m.role !== 'OWNER' &&
                          (currentUserMemberRole === 'OWNER' ||
                            m.userId === user.id);

                        return (
                          <li
                            key={m.id}
                            className="px-5 py-3.5 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="w-8 h-8 rounded-md bg-slate-100 text-slate-700 font-display text-xs font-bold flex items-center justify-center shrink-0">
                                {getInitials(m.fullName)}
                              </span>
                              <div className="min-w-0">
                                <div className="text-sm font-semibold text-slate-900 truncate">
                                  {m.fullName}
                                </div>
                                <div className="text-xs text-slate-500 truncate">
                                  {m.email} ·{' '}
                                  {m.role === 'OWNER' ? 'Créateur' : 'Membre'}
                                </div>
                              </div>
                            </div>
                            {canRemove && (
                              <button
                                type="button"
                                onClick={() => handleRemoveMember(m.userId)}
                                className="text-xs font-medium text-red-700 hover:underline shrink-0"
                              >
                                Retirer
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>

                  <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 h-fit shadow-xs">
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {t.addMember}
                    </h3>
                    <p className="text-xs text-slate-500">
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
                        className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:border-teal-700"
                      />

                      {memberSuggestions.length > 0 && (
                        <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 overflow-hidden">
                          {memberSuggestions.map((u) => (
                            <button
                              key={u.id}
                              type="button"
                              onClick={() => {
                                setMemberEmailInput(u.email);
                                setMemberSuggestions([]);
                              }}
                              className="w-full text-start px-3 py-2 text-xs hover:bg-slate-50 flex items-center justify-between"
                            >
                              <span className="font-medium text-slate-800">
                                {u.fullName}
                              </span>
                              <span className="text-slate-500">{u.email}</span>
                            </button>
                          ))}
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={addingMember}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-lg hover:bg-teal-800 disabled:opacity-60"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>
                          {addingMember ? 'Ajout…' : 'Ajouter au groupe'}
                        </span>
                      </button>
                    </form>
                  </div>
                </motion.div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Modals */}
      {showGroupModal && (
        <GroupModal
          onClose={() => setShowGroupModal(false)}
          onCreated={(newGroupId) => {
            setShowGroupModal(false);
            void loadGroups(newGroupId);
          }}
        />
      )}

      {showExpenseModal && groupDetail && (
        <ExpenseModal
          groupId={groupDetail.group.id}
          members={groupDetail.members}
          currentUserId={user.id}
          locale={locale}
          onClose={() => setShowExpenseModal(false)}
          onCreated={() => {
            setShowExpenseModal(false);
            void refreshCurrentGroup();
          }}
        />
      )}

      {settlementDraft.open && groupDetail && (
        <SettlementModal
          groupId={groupDetail.group.id}
          members={groupDetail.members}
          initialTransfer={settlementDraft.transfer}
          currentUserId={user.id}
          onClose={() => setSettlementDraft({ open: false, transfer: null })}
          onCreated={() => {
            setSettlementDraft({ open: false, transfer: null });
            setActiveTab('settlements');
            void refreshCurrentGroup();
          }}
        />
      )}
    </div>
  );
}
