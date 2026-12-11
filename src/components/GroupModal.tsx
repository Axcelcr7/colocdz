import { X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError, apiClient } from '../services/apiClient.ts';
import type { GroupCategory } from '../types/coloc.ts';

interface GroupModalProps {
  onClose: () => void;
  onCreated: (groupId: number) => void;
}

export function GroupModal({ onClose, onCreated }: GroupModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<GroupCategory>('COLOCATION');
  const [emailsInput, setEmailsInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const memberEmails = emailsInput
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0);

      const res = await apiClient.createGroup({
        name,
        description,
        category,
        memberEmails,
      });
      onCreated(res.group.id);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Impossible de créer le groupe.'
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
      aria-labelledby="group-modal-title"
    >
      <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h2
            id="group-modal-title"
            className="font-display text-lg font-bold text-slate-900"
          >
            Créer un groupe de dépenses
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

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div
              role="alert"
              className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md"
            >
              {error}
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">
              Nom du groupe
            </label>
            <input
              type="text"
              required
              minLength={2}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex. Coloc Hydra ou Roadtrip Kabylie"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">
              Type de groupe
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as GroupCategory)}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
            >
              <option value="COLOCATION">Colocation</option>
              <option value="VOYAGE">Voyage étudiant</option>
              <option value="EVENEMENT">Événement / Sortie</option>
              <option value="PROJET">Projet / Club</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">
              Description (optionnel)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ex. Dépenses mensuelles du semestre"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
            />
          </div>

          <div className="space-y-1.5">
            <label className="block text-sm font-medium text-slate-700">
              Inviter des membres par email (optionnel)
            </label>
            <input
              type="text"
              value={emailsInput}
              onChange={(e) => setEmailsInput(e.target.value)}
              placeholder="sara@colocdz.dz, karim@colocdz.dz"
              className="w-full px-3.5 py-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:border-teal-700"
            />
            <p className="text-xs text-slate-500">
              Séparez plusieurs adresses par une virgule.
            </p>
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
              {submitting ? 'Création…' : 'Créer le groupe'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
