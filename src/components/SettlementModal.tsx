import { X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, apiClient } from '../services/apiClient.ts';
import type { DebtTransfer, GroupMember, PaymentMethod } from '../types/coloc.ts';
import { formatCentimesPlain } from '../utils/format.ts';
import { LuminousButton } from './MotionPrimitives.tsx';

interface SettlementModalProps {
  groupId: number;
  members: GroupMember[];
  initialTransfer?: DebtTransfer | null;
  currentUserId: number;
  onClose: () => void;
  onCreated: () => void;
}

const inputClass =
  'w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#080f0d] text-slate-900 dark:text-white border border-slate-300 dark:border-white/15 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600 dark:focus:border-emerald-400 transition-all';

export function SettlementModal({
  groupId,
  members,
  initialTransfer,
  currentUserId,
  onClose,
  onCreated,
}: SettlementModalProps) {
  const defaultFrom = initialTransfer?.fromUserId ?? currentUserId;
  const defaultTo =
    initialTransfer?.toUserId ??
    members.find((m) => m.userId !== defaultFrom)?.userId ??
    currentUserId;

  const [fromUserId, setFromUserId] = useState<number>(defaultFrom);
  const [toUserId, setToUserId] = useState<number>(defaultTo);
  const [amountDzd, setAmountDzd] = useState<string>(
    initialTransfer
      ? formatCentimesPlain(initialTransfer.amountDzdCentimes)
      : ''
  );
  const [method, setMethod] = useState<PaymentMethod>('BARIDIMOB');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiClient.createSettlement(groupId, {
        fromUserId,
        toUserId,
        amountDzd,
        method,
        note,
      });
      onCreated();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible d’enregistrer la proposition de règlement.'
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
      aria-labelledby="settlement-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="bg-white dark:bg-[#0e1715] border border-slate-200/90 dark:border-white/12 rounded-2xl shadow-2xl max-w-lg w-full overflow-hidden"
      >
        <div className="px-6 py-4 border-b border-slate-200 dark:border-white/10 flex items-center justify-between">
          <div>
            <h2
              id="settlement-modal-title"
              className="font-display text-lg font-bold text-slate-900 dark:text-white"
            >
              Proposer un règlement
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Statut initial : PROPOSE · En attente de confirmation du bénéficiaire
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 text-sm text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/70 rounded-xl"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Débiteur (qui paie)
              </label>
              <select
                value={fromUserId}
                onChange={(e) => setFromUserId(Number(e.target.value))}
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
                Bénéficiaire (qui reçoit)
              </label>
              <select
                value={toUserId}
                onChange={(e) => setToUserId(Number(e.target.value))}
                className={inputClass}
              >
                {members.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.fullName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Montant (DZD)
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={amountDzd}
                onChange={(e) => setAmountDzd(e.target.value)}
                placeholder="0.00"
                className={`${inputClass} font-mono-num`}
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
                Moyen de paiement
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className={inputClass}
              >
                <option value="BARIDIMOB">BaridiMob</option>
                <option value="ESPECES">Espèces</option>
                <option value="CCP">Virement CCP</option>
                <option value="VIREMENT">Virement Bancaire</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
              Référence / Note (optionnel)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex. Réf BaridiMob #88412"
              className={inputClass}
            />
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
              {submitting ? 'Envoi…' : 'Proposer le règlement'}
            </LuminousButton>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}
