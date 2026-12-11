import { Router, type Response } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.ts';
import {
  SUPPORTED_CURRENCIES,
  type SupportedCurrency,
} from '../models/types.ts';
import {
  ExchangeRateRepository,
  ExpenseRepository,
  GroupRepository,
  SettlementRepository,
  UserRepository,
} from '../repositories/index.ts';
import {
  hashPassword,
  signAuthToken,
  verifyPassword,
} from '../services/authService.ts';
import { computeDebtSimplification } from '../services/debtSimplifier.ts';
import { ExchangeRateService } from '../services/exchangeRateService.ts';
import {
  DomainValidationError,
  convertToDzdCentimes,
  parseDecimalToCentimes,
  splitByPercentagesExact,
  splitEqualExact,
  validateExactSplits,
} from '../services/money.ts';
import {
  AuthorizationError,
  IllegalStateTransitionError,
  assertSettlementTransition,
} from '../services/settlementStateMachine.ts';

const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Nom complet requis (min 2 caractères)').max(80),
  email: z.string().trim().email('Adresse email invalide').max(120),
  password: z
    .string()
    .min(8, 'Mot de passe requis (minimum 8 caractères)')
    .max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email('Email invalide'),
  password: z.string().min(1, 'Mot de passe requis'),
});

const createGroupSchema = z.object({
  name: z.string().trim().min(2, 'Nom du groupe requis').max(100),
  description: z.string().trim().max(300).optional().default(''),
  category: z.enum(['COLOCATION', 'VOYAGE', 'EVENEMENT', 'PROJET']).default('COLOCATION'),
  memberEmails: z.array(z.string().trim().email()).optional().default([]),
});

const addMemberSchema = z.object({
  email: z.string().trim().email('Adresse email invalide'),
});

const createExpenseSchema = z.object({
  description: z.string().trim().min(2, 'Description requise').max(140),
  category: z
    .enum(['LOYER', 'COURSES', 'FACTURES', 'TRANSPORT', 'RESTAURATION', 'AUTRE'])
    .default('AUTRE'),
  paidByUserId: z.number().int().positive(),
  originalCurrency: z.enum(SUPPORTED_CURRENCIES).default('DZD'),
  originalAmount: z.union([z.string(), z.number()]),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Format date YYYY-MM-DD requis'),
  splitMode: z.enum(['EQUAL', 'EXACT', 'PERCENTAGE']),
  participantUserIds: z.array(z.number().int().positive()).optional(),
  exactShares: z
    .array(
      z.object({
        userId: z.number().int().positive(),
        amountDzd: z.union([z.string(), z.number()]),
      })
    )
    .optional(),
  percentageShares: z
    .array(
      z.object({
        userId: z.number().int().positive(),
        percentage: z.union([z.string(), z.number()]),
      })
    )
    .optional(),
});

const createSettlementSchema = z.object({
  fromUserId: z.number().int().positive(),
  toUserId: z.number().int().positive(),
  amountDzd: z.union([z.string(), z.number()]),
  method: z.enum(['ESPECES', 'BARIDIMOB', 'CCP', 'VIREMENT']).default('BARIDIMOB'),
  note: z.string().trim().max(240).optional().default(''),
});

const transitionSettlementSchema = z.object({
  status: z.enum(['CONFIRME', 'ANNULE']),
});

