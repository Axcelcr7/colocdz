import type { ExpenseCategory, GroupCategory, PaymentMethod, SupportedCurrency } from '../types/coloc.ts';

export type Locale = 'fr' | 'ar';

export function formatCentimesPlain(centimes: number): string {
  const sign = centimes < 0 ? '-' : '';
  const abs = Math.abs(Math.trunc(centimes));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  return `${sign}${whole}.${frac}`;
}

export function formatMoney(
  centimes: number,
  currency: SupportedCurrency | string = 'DZD',
  showPlus = false
): string {
  const sign = centimes < 0 ? '-' : showPlus && centimes > 0 ? '+' : '';
  const abs = Math.abs(Math.trunc(centimes));
  const whole = Math.floor(abs / 100);
  const frac = String(abs % 100).padStart(2, '0');
  const formattedWhole = whole
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return `${sign}${formattedWhole}.${frac} ${currency}`;
}

export function parseDecimalToCentimesClient(input: string): number | null {
  const normalized = input.trim().replace(/\s+/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(normalized)) return null;
  const [whole, frac = ''] = normalized.split('.');
  const w = Number.parseInt(whole, 10);
  const f = Number.parseInt(frac.padEnd(2, '0'), 10);
  const total = w * 100 + f;
  return Number.isSafeInteger(total) ? total : null;
}

export const EXPENSE_CATEGORY_LABELS: Record<
  ExpenseCategory,
  { fr: string; ar: string }
> = {
  LOYER: { fr: 'Loyer & Charges', ar: 'الإيجار والتكاليف' },
  COURSES: { fr: 'Courses', ar: 'المشتريات' },
  FACTURES: { fr: 'Factures & Internet', ar: 'الفواتير والإنترنت' },
  TRANSPORT: { fr: 'Transport', ar: 'النقل' },
  RESTAURATION: { fr: 'Restauration', ar: 'الإطعام' },
  AUTRE: { fr: 'Autre', ar: 'أخرى' },
};

export const GROUP_CATEGORY_LABELS: Record<
  GroupCategory,
  { fr: string; ar: string }
> = {
  COLOCATION: { fr: 'Colocation', ar: 'سكن مشترك' },
  VOYAGE: { fr: 'Voyage', ar: 'رحلة' },
  EVENEMENT: { fr: 'Événement', ar: 'حدث' },
  PROJET: { fr: 'Projet', ar: 'مشروع' },
};

export const PAYMENT_METHOD_LABELS: Record<
  PaymentMethod,
  { fr: string; ar: string }
> = {
  BARIDIMOB: { fr: 'BaridiMob', ar: 'بريدي موب' },
  ESPECES: { fr: 'Espèces', ar: 'نقداً' },
  CCP: { fr: 'Virement CCP', ar: 'حوالة بريدية CCP' },
  VIREMENT: { fr: 'Virement Bancaire', ar: 'تحويل بنكي' },
};

export const UI_TEXT = {
  fr: {
    overview: "Vue d'ensemble",
    expenses: 'Dépenses',
    settlements: 'Règlements',
    members: 'Membres',
    newExpense: 'Nouvelle dépense',
    newGroup: 'Nouveau groupe',
    logout: 'Déconnexion',
    myGroups: 'Mes groupes',
    totalSpent: 'Total du groupe',
    myBalance: 'Mon solde net',
    transfersAfter: 'Virements optimisés',
    transfersSaved: 'Virements économisés',
    memberBalances: 'Tableau d’équilibre des membres',
    paid: 'Payé',
    share: 'Part due',
    settledNet: 'Règlements nets',
    balance: 'Solde net',
    simplifiedPlan: 'Plan de remboursement simplifié',
    beforeVsAfter: 'Comparaison avant / après simplification',
    proposeTransfer: 'Proposer ce virement',
    noDebts: 'Tous les comptes sont équilibrés à 0.00 DZD.',
    loadingServer: 'Réveil du serveur en cours… Merci de patienter quelques secondes.',
    addMember: 'Ajouter un membre',
    exportCsv: 'Exporter CSV',
    apiDocs: 'Documentation API (/docs)',
  },
  ar: {
    overview: 'نظرة عامة',
    expenses: 'المصاريف',
    settlements: 'التسويات',
    members: 'الأعضاء',
    newExpense: 'مصروف جديد',
    newGroup: 'مجموعة جديدة',
    logout: 'تسجيل الخروج',
    myGroups: 'مجموعاتي',
    totalSpent: 'إجمالي المجموعة',
    myBalance: 'رصيدي الصافي',
    transfersAfter: 'التحويلات المبسطة',
    transfersSaved: 'تحويلات تم اختصارها',
    memberBalances: 'جدول توازن الأعضاء',
    paid: 'المدفوع',
    share: 'الحصة المستحقة',
    settledNet: 'صافي التسويات',
    balance: 'الرصيد الصافي',
    simplifiedPlan: 'خطة التسديد المبسطة',
    beforeVsAfter: 'مقارنة قبل / بعد التبسيط',
    proposeTransfer: 'اقتراح هذا التحويل',
    noDebts: 'جميع الحسابات متوازنة عند 0.00 دج.',
    loadingServer: 'جاري تشغيل الخادم… يرجى الانتظار بضع ثوانٍ.',
    addMember: 'إضافة عضو',
    exportCsv: 'تصدير CSV',
    apiDocs: 'توثيق API (/docs)',
  },
} as const;
