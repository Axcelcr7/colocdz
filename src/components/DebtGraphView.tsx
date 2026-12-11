import { ArrowRight, CheckCircle2, Send } from 'lucide-react';
import type { DebtSummary, DebtTransfer } from '../types/coloc.ts';
import { formatMoney, UI_TEXT, type Locale } from '../utils/format.ts';

interface DebtGraphViewProps {
  summary: DebtSummary;
  currentUserId: number;
  locale: Locale;
  onProposeTransfer: (transfer: DebtTransfer) => void;
}

export function DebtGraphView({
  summary,
  currentUserId,
  locale,
  onProposeTransfer,
}: DebtGraphViewProps) {
  const t = UI_TEXT[locale];
  const {
    directDebtsBefore,
    simplifiedTransfers,
    transactionsBeforeCount,
    transactionsAfterCount,
    transactionsSaved,
    zeroSumInvariantCentimes,
  } = summary;

  return (
    <div className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
      <div className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            {t.simplifiedPlan}
          </h3>
          <p className="text-sm text-slate-500">
            {t.beforeVsAfter} ·{' '}
            <span className="font-mono-num">
              {transactionsBeforeCount} → {transactionsAfterCount}
            </span>{' '}
            ({transactionsSaved} {locale === 'fr' ? 'virements évités' : 'تحويلات مختصرة'})
          </p>
        </div>
        <div className="text-xs text-slate-500 font-mono-num">
          {locale === 'fr' ? 'Somme des soldes' : 'مجموع الأرصدة'}:{' '}
          <span className="font-semibold text-slate-800">
            {formatMoney(zeroSumInvariantCentimes, 'DZD')}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Before Simplification */}
        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium text-slate-700">
              {locale === 'fr'
                ? 'Dettes directes brutes (avant simplification)'
                : 'الديون المباشرة قبل التبسيط'}
            </span>
            <span className="font-mono-num">
              {transactionsBeforeCount}{' '}
              {locale === 'fr' ? 'liens' : 'روابط'}
            </span>
          </div>

          {directDebtsBefore.length === 0 ? (
            <p className="text-sm text-slate-500 py-4">{t.noDebts}</p>
          ) : (
            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-md">
              {directDebtsBefore.map((edge, idx) => (
                <li
                  key={`${edge.fromUserId}-${edge.toUserId}-${idx}`}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm"
                >
                  <span className="text-slate-700 flex items-center gap-2 min-w-0">
                    <span className="truncate">{edge.fromUserFullName}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{edge.toUserFullName}</span>
                  </span>
                  <span className="font-mono-num text-slate-600 whitespace-nowrap shrink-0">
                    {formatMoney(edge.amountDzdCentimes, 'DZD')}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* After Simplification */}
        <div className="p-5 space-y-3 bg-slate-50/40">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-teal-800">
              {locale === 'fr'
                ? 'Plan optimisé minimal (après algorithme)'
                : 'الخطة المثلى المبسطة'}
            </span>
            <span className="font-mono-num font-semibold text-teal-700">
              {transactionsAfterCount}{' '}
              {locale === 'fr' ? 'virement(s)' : 'تحويلات'}
            </span>
          </div>

          {simplifiedTransfers.length === 0 ? (
            <div className="py-4 flex items-center gap-2 text-sm text-emerald-700 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{t.noDebts}</span>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 border border-teal-200 bg-white rounded-md">
              {simplifiedTransfers.map((tr) => {
                const involvesCurrentUser =
                  tr.fromUserId === currentUserId ||
                  tr.toUserId === currentUserId;

                return (
                  <li
                    key={`${tr.fromUserId}-${tr.toUserId}`}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-medium text-slate-900 flex items-center gap-2 flex-wrap">
                        <span>{tr.fromUserFullName}</span>
                        <ArrowRight className="w-4 h-4 text-teal-700 shrink-0" />
                        <span>{tr.toUserFullName}</span>
                      </div>
                      {involvesCurrentUser && (
                        <p className="text-xs text-teal-700">
                          {tr.fromUserId === currentUserId
                            ? locale === 'fr'
                              ? 'Vous devez régler ce montant'
                              : 'يجب عليك تسديد هذا المبلغ'
                            : locale === 'fr'
                              ? 'Vous devez recevoir ce montant'
                              : 'ستستلم هذا المبلغ'}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono-num text-sm font-bold text-slate-900">
                        {formatMoney(tr.amountDzdCentimes, 'DZD')}
                      </span>
                      <button
                        type="button"
                        onClick={() => onProposeTransfer(tr)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 rounded-md hover:bg-teal-100 transition-colors whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>{t.proposeTransfer}</span>
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
