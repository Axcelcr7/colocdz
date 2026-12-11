import {
  ArrowRight,
  Calculator,
  Coins,
  Moon,
  RefreshCw,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'motion/react';
import { useState, type FormEvent } from 'react';
import { ApiError, apiClient } from '../services/apiClient.ts';
import type { PublicUser } from '../types/coloc.ts';
import { LuminousButton, TiltSpotlightCard } from './MotionPrimitives.tsx';

interface AuthScreenProps {
  onAuthenticated: (user: PublicUser, token: string) => void;
  isServerWaking: boolean;
  isDark: boolean;
  onToggleTheme: () => void;
}

const DEMO_ACCOUNTS = [
  {
    initials: 'AB',
    avatarClass:
      'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-500/30',
    name: 'Amine Benali',
    email: 'amine@colocdz.dz',
    roleLabel: 'Propriétaire · Bab Ezzouar',
  },
  {
    initials: 'SM',
    avatarClass:
      'bg-teal-50 dark:bg-teal-500/15 text-teal-800 dark:text-teal-300 border-teal-200 dark:border-teal-500/30',
    name: 'Sara Mansouri',
    email: 'sara@colocdz.dz',
    roleLabel: 'Colocataire · Bab Ezzouar',
  },
  {
    initials: 'KB',
    avatarClass:
      'bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-500/30',
    name: 'Karim Boudiaf',
    email: 'karim@colocdz.dz',
    roleLabel: 'Colocataire · Dépense EUR',
  },
  {
    initials: 'YK',
    avatarClass:
      'bg-sky-50 dark:bg-sky-500/15 text-sky-800 dark:text-sky-300 border-sky-200 dark:border-sky-500/30',
    name: 'Yasmine Khelifi',
    email: 'yasmine@colocdz.dz',
    roleLabel: 'Propriétaire · Voyage Béjaïa',
  },
];

export function AuthScreen({
  onAuthenticated,
  isServerWaking,
  isDark,
  onToggleTheme,
}: AuthScreenProps) {
  const prefersReducedMotion = useReducedMotion();
  const { scrollY } = useScroll();
  const orbY = useTransform(scrollY, [0, 400], [0, 48]);
  const gridY = useTransform(scrollY, [0, 400], [0, 22]);

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [previewOptimized, setPreviewOptimized] = useState(true);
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
    <div className="min-h-screen bg-[#f6f7f5] dark:bg-[#060b0a] text-slate-900 dark:text-slate-100 flex flex-col relative overflow-x-hidden">
      {/* Subtle scroll-parallax ambient top radial light */}
      <motion.div
        aria-hidden="true"
        style={prefersReducedMotion ? undefined : { y: orbY }}
        className="pointer-events-none fixed inset-x-0 top-0 h-[440px] opacity-65 dark:opacity-45"
      >
        <div
          className="w-full h-full"
          style={{
            background:
              'radial-gradient(ellipse 70% 50% at 50% -10%, rgba(16, 185, 129, 0.16), transparent)',
          }}
        />
      </motion.div>

      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-white/85 dark:bg-[#08100e]/85 backdrop-blur-md border-b border-slate-200/80 dark:border-white/10 px-6 py-4 flex items-center justify-between gap-8">
        <a
          href="/"
          className="font-display text-xl font-extrabold tracking-tight text-[#071512] dark:text-white whitespace-nowrap shrink-0 transition-opacity hover:opacity-85"
        >
          ColocDZ
        </a>

        <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-slate-600 dark:text-slate-300">
          <a
            href="#simplification"
            className="hover:text-[#071512] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Simplification
          </a>
          <a
            href="#arithmetique"
            className="hover:text-[#071512] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Arithmétique exacte
          </a>
          <a
            href="/docs"
            target="_blank"
            rel="noreferrer"
            className="hover:text-[#071512] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Documentation API
          </a>
        </nav>

        <LuminousButton
          type="button"
          onClick={() => handleDemoLogin('amine@colocdz.dz')}
          disabled={submitting}
          className="px-4 py-2 text-sm font-semibold text-white bg-gradient-to-b from-emerald-700 to-teal-800 hover:from-emerald-600 hover:to-teal-700 rounded-xl shadow-sm hover:shadow-md transition-all whitespace-nowrap shrink-0 disabled:opacity-60"
        >
          Accès démo rapide
        </LuminousButton>
      </header>

      {isServerWaking && (
        <div className="bg-amber-50 dark:bg-amber-950/60 border-b border-amber-200 dark:border-amber-800/60 px-6 py-2.5 text-sm text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2 relative z-20">
          <RefreshCw className="w-4 h-4 animate-spin shrink-0" />
          <span>
            Réveil du serveur en cours… Merci de patienter quelques secondes.
          </span>
        </div>
      )}

      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-12 gap-7 items-stretch">
        {/* Left Deep Obsidian-Emerald Showcase */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-7 rounded-2xl bg-[#071512] text-slate-100 border border-emerald-950/80 dark:border-white/10 p-7 sm:p-10 flex flex-col justify-between gap-8 relative overflow-hidden shadow-xl"
          style={{
            backgroundImage:
              'radial-gradient(circle at 88% 12%, rgba(16, 185, 129, 0.24), transparent 48%), radial-gradient(circle at 12% 88%, rgba(20, 184, 166, 0.14), transparent 46%)',
          }}
        >
          {/* Subtle parallax architectural grid lines */}
          <motion.div
            aria-hidden="true"
            style={
              prefersReducedMotion
                ? {
                    backgroundImage:
                      'linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)',
                    backgroundSize: '42px 42px',
                  }
                : {
                    y: gridY,
                    backgroundImage:
                      'linear-gradient(to right, rgba(255,255,255,0.6) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.6) 1px, transparent 1px)',
                    backgroundSize: '42px 42px',
                  }
            }
            className="pointer-events-none absolute -inset-6 opacity-[0.06]"
          />

          <div className="space-y-4 relative z-10">
            <motion.p
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.3, delay: 0.05 }}
              className="text-xs font-medium tracking-wide text-emerald-300"
            >
              Gestionnaire de dépenses partagées · Algérie &amp; Multi-devises
            </motion.p>
            <h1 className="font-display text-3xl sm:text-[2.5rem] font-extrabold tracking-tight text-white text-balance leading-[1.12]">
              Équilibrez vos comptes de colocation en un minimum de virements.
            </h1>
            <p className="text-[15px] text-slate-300 max-w-2xl leading-relaxed">
              ColocDZ suit chaque dépense au centime près, convertit vos achats
              en EUR ou USD vers le dinar algérien via Frankfurter, et optimise
              automatiquement le graphe des remboursements.
            </p>
          </div>

          {/* Interactive Debt Simplification Simulator with spring sliding selector */}
          <div
            id="simplification"
            className="relative z-10 rounded-xl bg-white/[0.06] border border-white/12 p-5 space-y-4 backdrop-blur-md shadow-inner"
          >
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3.5">
              <div>
                <h2 className="font-display text-sm font-bold text-white">
                  Démonstrateur du graphe de dettes
                </h2>
                <p className="text-xs text-slate-300 mt-0.5">
                  Suppression des dettes transitives sans aucun écart d’arrondi
                </p>
              </div>
              <div className="flex items-center gap-1 p-1 bg-black/35 rounded-xl border border-white/10">
                <button
                  type="button"
                  onClick={() => setPreviewOptimized(false)}
                  className={`relative px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    !previewOptimized
                      ? 'text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {!previewOptimized && (
                    <motion.span
                      layoutId="sim-mode-pill"
                      transition={{
                        type: 'spring',
                        stiffness: 400,
                        damping: 30,
                      }}
                      className="absolute inset-0 bg-white rounded-lg shadow-xs"
                    />
                  )}
                  <span className="relative z-10">Dettes brutes (2)</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewOptimized(true)}
                  className={`relative px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                    previewOptimized
                      ? 'text-[#05120f] font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {previewOptimized && (
                    <motion.span
                      layoutId="sim-mode-pill"
                      transition={{
                        type: 'spring',
                        stiffness: 400,
                        damping: 30,
                      }}
                      className="absolute inset-0 bg-emerald-400 rounded-lg shadow-xs"
                    />
                  )}
                  <span className="relative z-10">Plan simplifié (1)</span>
                </button>
              </div>
            </div>

            <AnimatePresence mode="wait">
              {!previewOptimized ? (
                <motion.div
                  key="sim-raw"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-2"
                >
                  <div className="px-4 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-between text-sm hover:bg-white/[0.08] transition-colors">
                    <span className="text-slate-200 flex items-center gap-2">
                      Amine{' '}
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />{' '}
                      Sara
                    </span>
                    <span className="font-mono-num font-semibold text-white">
                      500.00 DZD
                    </span>
                  </div>
                  <div className="px-4 py-2.5 rounded-xl bg-white/[0.05] border border-white/10 flex items-center justify-between text-sm hover:bg-white/[0.08] transition-colors">
                    <span className="text-slate-200 flex items-center gap-2">
                      Sara{' '}
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />{' '}
                      Karim
                    </span>
                    <span className="font-mono-num font-semibold text-white">
                      500.00 DZD
                    </span>
                  </div>
                </motion.div>
              ) : (
                <motion.div
                  key="sim-opt"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                  className="space-y-2.5"
                >
                  <div className="px-4 py-3 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-between text-sm hover:bg-emerald-500/20 transition-colors">
                    <span className="font-semibold text-white flex items-center gap-2">
                      Amine{' '}
                      <ArrowRight className="w-4 h-4 text-emerald-300" />{' '}
                      Karim
                    </span>
                    <span className="font-mono-num font-bold text-emerald-200">
                      500.00 DZD
                    </span>
                  </div>
                  <p className="text-xs text-slate-300">
                    Résultat : 50 % de virements en moins. Sara reste à{' '}
                    <span className="font-mono-num text-emerald-200">
                      0.00 DZD
                    </span>
                    .
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <div
            id="arithmetique"
            className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-4"
          >
            {[
              {
                icon: Calculator,
                title: 'Centimes exacts',
                desc: 'Division entière et méthode Hamilton sans perte de centime.',
              },
              {
                icon: Coins,
                title: 'Frankfurter v2',
                desc: 'Taux EUR/USD → DZD du jour mis en cache SQL avec fallback.',
              },
              {
                icon: ShieldCheck,
                title: 'États stricts',
                desc: 'Validation PROPOSE → CONFIRME réservée au bénéficiaire.',
              },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 10 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{
                    duration: 0.28,
                    delay: idx * 0.06,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  whileHover={prefersReducedMotion ? undefined : { y: -2 }}
                  className="rounded-xl bg-white/[0.04] border border-white/10 p-4 space-y-1.5 hover:bg-white/[0.08] hover:border-emerald-400/25 transition-colors"
                >
                  <div className="flex items-center gap-2 text-white font-semibold text-sm">
                    <Icon className="w-4 h-4 text-emerald-300 shrink-0" />
                    <span>{item.title}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {item.desc}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </motion.section>

        {/* Right Elevated Auth Card (Light & Dark Mode native) */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.34, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
          className="lg:col-span-5 flex flex-col justify-between bg-white/95 dark:bg-[#0e1715]/95 backdrop-blur-md border border-slate-200/90 dark:border-white/10 rounded-2xl p-6 sm:p-8 shadow-lg dark:shadow-black/40 space-y-6"
        >
          <div className="space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex-1 grid grid-cols-2 p-1 bg-slate-100 dark:bg-white/[0.06] rounded-xl border border-slate-200/60 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`relative py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    mode === 'login'
                      ? 'text-slate-900 dark:text-white font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {mode === 'login' && (
                    <motion.span
                      layoutId="auth-mode-pill"
                      transition={{
                        type: 'spring',
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="absolute inset-0 bg-white dark:bg-[#162420] rounded-lg shadow-xs"
                    />
                  )}
                  <span className="relative z-10">Connexion</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`relative py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap ${
                    mode === 'register'
                      ? 'text-slate-900 dark:text-white font-semibold'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {mode === 'register' && (
                    <motion.span
                      layoutId="auth-mode-pill"
                      transition={{
                        type: 'spring',
                        stiffness: 420,
                        damping: 32,
                      }}
                      className="absolute inset-0 bg-white dark:bg-[#162420] rounded-lg shadow-xs"
                    />
                  )}
                  <span className="relative z-10">Créer un compte</span>
                </button>
              </div>

              <motion.button
                type="button"
                whileTap={prefersReducedMotion ? undefined : { scale: 0.92 }}
                onClick={onToggleTheme}
                aria-label={
                  isDark ? 'Activer le thème clair' : 'Activer le thème sombre'
                }
                title={isDark ? 'Mode clair' : 'Mode sombre'}
                className="p-2.5 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-white/[0.05] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors shrink-0"
              >
                {isDark ? (
                  <Sun className="w-4 h-4 text-amber-400" />
                ) : (
                  <Moon className="w-4 h-4 text-slate-700" />
                )}
              </motion.button>
            </div>

            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {mode === 'login'
                  ? 'Accéder à votre espace'
                  : 'Rejoindre ColocDZ'}
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
                {mode === 'login'
                  ? 'Connectez-vous pour suivre vos groupes et remboursements.'
                  : 'Créez un profil pour lancer votre première colocation.'}
              </p>
            </div>

            <AnimatePresence>
              {error && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  role="alert"
                  className="p-3 text-sm text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800/70 rounded-xl"
                >
                  {error}
                </motion.div>
              )}
            </AnimatePresence>

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <AnimatePresence initial={false}>
                {mode === 'register' && (
                  <motion.div
                    initial={{ opacity: 0, y: -6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.16 }}
                    className="space-y-1.5"
                  >
                    <label
                      htmlFor="auth-fullname"
                      className="block text-sm font-medium text-slate-700 dark:text-slate-200"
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
                      className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#09100e] text-slate-900 dark:text-white border border-slate-300 dark:border-white/15 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600 dark:focus:border-emerald-400 transition-all"
                    />
                  </motion.div>
                )}
              </AnimatePresence>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-email"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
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
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#09100e] text-slate-900 dark:text-white border border-slate-300 dark:border-white/15 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600 dark:focus:border-emerald-400 transition-all"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-password"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-200"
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
                  className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#09100e] text-slate-900 dark:text-white border border-slate-300 dark:border-white/15 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-600/25 focus:border-emerald-600 dark:focus:border-emerald-400 transition-all"
                />
              </div>

              <LuminousButton
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-gradient-to-b from-emerald-700 to-teal-800 hover:from-emerald-600 hover:to-teal-700 rounded-xl shadow-sm hover:shadow-md transition-all disabled:opacity-60"
              >
                {submitting
                  ? 'Connexion en cours…'
                  : mode === 'login'
                    ? 'Se connecter'
                    : 'Créer le compte'}
              </LuminousButton>
            </form>
          </div>

          <div className="border-t border-slate-200 dark:border-white/10 pt-5 space-y-3">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-700 dark:text-slate-200">
                Connexion directe (comptes démo)
              </span>
              <span className="font-mono-num">Mdp : ColocDZ2026!</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {DEMO_ACCOUNTS.map((acc) => (
                <div key={acc.email} className="group">
                  <TiltSpotlightCard
                    isDark={isDark}
                    className="rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0a1210] hover:border-emerald-600 dark:hover:border-emerald-400/60 hover:shadow-sm transition-colors"
                  >
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleDemoLogin(acc.email)}
                      className="w-full text-left p-2.5 flex items-center gap-2.5 disabled:opacity-60"
                    >
                      <span
                        className={`w-8 h-8 rounded-lg border font-display text-xs font-bold flex items-center justify-center shrink-0 ${acc.avatarClass}`}
                      >
                        {acc.initials}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                          {acc.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {acc.roleLabel}
                        </div>
                      </div>
                    </button>
                  </TiltSpotlightCard>
                </div>
              ))}
            </div>
          </div>
        </motion.section>
      </main>
    </div>
  );
}
