import { ArrowRight, Calculator, Coins, RefreshCw, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiError, apiClient } from '../services/apiClient.ts';
import type { PublicUser } from '../types/coloc.ts';

interface AuthScreenProps {
  onAuthenticated: (user: PublicUser, token: string) => void;
  isServerWaking: boolean;
}

const DEMO_ACCOUNTS = [
  {
    name: 'Amine Benali',
    email: 'amine@colocdz.dz',
    roleLabel: 'Propriétaire Coloc Bab Ezzouar',
  },
  {
    name: 'Sara Mansouri',
    email: 'sara@colocdz.dz',
    roleLabel: 'Membre colocataire',
  },
  {
    name: 'Karim Boudiaf',
    email: 'karim@colocdz.dz',
    roleLabel: 'Membre colocataire',
  },
  {
    name: 'Yasmine Khelifi',
    email: 'yasmine@colocdz.dz',
    roleLabel: 'Propriétaire Voyage Béjaïa',
  },
];

export function AuthScreen({
  onAuthenticated,
  isServerWaking,
}: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('amine@colocdz.dz');
  const [password, setPassword] = useState('ColocDZ2026!');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res =
        mode === 'login'
          ? await apiClient.login(email, password)
          : await apiClient.register(fullName, email, password);

      apiClient.setToken(res.token);
      onAuthenticated(res.user, res.token);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Impossible de joindre le serveur ColocDZ.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDemoLogin(demoEmail: string) {
    setError(null);
    setEmail(demoEmail);
    setPassword('ColocDZ2026!');
    setMode('login');
    setSubmitting(true);
    try {
      const res = await apiClient.login(demoEmail, 'ColocDZ2026!');
      apiClient.setToken(res.token);
      onAuthenticated(res.user, res.token);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Erreur de connexion au compte de démonstration.'
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between gap-8">
        <span className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
          ColocDZ
        </span>
        <nav className="hidden sm:flex items-center gap-6 text-sm text-slate-600">
          <a
            href="#arithmetique"
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            Arithmétique exacte
          </a>
          <a
            href="#simplification"
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            Graphe de dettes
          </a>
          <a
            href="/docs"
            target="_blank"
            rel="noreferrer"
            className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
          >
            API Docs
          </a>
        </nav>
        <button
          type="button"
          onClick={() => handleDemoLogin('amine@colocdz.dz')}
          disabled={submitting}
          className="px-4 py-2 text-sm font-medium text-white bg-teal-700 rounded-lg hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          Accès démo rapide
        </button>
      </header>

      {isServerWaking && (
        <div className="bg-amber-50 border-b border-amber-200 px-6 py-2.5 text-sm text-amber-900 flex items-center justify-center gap-2">
          <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
          <span>
            Réveil du serveur en cours… Merci de patienter quelques secondes.
          </span>
        </div>
      )}

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
        <section className="lg:col-span-7 flex flex-col justify-between space-y-8">
          <div className="space-y-4">
            <p className="text-xs font-medium text-teal-700">
              Gestion de dépenses partagées · Algérie &amp; Multi-devises
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 text-balance leading-tight">
              Équilibrez vos comptes de colocation en un minimum de virements.
            </h1>
            <p className="text-base text-slate-600 max-w-2xl leading-relaxed">
              ColocDZ suit chaque dépense au centime près, convertit
              automatiquement vos achats en EUR ou USD vers le dinar algérien via
              Frankfurter, et réduit le graphe des dettes pour éviter les
              remboursements inutiles.
            </p>
          </div>

          <div
            id="simplification"
            className="bg-white border border-slate-200 rounded-lg p-6 space-y-5"
          >
            <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900">
                  Exemple concret de simplification de graphe
                </h2>
                <p className="text-sm text-slate-500">
                  Suppression automatique des dettes transitives entre colocataires
                </p>
              </div>
              <span className="font-mono-num text-xs font-medium text-teal-700 whitespace-nowrap">
                -50% de virements
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-2">
                <p className="text-xs font-medium text-slate-500">
                  Avant simplification (dettes directes)
                </p>
                <div className="divide-y divide-slate-100 border border-slate-200 rounded-md text-sm">
                  <div className="px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-700">Amine → Sara</span>
                    <span className="font-mono-num font-medium text-slate-900">
                      500.00 DZD
                    </span>
                  </div>
                  <div className="px-3 py-2 flex items-center justify-between">
                    <span className="text-slate-700">Sara → Karim</span>
                    <span className="font-mono-num font-medium text-slate-900">
                      500.00 DZD
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-teal-700">
                  Après algorithme ColocDZ (optimal)
                </p>
                <div className="border border-teal-200 bg-teal-50/40 rounded-md text-sm">
                  <div className="px-3 py-2 flex items-center justify-between">
                    <span className="font-medium text-slate-900 flex items-center gap-1.5">
                      Amine <ArrowRight className="w-3.5 h-3.5 text-teal-700" /> Karim
                    </span>
                    <span className="font-mono-num font-semibold text-teal-800">
                      500.00 DZD
                    </span>
                  </div>
                </div>
                <p className="text-xs text-slate-500">
                  Sara n’a aucune transaction à effectuer (solde net 0.00 DZD).
                </p>
              </div>
            </div>
          </div>

          <div
            id="arithmetique"
            className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-2"
          >
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 font-medium text-sm">
                <Calculator className="w-4 h-4 text-teal-700 shrink-0" />
                <span>Arithmétique exacte</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Calcul intégral en centimes entiers sans erreur d’arrondi
                flottant.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 font-medium text-sm">
                <Coins className="w-4 h-4 text-teal-700 shrink-0" />
                <span>Frankfurter v2</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Conversion EUR/USD vers DZD au taux du jour avec mise en cache
                SQL.
              </p>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-slate-900 font-medium text-sm">
                <ShieldCheck className="w-4 h-4 text-teal-700 shrink-0" />
                <span>Cycle de règlement</span>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Validation stricte PROPOSE → CONFIRME par le bénéficiaire.
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5 flex flex-col justify-between bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-6">
          <div className="space-y-4">
            <div className="grid grid-cols-2 p-1 bg-slate-100 rounded-lg">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError(null);
                }}
                className={`py-2 text-sm font-medium rounded-md transition-colors ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Connexion
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError(null);
                }}
                className={`py-2 text-sm font-medium rounded-md transition-colors ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Créer un compte
              </button>
            </div>

            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                {mode === 'login'
                  ? 'Accéder à votre espace'
                  : 'Rejoindre ColocDZ'}
              </h2>
              <p className="text-sm text-slate-500 mt-1">
                {mode === 'login'
                  ? 'Connectez-vous pour gérer vos groupes et règlements.'
                  : 'Créez un profil pour lancer votre première colocation.'}
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="p-3 text-sm text-red-800 bg-red-50 border border-red-200 rounded-md"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-fullname"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Nom complet
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    required
                    minLength={2}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ex. Amine Benali"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-email"
                  className="block text-sm font-medium text-slate-700"
                >
                  Adresse email
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nom@estin.dz"
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-password"
                  className="block text-sm font-medium text-slate-700"
                >
                  Mot de passe
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-teal-700 rounded-md hover:bg-teal-800 transition-colors disabled:opacity-60"
              >
                {submitting
                  ? 'Chargement…'
                  : mode === 'login'
                    ? 'Se connecter'
                    : 'Créer le compte'}
              </button>
            </form>
          </div>

          <div className="border-t border-slate-200 pt-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span className="font-medium text-slate-700">
                Comptes de démonstration
              </span>
              <span className="font-mono-num">Mdp: ColocDZ2026!</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  disabled={submitting}
                  onClick={() => handleDemoLogin(acc.email)}
                  className="text-left p-2.5 border border-slate-200 rounded-md hover:border-teal-600 hover:bg-teal-50/40 transition-colors disabled:opacity-60"
                >
                  <div className="text-xs font-semibold text-slate-900 truncate">
                    {acc.name}
                  </div>
                  <div className="text-[11px] text-slate-500 truncate">
                    {acc.roleLabel}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
