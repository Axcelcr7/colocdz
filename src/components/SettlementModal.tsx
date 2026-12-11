import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError, apiClient } from '../services/apiClient.ts';
import type { DebtTransfer, GroupMember, PaymentMethod } from '../types/coloc.ts';
import { formatCentimesPlain } from '../utils/format.ts';

interface SettlementModalProps {
  groupId: number;
  members: GroupMember[];
  initialTransfer?: DebtTransfer | null;
  currentUserId: number;
  onClose: () => void;
  onCreated: () => void;
}

export function SettlementModal({
  groupId,
  members,
  initialTransfer,
  currentUserId,
  onClose,
  onCreated,
}: SettlementModalProps) {
  const defaultFrom =
    initialTransfer?.fromUserId ?? currentUserId;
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
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settlement-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2
              id="settlement-modal-title"
              className="font-display text-lg font-bold text-slate-900"
            >
              Proposer un règlement
            </h2>
            <p className="text-xs text-slate-500">
              Statut initial : PROPOSE · En attente de confirmation du bénéficiaire
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 text-slate-500 hover:text-slate-900 rounded-md"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md"
            >
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">
                Débiteur (qui paie)
              </label>
              <select
                value={fromUserId}
                onChange={(e) => setFromUserId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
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
                Bénéficiaire (qui reçoit)
              </label>
              <select
                value={toUserId}
                onChange={(e) => setToUserId(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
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
              <label className="block text-sm font-medium text-slate-700">
                Montant (DZD)
              </label>
              <input
                type="text"
                inputMode="decimal"
                required
                value={amountDzd}
                onChange={(e) => setAmountDzd(e.target.value)}
                placeholder="0.00"
                className="w-full font-mono-num px-3.5 py-2 text-sm border border-slate-300 rounded-md"
              />
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-700">
                Moyen de paiement
              </label>
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value as PaymentMethod)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md"
              >
                <option value="BARIDIMOB">BaridiMob</option>
                <option value="ESPECES">Espèces</option>
                <option value="CCP">Virement CCP</option>
                <option value="VIREMENT">Virement Bancaire</option>
              </select>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">
              Référence / Note (optionnel)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ex. Réf BaridiMob #88412"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md"
            />
          </div>

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-slate-200">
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
              {submitting ? 'Envoi…' : 'Proposer le règlement'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
