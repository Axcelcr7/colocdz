import { ArrowRight, CheckCircle2, Send } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useState } from 'react';
import type { DebtSummary, DebtTransfer } from '../types/coloc.ts';
import { formatMoney, UI_TEXT, type Locale } from '../utils/format.ts';
import { ScrollReveal } from './MotionPrimitives.tsx';

interface DebtGraphViewProps {
  summary: DebtSummary;
  currentUserId: number;
  locale: Locale;
  isDark: boolean;
  onProposeTransfer: (transfer: DebtTransfer) => void;
}

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('');
}

function SvgTransferGraph({
  balances,
  edges,
  variant,
  isDark,
  focusedUserId,
  onFocusUser,
}: {
  balances: DebtSummary['balances'];
  edges: DebtTransfer[];
  variant: 'before' | 'after';
  isDark: boolean;
  focusedUserId: number | null;
  onFocusUser: (uid: number | null) => void;
}) {
  const prefersReducedMotion = useReducedMotion();

  if (balances.length === 0) return null;

  const width = 540;
  const height = 250;
  const cx = width / 2;
  const cy = height / 2;
  const rx = 192;
  const ry = 86;

  const nodePositions = new Map<
    number,
    { x: number; y: number; name: string; net: number }
  >();

  balances.forEach((b, idx) => {
    const angle = (idx / balances.length) * Math.PI * 2 - Math.PI / 2;
    nodePositions.set(b.userId, {
      x: cx + Math.cos(angle) * rx,
      y: cy + Math.sin(angle) * ry,
      name: b.fullName,
      net: b.netBalanceCentimes,
    });
  });

  const strokeColor =
    variant === 'after'
      ? isDark
        ? '#34d399'
        : '#047857'
      : isDark
        ? '#64748b'
        : '#94a3b8';

  const markerId = `arrow-${variant}-${isDark ? 'dark' : 'light'}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto max-h-[245px] select-none"
      role="img"
      aria-label={
        variant === 'after'
          ? 'Graphe simplifié des remboursements'
          : 'Graphe des dettes directes avant simplification'
      }
    >
      <defs>
        <marker
          id={markerId}
          viewBox="0 0 10 10"
          refX="8"
          refY="5"
          markerWidth="6"
          markerHeight="6"
          orient="auto-start-reverse"
        >
          <path d="M 0 1 L 10 5 L 0 9 z" fill={strokeColor} />
        </marker>
      </defs>

      {edges.map((edge, idx) => {
        const from = nodePositions.get(edge.fromUserId);
        const to = nodePositions.get(edge.toUserId);
        if (!from || !to) return null;

        const isEdgeRelated =
          focusedUserId === null ||
          edge.fromUserId === focusedUserId ||
          edge.toUserId === focusedUserId;

        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;

        const rNode = 23;
        const x1 = from.x + ux * rNode;
        const y1 = from.y + uy * rNode;
        const x2 = to.x - ux * (rNode + 5);
        const y2 = to.y - uy * (rNode + 5);

        const curveOffset = variant === 'before' ? 19 : 13;
        const mx = (x1 + x2) / 2 - uy * curveOffset;
        const my = (y1 + y2) / 2 + ux * curveOffset;

        const labelX = (x1 + 2 * mx + x2) / 4;
        const labelY = (y1 + 2 * my + y2) / 4;
        const pathD = `M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`;

        return (
          <g
            key={`${edge.fromUserId}-${edge.toUserId}-${idx}`}
            style={{
              opacity: isEdgeRelated ? 1 : 0.16,
              transition: 'opacity 180ms ease',
            }}
          >
            <motion.path
              initial={prefersReducedMotion ? false : { pathLength: 0, opacity: 0.2 }}
              animate={{ pathLength: 1, opacity: 1 }}
              transition={{
                duration: 0.55,
                delay: idx * 0.06,
                ease: [0.16, 1, 0.3, 1],
              }}
              d={pathD}
              fill="none"
              stroke={strokeColor}
              strokeWidth={variant === 'after' ? 2.4 : 1.5}
              strokeDasharray={variant === 'before' ? '4 3' : undefined}
              markerEnd={`url(#${markerId})`}
            />

            {/* Traveling luminous transfer pulse on optimal plan edges */}
            {variant === 'after' && !prefersReducedMotion && isEdgeRelated && (
              <circle
                r="3.2"
                fill={isDark ? '#6ee7b7' : '#10b981'}
                opacity="0.9"
              >
                <animateMotion
                  dur={`${2.1 + (idx % 3) * 0.35}s`}
                  repeatCount="indefinite"
                  path={pathD}
                />
              </circle>
            )}

            <rect
              x={labelX - 36}
              y={labelY - 9.5}
              width={72}
              height={19}
              rx={6}
              fill={isDark ? '#0e1715' : '#ffffff'}
              stroke={
                variant === 'after'
                  ? isDark
                    ? '#10b981'
                    : '#6ee7b7'
                  : isDark
                    ? '#334155'
                    : '#e2e8f0'
              }
              strokeWidth={1}
            />
            <text
              x={labelX}
              y={labelY + 3.5}
              textAnchor="middle"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
              fill={
                variant === 'after'
                  ? isDark
                    ? '#6ee7b7'
                    : '#047857'
                  : isDark
                    ? '#cbd5e1'
                    : '#475569'
              }
            >
              {Math.round(edge.amountDzdCentimes / 100)} DA
            </text>
          </g>
        );
      })}

      {Array.from(nodePositions.entries()).map(([uid, pos]) => {
        const isCreditor = pos.net > 0;
        const isDebtor = pos.net < 0;
        const isFocused = focusedUserId === uid;
        const isDimmed = focusedUserId !== null && !isFocused;

        const fill = isCreditor
          ? isDark
            ? '#063326'
            : '#ecfdf5'
          : isDebtor
            ? isDark
              ? '#3b0d19'
              : '#fff1f2'
            : isDark
              ? '#141f1c'
              : '#f8fafc';

        const stroke = isFocused
          ? isDark
            ? '#34d399'
            : '#047857'
          : isCreditor
            ? '#10b981'
            : isDebtor
              ? '#f43f5e'
              : isDark
                ? '#475569'
                : '#cbd5e1';

        const textColor = isCreditor
          ? isDark
            ? '#6ee7b7'
            : '#065f46'
          : isDebtor
            ? isDark
              ? '#fda4af'
              : '#9f1239'
            : isDark
              ? '#e2e8f0'
              : '#334155';

        return (
          <motion.g
            key={uid}
            onMouseEnter={() => onFocusUser(uid)}
            onMouseLeave={() => onFocusUser(null)}
            onClick={() => onFocusUser(isFocused ? null : uid)}
            whileHover={prefersReducedMotion ? undefined : { scale: 1.07 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
            style={{
              cursor: 'pointer',
              opacity: isDimmed ? 0.5 : 1,
              transformOrigin: `${pos.x}px ${pos.y}px`,
            }}
          >
            {isFocused && (
              <circle
                cx={pos.x}
                cy={pos.y}
                r={26}
                fill="none"
                stroke={isDark ? 'rgba(52,211,153,0.45)' : 'rgba(5,150,105,0.3)'}
                strokeWidth={3}
              />
            )}
            <circle
              cx={pos.x}
              cy={pos.y}
              r={21}
              fill={fill}
              stroke={stroke}
              strokeWidth={isFocused ? 2.5 : 2}
            />
            <text
              x={pos.x}
              y={pos.y + 4}
              textAnchor="middle"
              fontSize="11"
              fontFamily="Plus Jakarta Sans, sans-serif"
              fontWeight="700"
              fill={textColor}
            >
              {getInitials(pos.name)}
            </text>
            <text
              x={pos.x}
              y={pos.y + 34}
              textAnchor="middle"
              fontSize="10.5"
              fontFamily="DM Sans, sans-serif"
              fontWeight="600"
              fill={isDark ? '#e2e8f0' : '#1e293b'}
            >
              {pos.name.split(' ')[0]}
            </text>
          </motion.g>
        );
      })}
    </svg>
  );
}

