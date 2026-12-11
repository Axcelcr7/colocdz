import { motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import type { ExpenseCategory, ExpenseItem } from '../types/coloc.ts';
import {
  EXPENSE_CATEGORY_LABELS,
  formatMoney,
  type Locale,
} from '../utils/format.ts';
import { AnimatedCounter, ScrollReveal } from './MotionPrimitives.tsx';

interface CategoryBreakdownProps {
  expenses: ExpenseItem[];
  locale: Locale;
}

const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  LOYER: '#059669',
  COURSES: '#0284c7',
  FACTURES: '#d97706',
  TRANSPORT: '#475569',
  RESTAURATION: '#e11d48',
  AUTRE: '#94a3b8',
};

export function CategoryBreakdown({
  expenses,
  locale,
}: CategoryBreakdownProps) {
  const prefersReducedMotion = useReducedMotion();
  const [hoveredCategory, setHoveredCategory] =
    useState<ExpenseCategory | null>(null);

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
    <ScrollReveal delay={0.04}>
      <div className="bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/10 rounded-2xl p-5 sm:p-6 space-y-4 shadow-xs">
        <div className="flex items-center justify-between gap-4">
          <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
            {locale === 'fr'
              ? 'Répartition des dépenses par poste'
              : 'توزيع المصاريف حسب الفئة'}
          </h3>
          <span className="font-mono-num text-xs font-medium text-slate-500 dark:text-slate-400">
            <AnimatedCounter value={totalCentimes} kind="money" />
          </span>
        </div>

        {/* Stacked proportion bar */}
        <div
          className="h-3.5 w-full rounded-full overflow-hidden bg-slate-100 dark:bg-white/[0.06] flex gap-0.5 p-0.5"
          role="img"
          aria-label="Barre proportionnelle des dépenses par catégorie"
        >
          {items.map((item, idx) => {
            const isDimmed =
              hoveredCategory !== null && hoveredCategory !== item.category;
            return (
              <motion.div
                key={item.category}
                initial={prefersReducedMotion ? false : { scaleX: 0 }}
                whileInView={{ scaleX: 1, opacity: isDimmed ? 0.3 : 1 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: 0.45,
                  delay: idx * 0.04,
                  ease: [0.16, 1, 0.3, 1],
                }}
                onMouseEnter={() => setHoveredCategory(item.category)}
                onMouseLeave={() => setHoveredCategory(null)}
                className="h-full origin-left first:rounded-s-full last:rounded-e-full transition-opacity cursor-pointer"
                style={{
                  width: `${Math.max(2, (item.amount / totalCentimes) * 100)}%`,
                  backgroundColor: CATEGORY_COLORS[item.category],
                }}
                title={`${EXPENSE_CATEGORY_LABELS[item.category][locale]} : ${formatMoney(item.amount, 'DZD')}`}
              />
            );
          })}
        </div>

        {/* Unboxed clean breakdown grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 pt-1">
          {items.map((item) => {
            const isActive = hoveredCategory === item.category;
            return (
              <motion.div
                key={item.category}
                onMouseEnter={() => setHoveredCategory(item.category)}
                onMouseLeave={() => setHoveredCategory(null)}
                whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                transition={{ duration: 0.14 }}
                className={`space-y-0.5 min-w-0 rounded-xl p-2 -m-2 transition-colors cursor-default ${
                  isActive ? 'bg-slate-100/80 dark:bg-white/[0.06]' : ''
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 truncate">
                  <span
                    className="w-2.5 h-2.5 rounded-xs shrink-0"
                    style={{ backgroundColor: CATEGORY_COLORS[item.category] }}
                    aria-hidden="true"
                  />
                  <span className="truncate">
                    {EXPENSE_CATEGORY_LABELS[item.category][locale]}
                  </span>
                </div>
                <div className="font-mono-num text-sm font-semibold text-slate-900 dark:text-white">
                  {formatMoney(item.amount, 'DZD')}
                </div>
                <div className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                  {item.pct.toFixed(1)}%
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </ScrollReveal>
  );
}
