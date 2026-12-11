import { RefreshCw, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiClient } from '../services/apiClient.ts';
import type {
  ExpenseCategory,
  GroupMember,
  RateConvertResponse,
  SplitMode,
  SupportedCurrency,
} from '../types/coloc.ts';
import {
  EXPENSE_CATEGORY_LABELS,
  formatCentimesPlain,
  formatMoney,
  parseDecimalToCentimesClient,
  type Locale,
} from '../utils/format.ts';
import { LuminousButton } from './MotionPrimitives.tsx';

interface ExpenseModalProps {
  groupId: number;
  members: GroupMember[];
  currentUserId: number;
  locale: Locale;
  onClose: () => void;
  onCreated: () => void;
}

const CURRENCIES: SupportedCurrency[] = [
  'DZD',
  'EUR',
  'USD',
  'GBP',
  'CAD',
  'MAD',
  'TND',
];

const inputClass =
  'w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#080f0d] text-slate-900 dark:text-white border border-slate-300 dark:border-white/15 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600 dark:focus:border-emerald-400 transition-all';

export function ExpenseModal({
  groupId,
  members,
  currentUserId,
  locale,
  onClose,
  onCreated,
}: ExpenseModalProps) {
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('COURSES');
  const [paidByUserId, setPaidByUserId] = useState<number>(currentUserId);
  const [currency, setCurrency] = useState<SupportedCurrency>('DZD');
  const [amountInput, setAmountInput] = useState('');
  const [expenseDate, setExpenseDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [splitMode, setSplitMode] = useState<SplitMode>('EQUAL');

  const [selectedParticipants, setSelectedParticipants] = useState<number[]>(
    members.map((m) => m.userId)
  );
  const [exactAmounts, setExactAmounts] = useState<Record<number, string>>(() =>
    Object.fromEntries(members.map((m) => [m.userId, '0.00']))
  );
  const [percentages, setPercentages] = useState<Record<number, string>>(() => {
    const equalPct = (100 / Math.max(1, members.length)).toFixed(2);
    return Object.fromEntries(members.map((m) => [m.userId, equalPct]));
  });

  const [rateInfo, setRateInfo] = useState<RateConvertResponse | null>(null);
  const [rateLoading, setRateLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(async () => {
      if (currency === 'DZD') {
        const c = parseDecimalToCentimesClient(amountInput || '0');
        setRateInfo({
          baseCurrency: 'DZD',
          targetCurrency: 'DZD',
          rateMicros: 1_000_000,
          rateDecimal: 1,
          rateDate: expenseDate,
          rateSource: 'NATIVE',
          convertedDzdCentimes: c,
        });
        return;
      }

      setRateLoading(true);
      try {
        const res = await apiClient.convertRate(
          currency,
          parseDecimalToCentimesClient(amountInput) ? amountInput : undefined
        );
        if (active) setRateInfo(res);
      } catch {
        // Ignore transient preview errors; submit handles strictly
      } finally {
        if (active) setRateLoading(false);
      }
    }, 250);

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [currency, amountInput, expenseDate]);

  const effectiveDzdCentimes =
    currency === 'DZD'
      ? (parseDecimalToCentimesClient(amountInput) ?? 0)
      : (rateInfo?.convertedDzdCentimes ?? 0);

  const exactSumCentimes = members.reduce((sum, m) => {
    const val = parseDecimalToCentimesClient(exactAmounts[m.userId] || '0');
    return sum + (val ?? 0);
  }, 0);

  const percentageSumBps = members.reduce((sum, m) => {
    const val = parseDecimalToCentimesClient(percentages[m.userId] || '0');
    return sum + (val ?? 0);
  }, 0);

  function toggleParticipant(uid: number) {
    setSelectedParticipants((prev) =>
      prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]
    );
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (splitMode === 'EQUAL' && selectedParticipants.length === 0) {
      setError('Sélectionnez au moins un participant.');
      return;
    }

    setSubmitting(true);
    try {
      await apiClient.createExpense(groupId, {
        description,
        category,
        paidByUserId,
        originalCurrency: currency,
        originalAmount: amountInput,
        expenseDate,
        splitMode,
        participantUserIds:
          splitMode === 'EQUAL' ? selectedParticipants : undefined,
        exactShares:
          splitMode === 'EXACT'
            ? members.map((m) => ({
                userId: m.userId,
                amountDzd: exactAmounts[m.userId] || '0',
              }))
            : undefined,
        percentageShares:
          splitMode === 'PERCENTAGE'
            ? members.map((m) => ({
                userId: m.userId,
                percentage: percentages[m.userId] || '0',
              }))
            : undefined,
      });
      onCreated();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible d’enregistrer la dépense.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.16 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/12 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
          <div>
            <h2
              id="expense-modal-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-white"
            >
              {locale === 'fr'
                ? 'Nouvelle dépense partagée'
                : 'إضافة مصروف مشترك'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {locale === 'fr'
                ? 'Conversion automatique vers le DZD et répartition exacte au centime'
                : 'تحويل تلقائي إلى الدينار الجزائري وتوزيع دقيق بالسنتيم'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div
              role="alert"
              className="p-3 text-sm text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/70 rounded-xl"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Description
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex. Courses supermarché ou Facture Fibre"
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Montant et devise
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="0.00"
                  className={`${inputClass} flex-1 font-mono-num`}
                />
                <select
                  value={currency}
                  onChange={(e) =>
                    setCurrency(e.target.value as SupportedCurrency)
                  }
                  className="px-3 py-2.5 text-sm font-mono-num bg-white dark:bg-[#080f0d] text-slate-900 dark:text-white border border-slate-300 dark:border-white/15 rounded-xl focus:outline-none focus:border-emerald-600 dark:focus:border-emerald-400"
                >
                  {CURRENCIES.map((cur) => (
                    <option key={cur} value={cur}>
                      {cur}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Payé par
              </label>
              <select
                value={paidByUserId}
                onChange={(e) => setPaidByUserId(Number(e.target.value))}
                className={inputClass}
              >
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Catégorie
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className={inputClass}
              >
                {(
                  Object.keys(EXPENSE_CATEGORY_LABELS) as ExpenseCategory[]
                ).map((cat) => (
                  <option key={cat} value={cat}>
                    {EXPENSE_CATEGORY_LABELS[cat][locale]}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Date
              </label>
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className={`${inputClass} font-mono-num`}
              />
            </div>
          </div>

          <AnimatePresence>
            {currency !== 'DZD' && (
              <motion.div
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="p-3.5 bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200 dark:border-emerald-500/30 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                  {rateLoading && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
                  <span>
                    Taux Frankfurter (1 {currency} ={' '}
                    <strong className="font-mono-num">
                      {rateInfo ? rateInfo.rateDecimal.toFixed(4) : '…'} DZD
                    </strong>
                    ) · {rateInfo?.rateSource ?? 'Chargement'}
                  </span>
                </div>
                {effectiveDzdCentimes > 0 && (
                  <span className="font-mono-num font-semibold text-emerald-800 dark:text-emerald-300">
                    Équivalent exact : {formatMoney(effectiveDzdCentimes, 'DZD')}
                  </span>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          <div className="space-y-3 border-t border-slate-200 dark:border-white/10 pt-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                Mode de répartition
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-white/[0.06] border border-slate-200/60 dark:border-white/10 rounded-xl">
                {(
                  [
                    ['EQUAL', 'Parts égales'],
                    ['EXACT', 'Montants exacts (DZD)'],
                    ['PERCENTAGE', 'Pourcentages (%)'],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSplitMode(mode)}
                    className={`relative px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      splitMode === mode
                        ? 'text-slate-900 dark:text-white font-semibold'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {splitMode === mode && (
                      <motion.span
                        layoutId="split-mode-pill"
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
            </div>

            {splitMode === 'EQUAL' && (
              <div className="divide-y divide-slate-100 dark:divide-white/10 border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden bg-white dark:bg-[#09110f]">
                {members.map((m, idx) => {
                  const checked = selectedParticipants.includes(m.userId);
                  const activeIndex = selectedParticipants.indexOf(m.userId);
                  const n = selectedParticipants.length;
                  const base =
                    n > 0 ? Math.floor(effectiveDzdCentimes / n) : 0;
                  const rem = n > 0 ? effectiveDzdCentimes % n : 0;
                  const previewShare =
                    checked && activeIndex >= 0
                      ? base + (activeIndex < rem ? 1 : 0)
                      : 0;

                  return (
                    <label
                      key={m.userId}
                      className="px-4 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50 dark:hover:bg-white/[0.04] transition-colors"
                    >
                      <span className="flex items-center gap-2.5 text-sm text-slate-800 dark:text-slate-200">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleParticipant(m.userId)}
                          className="rounded border-slate-300 dark:border-white/20 text-emerald-600 focus:ring-emerald-600"
                        />
                        <span>{m.fullName}</span>
                      </span>
                      <span className="font-mono-num text-xs font-medium text-slate-600 dark:text-slate-300">
                        {formatMoney(previewShare, 'DZD')}
                        {checked &&
                        rem > 0 &&
                        activeIndex < rem &&
                        idx >= 0
                          ? ' (+0.01)'
                          : ''}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            {splitMode === 'EXACT' && (
              <div className="space-y-2">
                <div className="divide-y divide-slate-100 dark:divide-white/10 border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden bg-white dark:bg-[#09110f]">
                  {members.map((m) => (
                    <div
                      key={m.userId}
                      className="px-4 py-2.5 flex items-center justify-between gap-3"
                    >
                      <span className="text-sm text-slate-800 dark:text-slate-200">
                        {m.fullName}
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={exactAmounts[m.userId] ?? '0.00'}
                          onChange={(e) =>
                            setExactAmounts((prev) => ({
                              ...prev,
                              [m.userId]: e.target.value,
                            }))
                          }
                          className="w-32 text-right font-mono-num px-2.5 py-1.5 text-sm bg-white dark:bg-[#080f0d] text-slate-900 dark:text-white border border-slate-300 dark:border-white/15 rounded-lg focus:outline-none focus:border-emerald-600"
                        />
                        <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                          DZD
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="text-slate-500 dark:text-slate-400">
                    Somme saisie :{' '}
                    <strong className="font-mono-num text-slate-700 dark:text-slate-200">
                      {formatCentimesPlain(exactSumCentimes)} DZD
                    </strong>
                  </span>
                  <span
                    className={`font-mono-num font-medium ${
                      exactSumCentimes === effectiveDzdCentimes
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    Reste :{' '}
                    {formatCentimesPlain(
                      effectiveDzdCentimes - exactSumCentimes
                    )}{' '}
                    DZD
                  </span>
                </div>
              </div>
            )}

            {splitMode === 'PERCENTAGE' && (
              <div className="space-y-2">
                <div className="divide-y divide-slate-100 dark:divide-white/10 border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden bg-white dark:bg-[#09110f]">
                  {members.map((m) => (
                    <div
                      key={m.userId}
                      className="px-4 py-2.5 flex items-center justify-between gap-3"
                    >
                      <span className="text-sm text-slate-800 dark:text-slate-200">
                        {m.fullName}
                      </span>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          inputMode="decimal"
                          value={percentages[m.userId] ?? '0'}
                          onChange={(e) =>
                            setPercentages((prev) => ({
                              ...prev,
                              [m.userId]: e.target.value,
                            }))
                          }
                          className="w-24 text-right font-mono-num px-2.5 py-1.5 text-sm bg-white dark:bg-[#080f0d] text-slate-900 dark:text-white border border-slate-300 dark:border-white/15 rounded-lg focus:outline-none focus:border-emerald-600"
                        />
                        <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                          %
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="text-slate-500 dark:text-slate-400">
                    Total requis : 100.00 %
                  </span>
                  <span
                    className={`font-mono-num font-medium ${
                      percentageSumBps === 10_000
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    Total actuel : {(percentageSumBps / 100).toFixed(2)} %
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-200 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-white/[0.06] border border-slate-300 dark:border-white/15 rounded-xl hover:bg-slate-50 dark:hover:bg-white/10 transition-colors"
            >
              Annuler
            </button>
            <LuminousButton
              type="submit"
              disabled={submitting}
              className="px-5 py-2 text-sm font-semibold text-white bg-gradient-to-b from-emerald-700 to-teal-800 hover:from-emerald-600 hover:to-teal-700 rounded-xl shadow-sm transition-all disabled:opacity-60"
            >
              {submitting ? 'Enregistrement…' : 'Enregistrer la dépense'}
            </LuminousButton>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