function parseIdParam(raw: string | string[] | undefined): number | null {
  if (typeof raw !== 'string' || !/^\d+$/.test(raw)) return null;
  const num = Number.parseInt(raw, 10);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

function handleDomainError(res: Response, err: unknown): void {
  if (err instanceof DomainValidationError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  if (err instanceof IllegalStateTransitionError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  if (err instanceof AuthorizationError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }
  console.error('Unhandled API error:', err);
  res.status(500).json({ error: 'Erreur interne du serveur.' });
}

export function createApiRouter(
  db: DatabaseSync,
  customRateService?: ExchangeRateService
): Router {
  const router = Router();
  const userRepo = new UserRepository(db);
  const groupRepo = new GroupRepository(db);
  const expenseRepo = new ExpenseRepository(db);
  const settlementRepo = new SettlementRepository(db);
  const rateRepo = new ExchangeRateRepository(db);
  const rateService = customRateService ?? new ExchangeRateService(rateRepo);

  // --- Auth Routes ---

  router.post('/auth/register', async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: parsed.error.issues[0]?.message ?? 'Données invalides.',
      });
      return;
    }

    const existing = userRepo.findByEmail(parsed.data.email);
    if (existing) {
      res.status(409).json({
        error: 'Un compte existe déjà avec cette adresse email.',
      });
      return;
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const user = userRepo.create({
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      passwordHash,
      role: 'USER',
    });

    const token = await signAuthToken(user);
    res.status(201).json({ user, token });
  });

  router.post('/auth/login', async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: parsed.error.issues[0]?.message ?? 'Identifiants invalides.',
      });
      return;
    }

    const user = userRepo.findByEmail(parsed.data.email);
    if (!user) {
      res.status(401).json({ error: 'Email ou mot de passe incorrect.' });
      return;
    }

    const valid = await verifyPassword(parsed.data.password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: 'Email ou mot de passe incorrect.' });
      return;
    }

    const publicUser = {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
    };
    const token = await signAuthToken(publicUser);
    res.status(200).json({ user: publicUser, token });
  });

  router.get('/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const user = userRepo.findById(req.auth!.userId);
    if (!user) {
      res.status(404).json({ error: 'Utilisateur introuvable.' });
      return;
    }
    res.status(200).json({ user });
  });

  router.get('/users/search', requireAuth, (req: AuthenticatedRequest, res) => {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    if (q.trim().length < 2) {
      res.status(200).json({ users: [] });
      return;
    }
    const users = userRepo.searchByQuery(q);
    res.status(200).json({ users });
  });

  // --- Exchange Rates Route (Frankfurter v2 + SQLite cache) ---

  router.get('/rates/convert', requireAuth, async (req, res) => {
    try {
      const fromRaw =
        typeof req.query.from === 'string' ? req.query.from.toUpperCase() : 'EUR';
      if (!SUPPORTED_CURRENCIES.includes(fromRaw as SupportedCurrency)) {
        res.status(422).json({
          error: `Devise non supportée : ${fromRaw}. Devises acceptées : ${SUPPORTED_CURRENCIES.join(', ')}.`,
        });
        return;
      }

      const baseCurrency = fromRaw as SupportedCurrency;
      const forceRefresh = req.query.refresh === 'true';
      const rateInfo = await rateService.getRateToDzd(baseCurrency, forceRefresh);

      let convertedCentimes: number | null = null;
      if (typeof req.query.amount === 'string' && req.query.amount.trim() !== '') {
        const originalCentimes = parseDecimalToCentimes(req.query.amount);
        convertedCentimes = convertToDzdCentimes(
          originalCentimes,
          rateInfo.rateMicros
        );
      }

      res.status(200).json({
        ...rateInfo,
        convertedDzdCentimes: convertedCentimes,
      });
    } catch (err) {
      handleDomainError(res, err);
    }
  });

  // --- Groups Routes ---

  router.get('/groups', requireAuth, (req: AuthenticatedRequest, res) => {
    const groups = groupRepo.findGroupsForUser(req.auth!.userId);
    res.status(200).json({ groups });
  });

  router.post('/groups', requireAuth, (req: AuthenticatedRequest, res) => {
    const parsed = createGroupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({
        error: parsed.error.issues[0]?.message ?? 'Données de groupe invalides.',
      });
      return;
    }

    const memberIds: number[] = [];
    const unknownEmails: string[] = [];
    for (const email of parsed.data.memberEmails) {
      const found = userRepo.findByEmail(email);
      if (found) {
        memberIds.push(found.id);
      } else {
        unknownEmails.push(email);
      }
    }

    if (unknownEmails.length > 0) {
      res.status(404).json({
        error: `Utilisateur(s) introuvable(s) : ${unknownEmails.join(', ')}. Ils doivent d'abord créer un compte.`,
      });
      return;
    }

    const group = groupRepo.createGroupWithOwner({
      name: parsed.data.name,
      description: parsed.data.description,
      category: parsed.data.category,
      ownerUserId: req.auth!.userId,
      memberIds,
    });

    res.status(201).json({ group });
  });

  router.get('/groups/:groupId', requireAuth, (req: AuthenticatedRequest, res) => {
    const groupId = parseIdParam(req.params.groupId);
    if (!groupId) {
      res.status(400).json({ error: 'Identifiant de groupe invalide.' });
      return;
    }

    const group = groupRepo.findById(groupId);
    if (!group) {
      res.status(404).json({ error: 'Groupe introuvable.' });
      return;
    }

    if (!groupRepo.isMember(groupId, req.auth!.userId)) {
      res.status(403).json({
        error: 'Accès refusé : vous n’êtes pas membre de ce groupe.',
      });
      return;
    }

    const members = groupRepo.getMembers(groupId);
    const expenses = expenseRepo.findByGroupId(groupId);
    const settlements = settlementRepo.findByGroupId(groupId);
    const debtSummary = computeDebtSimplification(members, expenses, settlements);

    res.status(200).json({
      group,
      members,
      expenses,
      settlements,
      debtSummary,
    });
  });

  router.delete('/groups/:groupId', requireAuth, (req: AuthenticatedRequest, res) => {
    const groupId = parseIdParam(req.params.groupId);
    if (!groupId) {
      res.status(400).json({ error: 'Identifiant de groupe invalide.' });
      return;
    }

    const group = groupRepo.findById(groupId);
    if (!group) {
      res.status(404).json({ error: 'Groupe introuvable.' });
      return;
    }

    const role = groupRepo.getMemberRole(groupId, req.auth!.userId);
    if (role !== 'OWNER') {
      res.status(403).json({
        error: 'Seul le créateur du groupe peut le supprimer.',
      });
      return;
    }

    groupRepo.deleteGroup(groupId);
    res.status(200).json({ deleted: true });
  });

  // --- Members Routes ---

  router.post(
    '/groups/:groupId/members',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const groupId = parseIdParam(req.params.groupId);
      if (!groupId) {
        res.status(400).json({ error: 'Identifiant de groupe invalide.' });
        return;
      }

      const group = groupRepo.findById(groupId);
      if (!group) {
        res.status(404).json({ error: 'Groupe introuvable.' });
        return;
      }

      if (!groupRepo.isMember(groupId, req.auth!.userId)) {
        res.status(403).json({ error: 'Accès refusé à ce groupe.' });
        return;
      }

      const parsed = addMemberSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(422).json({
          error: parsed.error.issues[0]?.message ?? 'Email invalide.',
        });
        return;
      }

      const targetUser = userRepo.findByEmail(parsed.data.email);
      if (!targetUser) {
        res.status(404).json({
          error: `Aucun compte trouvé pour ${parsed.data.email}.`,
        });
        return;
      }

      if (groupRepo.isMember(groupId, targetUser.id)) {
        res.status(409).json({
          error: `${targetUser.fullName} fait déjà partie de ce groupe.`,
        });
        return;
      }

      groupRepo.addMember(groupId, targetUser.id, 'MEMBER');
      const members = groupRepo.getMembers(groupId);
      res.status(201).json({ members });
    }
  );

  router.delete(
    '/groups/:groupId/members/:userId',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const groupId = parseIdParam(req.params.groupId);
      const targetUserId = parseIdParam(req.params.userId);
      if (!groupId || !targetUserId) {
        res.status(400).json({ error: 'Paramètres invalides.' });
        return;
      }

      const group = groupRepo.findById(groupId);
      if (!group) {
        res.status(404).json({ error: 'Groupe introuvable.' });
        return;
      }

      const actorRole = groupRepo.getMemberRole(groupId, req.auth!.userId);
      if (!actorRole) {
        res.status(403).json({ error: 'Accès refusé.' });
        return;
      }

      if (actorRole !== 'OWNER' && req.auth!.userId !== targetUserId) {
        res.status(403).json({
          error: 'Seul le créateur du groupe peut retirer un autre membre.',
        });
        return;
      }

      if (groupRepo.getMemberRole(groupId, targetUserId) === 'OWNER') {
        res.status(409).json({
          error: 'Le créateur du groupe ne peut pas être retiré.',
        });
        return;
      }

      if (expenseRepo.hasUserActivityInGroup(groupId, targetUserId)) {
        res.status(409).json({
          error:
            'Impossible de retirer ce membre car il est impliqué dans des dépenses existantes.',
        });
        return;
      }

      groupRepo.removeMember(groupId, targetUserId);
      res.status(200).json({ members: groupRepo.getMembers(groupId) });
    }
  );

  // --- Expenses Routes ---

  router.post(
    '/groups/:groupId/expenses',
    requireAuth,
    async (req: AuthenticatedRequest, res) => {
      const groupId = parseIdParam(req.params.groupId);
      if (!groupId) {
        res.status(400).json({ error: 'Identifiant de groupe invalide.' });
        return;
      }

      const group = groupRepo.findById(groupId);
      if (!group) {
        res.status(404).json({ error: 'Groupe introuvable.' });
        return;
      }

      if (!groupRepo.isMember(groupId, req.auth!.userId)) {
        res.status(403).json({ error: 'Accès refusé à ce groupe.' });
        return;
      }

      const parsed = createExpenseSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(422).json({
          error: parsed.error.issues[0]?.message ?? 'Données de dépense invalides.',
        });
        return;
      }

      try {
        const data = parsed.data;
        const members = groupRepo.getMembers(groupId);
        const memberIdSet = new Set(members.map((m) => m.userId));

        if (!memberIdSet.has(data.paidByUserId)) {
          throw new DomainValidationError(
            'Le payeur doit être membre du groupe.',
            422
          );
        }

        const originalAmountCentimes = parseDecimalToCentimes(data.originalAmount);
        if (originalAmountCentimes <= 0) {
          throw new DomainValidationError(
            'Le montant doit être strictement supérieur à 0.',
            422
          );
        }

        const rateInfo = await rateService.getRateToDzd(data.originalCurrency);
        const amountDzdCentimes = convertToDzdCentimes(
          originalAmountCentimes,
          rateInfo.rateMicros
        );

        let computedShares: Array<{
          userId: number;
          shareDzdCentimes: number;
          percentageBps?: number | null;
        }>;

        if (data.splitMode === 'EQUAL') {
          const participantIds =
            data.participantUserIds && data.participantUserIds.length > 0
              ? data.participantUserIds
              : members.map((m) => m.userId);

          for (const uid of participantIds) {
            if (!memberIdSet.has(uid)) {
              throw new DomainValidationError(
                'Tous les participants doivent être membres du groupe.',
                422
              );
            }
          }
          computedShares = splitEqualExact(amountDzdCentimes, participantIds);
        } else if (data.splitMode === 'EXACT') {
          if (!data.exactShares || data.exactShares.length === 0) {
            throw new DomainValidationError(
              'Veuillez renseigner les montants exacts pour chaque participant.',
              422
            );
          }
          const exactInputs = data.exactShares.map((s) => {
            if (!memberIdSet.has(s.userId)) {
              throw new DomainValidationError(
                'Participant invalide pour ce groupe.',
                422
              );
            }
            return {
              userId: s.userId,
              shareDzdCentimes: parseDecimalToCentimes(s.amountDzd),
            };
          });
          computedShares = validateExactSplits(amountDzdCentimes, exactInputs);
        } else {
          if (!data.percentageShares || data.percentageShares.length === 0) {
            throw new DomainValidationError(
              'Veuillez renseigner les pourcentages pour chaque participant.',
              422
            );
          }
          const pctInputs = data.percentageShares.map((s) => {
            if (!memberIdSet.has(s.userId)) {
              throw new DomainValidationError(
                'Participant invalide pour ce groupe.',
                422
              );
            }
            return {
              userId: s.userId,
              percentageBps: parseDecimalToCentimes(s.percentage), // 50.00% -> 5000 bps!
            };
          });
          computedShares = splitByPercentagesExact(amountDzdCentimes, pctInputs);
        }

        const expense = expenseRepo.createExpenseWithShares({
          groupId,
          paidByUserId: data.paidByUserId,
          createdByUserId: req.auth!.userId,
          description: data.description,
          category: data.category,
          originalCurrency: data.originalCurrency,
          originalAmountCentimes,
          exchangeRateMicros: rateInfo.rateMicros,
          rateSource: rateInfo.rateSource,
          rateDate: rateInfo.rateDate,
          amountDzdCentimes,
          splitMode: data.splitMode,
          expenseDate: data.expenseDate,
          shares: computedShares,
        });

        res.status(201).json({ expense });
      } catch (err) {
        handleDomainError(res, err);
      }
    }
  );

  router.delete(
    '/groups/:groupId/expenses/:expenseId',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const groupId = parseIdParam(req.params.groupId);
      const expenseId = parseIdParam(req.params.expenseId);
      if (!groupId || !expenseId) {
        res.status(400).json({ error: 'Paramètres invalides.' });
        return;
      }

      if (!groupRepo.isMember(groupId, req.auth!.userId)) {
        res.status(403).json({ error: 'Accès refusé à ce groupe.' });
        return;
      }

      const expense = expenseRepo.findById(expenseId);
      if (!expense || expense.groupId !== groupId) {
        res.status(404).json({ error: 'Dépense introuvable dans ce groupe.' });
        return;
      }

      const memberRole = groupRepo.getMemberRole(groupId, req.auth!.userId);
      const canDelete =
        memberRole === 'OWNER' ||
        expense.createdByUserId === req.auth!.userId ||
        expense.paidByUserId === req.auth!.userId;

      if (!canDelete) {
        res.status(403).json({
          error:
            'Seul le payeur, le créateur de la dépense ou le propriétaire du groupe peut la supprimer.',
        });
        return;
      }

      expenseRepo.deleteById(expenseId);
      res.status(200).json({ deleted: true });
    }
  );

  // --- Settlements Routes (State Machine) ---

  router.post(
    '/groups/:groupId/settlements',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const groupId = parseIdParam(req.params.groupId);
      if (!groupId) {
        res.status(400).json({ error: 'Identifiant de groupe invalide.' });
        return;
      }

      const group = groupRepo.findById(groupId);
      if (!group) {
        res.status(404).json({ error: 'Groupe introuvable.' });
        return;
      }

      if (!groupRepo.isMember(groupId, req.auth!.userId)) {
        res.status(403).json({ error: 'Accès refusé à ce groupe.' });
        return;
      }

      const parsed = createSettlementSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(422).json({
          error: parsed.error.issues[0]?.message ?? 'Données de règlement invalides.',
        });
        return;
      }

      try {
        const data = parsed.data;
        if (data.fromUserId === data.toUserId) {
          throw new DomainValidationError(
            'Le débiteur et le bénéficiaire doivent être deux personnes différentes.',
            422
          );
        }

        if (
          !groupRepo.isMember(groupId, data.fromUserId) ||
          !groupRepo.isMember(groupId, data.toUserId)
        ) {
          throw new DomainValidationError(
            'Les deux utilisateurs doivent être membres du groupe.',
            422
          );
        }

        const amountDzdCentimes = parseDecimalToCentimes(data.amountDzd);
        if (amountDzdCentimes <= 0) {
          throw new DomainValidationError(
            'Le montant du règlement doit être strictement positif.',
            422
          );
        }

        const settlement = settlementRepo.create({
          groupId,
          fromUserId: data.fromUserId,
          toUserId: data.toUserId,
          amountDzdCentimes,
          method: data.method,
          note: data.note,
          proposedByUserId: req.auth!.userId,
        });

        res.status(201).json({ settlement });
      } catch (err) {
        handleDomainError(res, err);
      }
    }
  );

  router.patch(
    '/groups/:groupId/settlements/:settlementId/transition',
    requireAuth,
    (req: AuthenticatedRequest, res) => {
      const groupId = parseIdParam(req.params.groupId);
      const settlementId = parseIdParam(req.params.settlementId);
      if (!groupId || !settlementId) {
        res.status(400).json({ error: 'Paramètres invalides.' });
        return;
      }

      const memberRole = groupRepo.getMemberRole(groupId, req.auth!.userId);
      if (!memberRole) {
        res.status(403).json({ error: 'Accès refusé à ce groupe.' });
        return;
      }

      const settlement = settlementRepo.findById(settlementId);
      if (!settlement || settlement.groupId !== groupId) {
        res.status(404).json({ error: 'Règlement introuvable.' });
        return;
      }

      const parsed = transitionSettlementSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(422).json({
          error: 'Statut cible invalide (CONFIRME ou ANNULE attendu).',
        });
        return;
      }

      try {
        assertSettlementTransition({
          settlement,
          targetStatus: parsed.data.status,
          actorUserId: req.auth!.userId,
          isGroupOwner: memberRole === 'OWNER',
        });

        const updated = settlementRepo.updateStatus({
          settlementId,
          expectedCurrentStatus: settlement.status,
          newStatus: parsed.data.status,
          confirmedByUserId:
            parsed.data.status === 'CONFIRME' ? req.auth!.userId : null,
        });

        if (!updated) {
          res.status(409).json({
            error: 'Conflit de mise à jour : le statut du règlement a déjà changé.',
          });
          return;
        }

        res.status(200).json({ settlement: updated });
      } catch (err) {
        handleDomainError(res, err);
      }
    }
  );

  return router;
}
