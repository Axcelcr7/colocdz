import type { ExpenseCategory, ExpenseItem } from '../types/coloc.ts';
import {
  EXPENSE_CATEGORY_LABELS,
  formatMoney,
  type Locale,
} from '../utils/format.ts';

interface CategoryBreakdownProps {
  expenses: ExpenseItem[];
  locale: Locale;
}

const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  LOYER: '#0f766e',
  COURSES: '#0284c7',
  FACTURES: '#d97706',
  TRANSPORT: '#475569',
  RESTAURATION: '#dc2626',
  AUTRE: '#94a3b8',
};

export function CategoryBreakdown({
  expenses,
  locale,
}: CategoryBreakdownProps) {
  const totalCentimes = expenses.reduce(
    (sum, e) => sum + e.amountDzdCentimes,
    0
  );

  if (totalCentimes === 0) return null;

  const totals = new Map<ExpenseCategory, number>();
  for (const exp of expenses) {
    totals.set(
      exp.category,
      (totals.get(exp.category) ?? 0) + exp.amountDzdCentimes
    );
  }

  const items = Array.from(totals.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      pct: Math.round((amount / totalCentimes) * 1000) / 10,
    }))
    .sort((a, b) => b.amount - a.amount);

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4 shadow-xs">
      <div className="flex items-center justify-between gap-4">
        <h3 className="font-display text-base font-bold text-slate-900">
          {locale === 'fr'
            ? 'Répartition des dépenses par poste'
            : 'توزيع المصاريف حسب الفئة'}
        </h3>
        <span className="font-mono-num text-xs text-slate-500">
          {formatMoney(totalCentimes, 'DZD')}
        </span>
      </div>

      {/* Stacked proportion bar */}
      <div
        className="h-2.5 w-full rounded-full overflow-hidden bg-slate-100 flex"
        role="img"
        aria-label="Barre proportionnelle des dépenses par catégorie"
      >
        {items.map((item) => (
          <div
            key={item.category}
            style={{
              width: `${Math.max(2, (item.amount / totalCentimes) * 100)}%`,
              backgroundColor: CATEGORY_COLORS[item.category],
            }}
            title={`${EXPENSE_CATEGORY_LABELS[item.category][locale]} : ${formatMoney(item.amount, 'DZD')}`}
          />
        ))}
      </div>

      {/* Unboxed clean breakdown grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-1">
        {items.map((item) => (
          <div key={item.category} className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-1.5 text-xs text-slate-600 truncate">
              <span
                className="w-2.5 h-2.5 rounded-xs shrink-0"
                style={{ backgroundColor: CATEGORY_COLORS[item.category] }}
                aria-hidden="true"
              />
              <span className="truncate">
                {EXPENSE_CATEGORY_LABELS[item.category][locale]}
              </span>
            </div>
            <div className="font-mono-num text-sm font-semibold text-slate-900">
              {formatMoney(item.amount, 'DZD')}
            </div>
            <div className="font-mono-num text-[11px] text-slate-500">
              {item.pct.toFixed(1)}%
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