export function DebtGraphView({
  summary,
  currentUserId,
  locale,
  isDark,
  onProposeTransfer,
}: DebtGraphViewProps) {
  const prefersReducedMotion = useReducedMotion();
  const [showSvgGraph, setShowSvgGraph] = useState(true);
  const [focusedUserId, setFocusedUserId] = useState<number | null>(null);
  const t = UI_TEXT[locale];
  const {
    balances,
    directDebtsBefore,
    simplifiedTransfers,
    transactionsBeforeCount,
    transactionsAfterCount,
    transactionsSaved,
    zeroSumInvariantCentimes,
  } = summary;

  return (
    <ScrollReveal>
      <div className="bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/10 rounded-2xl divide-y divide-slate-200 dark:divide-white/10 shadow-xs overflow-hidden">
        <div className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
              {t.simplifiedPlan}
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.beforeVsAfter} ·{' '}
              <span className="font-mono-num font-semibold text-slate-700 dark:text-slate-200">
                {transactionsBeforeCount} → {transactionsAfterCount}
              </span>{' '}
              ({transactionsSaved}{' '}
              {locale === 'fr' ? 'virements évités' : 'تحويلات مختصرة'}) ·{' '}
              {locale === 'fr' ? 'Invariant ∑' : 'المجموع'}:{' '}
              <span className="font-mono-num">
                {formatMoney(zeroSumInvariantCentimes, 'DZD')}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-white/[0.06] border border-slate-200/60 dark:border-white/10 rounded-xl self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setShowSvgGraph(true)}
              className={`relative px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                showSvgGraph
                  ? 'text-slate-900 dark:text-white font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {showSvgGraph && (
                <motion.span
                  layoutId="graph-view-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 bg-white dark:bg-[#162420] rounded-lg shadow-xs"
                />
              )}
              <span className="relative z-10">
                {locale === 'fr' ? 'Graphe + Liste' : 'الرسم + القائمة'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowSvgGraph(false)}
              className={`relative px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                !showSvgGraph
                  ? 'text-slate-900 dark:text-white font-semibold'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {!showSvgGraph && (
                <motion.span
                  layoutId="graph-view-pill"
                  transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  className="absolute inset-0 bg-white dark:bg-[#162420] rounded-lg shadow-xs"
                />
              )}
              <span className="relative z-10">
                {locale === 'fr' ? 'Liste compacte' : 'قائمة مدمجة'}
              </span>
            </button>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {showSvgGraph && balances.length > 0 && (
            <motion.div
              key="svg-graph-panel"
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
              className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-white/10 bg-slate-50/50 dark:bg-[#09110f]"
            >
              <div className="p-4 sm:p-5 space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {locale === 'fr'
                      ? 'Graphe brut des dettes directes'
                      : 'رسم الديون المباشرة'}
                  </span>
                  <span className="font-mono-num">
                    {transactionsBeforeCount} flèche(s)
                  </span>
                </div>
                <SvgTransferGraph
                  balances={balances}
                  edges={directDebtsBefore}
                  variant="before"
                  isDark={isDark}
                  focusedUserId={focusedUserId}
                  onFocusUser={setFocusedUserId}
                />
              </div>

              <div className="p-4 sm:p-5 space-y-2 bg-emerald-50/35 dark:bg-emerald-950/15">
                <div className="flex items-center justify-between text-xs px-1">
                  <span className="font-semibold text-emerald-950 dark:text-emerald-200">
                    {locale === 'fr'
                      ? 'Graphe simplifié optimal'
                      : 'الرسم المبسط الأمثل'}
                  </span>
                  <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-300">
                    {transactionsAfterCount} flèche(s)
                  </span>
                </div>
                <SvgTransferGraph
                  balances={balances}
                  edges={simplifiedTransfers}
                  variant="after"
                  isDark={isDark}
                  focusedUserId={focusedUserId}
                  onFocusUser={setFocusedUserId}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-white/10">
          {/* Before Simplification */}
          <div className="p-5 sm:p-6 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                {locale === 'fr'
                  ? 'Dettes directes brutes (avant)'
                  : 'الديون المباشرة قبل التبسيط'}
              </span>
              <span className="font-mono-num">
                {transactionsBeforeCount} {locale === 'fr' ? 'liens' : 'روابط'}
              </span>
            </div>

            {directDebtsBefore.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-3">
                {t.noDebts}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 dark:divide-white/10 border border-slate-200 dark:border-white/10 rounded-xl overflow-hidden">
                {directDebtsBefore.map((edge, idx) => (
                  <motion.li
                    key={`${edge.fromUserId}-${edge.toUserId}-${idx}`}
                    initial={prefersReducedMotion ? false : { opacity: 0, x: -6 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.2, delay: idx * 0.03 }}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm bg-white dark:bg-[#0a1210] hover:bg-slate-50 dark:hover:bg-white/[0.03] transition-colors"
                  >
                    <span className="text-slate-700 dark:text-slate-200 flex items-center gap-2 min-w-0">
                      <span className="truncate">{edge.fromUserFullName}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="truncate">{edge.toUserFullName}</span>
                    </span>
                    <span className="font-mono-num text-slate-600 dark:text-slate-300 whitespace-nowrap shrink-0">
                      {formatMoney(edge.amountDzdCentimes, 'DZD')}
                    </span>
                  </motion.li>
                ))}
              </ul>
            )}
          </div>

          {/* After Simplification */}
          <div className="p-5 sm:p-6 space-y-3 bg-slate-50/40 dark:bg-[#0a1210]/60">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-emerald-950 dark:text-emerald-200">
                {locale === 'fr'
                  ? 'Plan optimisé minimal (après)'
                  : 'الخطة المثلى المبسطة'}
              </span>
              <span className="font-mono-num font-semibold text-emerald-700 dark:text-emerald-300">
                {transactionsAfterCount}{' '}
                {locale === 'fr' ? 'virement(s)' : 'تحويلات'}
              </span>
            </div>

            {simplifiedTransfers.length === 0 ? (
              <div className="py-3 flex items-center gap-2 text-sm text-emerald-700 dark:text-emerald-400 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{t.noDebts}</span>
              </div>
            ) : (
              <ul className="divide-y divide-slate-200 dark:divide-white/10 border border-emerald-200/90 dark:border-emerald-500/30 bg-white dark:bg-[#0d1815] rounded-xl overflow-hidden shadow-2xs">
                {simplifiedTransfers.map((tr, idx) => {
                  const involvesCurrentUser =
                    tr.fromUserId === currentUserId ||
                    tr.toUserId === currentUserId;

                  return (
                    <motion.li
                      key={`${tr.fromUserId}-${tr.toUserId}`}
                      initial={prefersReducedMotion ? false : { opacity: 0, x: 6 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ duration: 0.22, delay: idx * 0.04 }}
                      className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-emerald-50/40 dark:hover:bg-emerald-500/[0.06] transition-colors"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
                          <span>{tr.fromUserFullName}</span>
                          <ArrowRight className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0" />
                          <span>{tr.toUserFullName}</span>
                        </div>
                        {involvesCurrentUser && (
                          <p className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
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
                        <span className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                          {formatMoney(tr.amountDzdCentimes, 'DZD')}
                        </span>
                        <motion.button
                          type="button"
                          whileHover={prefersReducedMotion ? undefined : { scale: 1.03 }}
                          whileTap={prefersReducedMotion ? undefined : { scale: 0.96 }}
                          onClick={() => onProposeTransfer(tr)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-500/15 border border-emerald-200 dark:border-emerald-500/30 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-500/25 transition-colors whitespace-nowrap"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{t.proposeTransfer}</span>
                        </motion.button>
                      </div>
                    </motion.li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </ScrollReveal>
  );
}
