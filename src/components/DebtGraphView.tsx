import { ArrowRight, CheckCircle2, Send } from 'lucide-react';
import { useState } from 'react';
import type { DebtSummary, DebtTransfer } from '../types/coloc.ts';
import { formatMoney, UI_TEXT, type Locale } from '../utils/format.ts';

interface DebtGraphViewProps {
  summary: DebtSummary;
  currentUserId: number;
  locale: Locale;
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
}: {
  balances: DebtSummary['balances'];
  edges: DebtTransfer[];
  variant: 'before' | 'after';
}) {
  if (balances.length === 0) return null;

  const width = 520;
  const height = 240;
  const cx = width / 2;
  const cy = height / 2;
  const rx = 185;
  const ry = 82;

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

  const strokeColor = variant === 'after' ? '#0f766e' : '#94a3b8';
  const markerId = `arrow-${variant}`;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="w-full h-auto max-h-[230px] select-none"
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

        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const dist = Math.hypot(dx, dy) || 1;
        const ux = dx / dist;
        const uy = dy / dist;

        const rNode = 22;
        const x1 = from.x + ux * rNode;
        const y1 = from.y + uy * rNode;
        const x2 = to.x - ux * (rNode + 5);
        const y2 = to.y - uy * (rNode + 5);

        // Slight quadratic curve offset so opposing arrows don't overlap
        const curveOffset = variant === 'before' ? 18 : 12;
        const mx = (x1 + x2) / 2 - uy * curveOffset;
        const my = (y1 + y2) / 2 + ux * curveOffset;

        const labelX = (x1 + 2 * mx + x2) / 4;
        const labelY = (y1 + 2 * my + y2) / 4;

        return (
          <g key={`${edge.fromUserId}-${edge.toUserId}-${idx}`}>
            <path
              d={`M ${x1} ${y1} Q ${mx} ${my} ${x2} ${y2}`}
              fill="none"
              stroke={strokeColor}
              strokeWidth={variant === 'after' ? 2 : 1.5}
              strokeDasharray={variant === 'before' ? '4 3' : undefined}
              markerEnd={`url(#${markerId})`}
            />
            <rect
              x={labelX - 34}
              y={labelY - 9}
              width={68}
              height={18}
              rx={4}
              fill="#ffffff"
              stroke={variant === 'after' ? '#99f6e4' : '#e2e8f0'}
              strokeWidth={1}
            />
            <text
              x={labelX}
              y={labelY + 3.5}
              textAnchor="middle"
              fontSize="9.5"
              fontFamily="JetBrains Mono, monospace"
              fontWeight="600"
              fill={variant === 'after' ? '#0f766e' : '#475569'}
            >
              {Math.round(edge.amountDzdCentimes / 100)} DA
            </text>
          </g>
        );
      })}

      {Array.from(nodePositions.entries()).map(([uid, pos]) => {
        const isCreditor = pos.net > 0;
        const isDebtor = pos.net < 0;
        const fill = isCreditor
          ? '#ecfdf5'
          : isDebtor
            ? '#fef2f2'
            : '#f8fafc';
        const stroke = isCreditor
          ? '#10b981'
          : isDebtor
            ? '#ef4444'
            : '#cbd5e1';
        const textColor = isCreditor
          ? '#065f46'
          : isDebtor
            ? '#991b1b'
            : '#334155';

        return (
          <g key={uid}>
            <circle
              cx={pos.x}
              cy={pos.y}
              r={20}
              fill={fill}
              stroke={stroke}
              strokeWidth={1.75}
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
              y={pos.y + 33}
              textAnchor="middle"
              fontSize="10.5"
              fontFamily="DM Sans, sans-serif"
              fontWeight="600"
              fill="#334155"
            >
              {pos.name.split(' ')[0]}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function DebtGraphView({
  summary,
  currentUserId,
  locale,
  onProposeTransfer,
}: DebtGraphViewProps) {
  const [showSvgGraph, setShowSvgGraph] = useState(true);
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
    <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 shadow-xs">
      <div className="p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-slate-900">
            {t.simplifiedPlan}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            {t.beforeVsAfter} ·{' '}
            <span className="font-mono-num font-semibold text-slate-700">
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

        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setShowSvgGraph(true)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              showSvgGraph
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {locale === 'fr' ? 'Graphe + Liste' : 'الرسم + القائمة'}
          </button>
          <button
            type="button"
            onClick={() => setShowSvgGraph(false)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
              !showSvgGraph
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {locale === 'fr' ? 'Liste compacte' : 'قائمة مدمجة'}
          </button>
        </div>
      </div>

      {showSvgGraph && balances.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 bg-slate-50/40">
          <div className="p-4 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 px-1">
              <span className="font-medium text-slate-700">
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
            />
          </div>

          <div className="p-4 space-y-2 bg-teal-50/20">
            <div className="flex items-center justify-between text-xs px-1">
              <span className="font-medium text-teal-800">
                {locale === 'fr'
                  ? 'Graphe simplifié optimal'
                  : 'الرسم المبسط الأمثل'}
              </span>
              <span className="font-mono-num font-semibold text-teal-700">
                {transactionsAfterCount} flèche(s)
              </span>
            </div>
            <SvgTransferGraph
              balances={balances}
              edges={simplifiedTransfers}
              variant="after"
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        {/* Before Simplification */}
        <div className="p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span className="font-medium text-slate-700">
              {locale === 'fr'
                ? 'Dettes directes brutes (avant)'
                : 'الديون المباشرة قبل التبسيط'}
            </span>
            <span className="font-mono-num">
              {transactionsBeforeCount} {locale === 'fr' ? 'liens' : 'روابط'}
            </span>
          </div>

          {directDebtsBefore.length === 0 ? (
            <p className="text-sm text-slate-500 py-3">{t.noDebts}</p>
          ) : (
            <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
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
                ? 'Plan optimisé minimal (après)'
                : 'الخطة المثلى المبسطة'}
            </span>
            <span className="font-mono-num font-semibold text-teal-700">
              {transactionsAfterCount}{' '}
              {locale === 'fr' ? 'virement(s)' : 'تحويلات'}
            </span>
          </div>

          {simplifiedTransfers.length === 0 ? (
            <div className="py-3 flex items-center gap-2 text-sm text-emerald-700 font-medium">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{t.noDebts}</span>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 border border-teal-200 bg-white rounded-lg">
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
                      <div className="text-sm font-semibold text-slate-900 flex items-center gap-2 flex-wrap">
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
