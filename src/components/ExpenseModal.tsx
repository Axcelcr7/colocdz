import { RefreshCw, X } from 'lucide-react';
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
        // Ignore transient preview errors; submit will handle strictly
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
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2
            id="expense-modal-title"
            className="font-display text-lg font-bold text-slate-900"
          >
            {locale === 'fr' ? 'Nouvelle dépense partagée' : 'إضافة مصروف مشترك'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-5">
          {error && (
            <div
              role="alert"
              className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2 space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">
                Description
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Ex. Courses supermarché ou Facture Fibre"
                className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">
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
                  className="flex-1 font-mono-num px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
                <select
                  value={currency}
                  onChange={(e) =>
                    setCurrency(e.target.value as SupportedCurrency)
                  }
                  className="px-3 py-2 text-sm font-mono-num bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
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
              <label className="block text-sm font-medium text-slate-700">
                Payé par
              </label>
              <select
                value={paidByUserId}
                onChange={(e) => setPaidByUserId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
              >
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.fullName}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">
                Catégorie
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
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
              <label className="block text-sm font-medium text-slate-700">
                Date
              </label>
              <input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono-num border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
              />
            </div>
          </div>

          {currency !== 'DZD' && (
            <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-md flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 text-slate-700">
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
                <span className="font-mono-num font-semibold text-teal-800">
                  Équivalent exact : {formatMoney(effectiveDzdCentimes, 'DZD')}
                </span>
              )}
            </div>
          )}

          <div className="space-y-3 border-t border-slate-200 pt-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <span className="text-sm font-medium text-slate-700">
                Mode de répartition
              </span>
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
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
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                      splitMode === mode
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {splitMode === 'EQUAL' && (
              <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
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
                      className="px-3.5 py-2.5 flex items-center justify-between gap-3 cursor-pointer hover:bg-slate-50"
                    >
                      <span className="flex items-center gap-2.5 text-sm text-slate-800">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleParticipant(m.userId)}
                          className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                        />
                        <span>{m.fullName}</span>
                      </span>
                      <span className="font-mono-num text-xs text-slate-600">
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
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                  {members.map((m) => (
                    <div
                      key={m.userId}
                      className="px-3.5 py-2 flex items-center justify-between gap-3"
                    >
                      <span className="text-sm text-slate-800">{m.fullName}</span>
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
                          className="w-32 text-right font-mono-num px-2.5 py-1.5 text-sm border border-slate-300 rounded-md"
                        />
                        <span className="text-xs font-mono-num text-slate-500">
                          DZD
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="text-slate-500">
                    Somme saisie :{' '}
                    <strong className="font-mono-num">
                      {formatCentimesPlain(exactSumCentimes)} DZD
                    </strong>
                  </span>
                  <span
                    className={`font-mono-num font-medium ${
                      exactSumCentimes === effectiveDzdCentimes
                        ? 'text-emerald-700'
                        : 'text-red-700'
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
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
                  {members.map((m) => (
                    <div
                      key={m.userId}
                      className="px-3.5 py-2 flex items-center justify-between gap-3"
                    >
                      <span className="text-sm text-slate-800">{m.fullName}</span>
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
                          className="w-24 text-right font-mono-num px-2.5 py-1.5 text-sm border border-slate-300 rounded-md"
                        />
                        <span className="text-xs font-mono-num text-slate-500">
                          %
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="text-slate-500">Total requis : 100.00 %</span>
                  <span
                    className={`font-mono-num font-medium ${
                      percentageSumBps === 10_000
                        ? 'text-emerald-700'
                        : 'text-red-700'
                    }`}
                  >
                    Total actuel : {(percentageSumBps / 100).toFixed(2)} %
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="pt-2 flex items-center justify-end gap-3 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 disabled:opacity-60"
            >
              {submitting ? 'Enregistrement…' : 'Enregistrer la dépense'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
