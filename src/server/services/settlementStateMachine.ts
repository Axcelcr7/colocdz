import type { SettlementDetail, SettlementStatus } from '../models/types.ts';

export class IllegalStateTransitionError extends Error {
  readonly statusCode = 409;

  constructor(message: string) {
    super(message);
    this.name = 'IllegalStateTransitionError';
  }
}

export class AuthorizationError extends Error {
  readonly statusCode = 403;

  constructor(message: string) {
    super(message);
    this.name = 'AuthorizationError';
  }
}

const ALLOWED_TRANSITIONS: Record<SettlementStatus, SettlementStatus[]> = {
  PROPOSE: ['CONFIRME', 'ANNULE'],
  CONFIRME: [],
  ANNULE: [],
};

export function isTransitionAllowed(
  from: SettlementStatus,
  to: SettlementStatus
): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

/**
 * Validates both the strict state-machine transition and the actor authorization guard:
 * - Only PROPOSE -> CONFIRME or PROPOSE -> ANNULE are permitted.
 * - CONFIRME requires the actor to be the creditor (toUserId) or group owner.
 * - ANNULE requires the actor to be the debtor (fromUserId), proposer, or group owner.
 */
export function assertSettlementTransition(params: {
  settlement: SettlementDetail;
  targetStatus: SettlementStatus;
  actorUserId: number;
  isGroupOwner: boolean;
}): void {
  const { settlement, targetStatus, actorUserId, isGroupOwner } = params;

  if (!isTransitionAllowed(settlement.status, targetStatus)) {
    throw new IllegalStateTransitionError(
      `Transition interdite : un règlement au statut "${settlement.status}" ne peut pas passer à "${targetStatus}".`
    );
  }

  if (targetStatus === 'CONFIRME') {
    const canConfirm =
      actorUserId === settlement.toUserId || isGroupOwner;
    if (!canConfirm) {
      throw new AuthorizationError(
        'Seul le bénéficiaire du remboursement (ou le créateur du groupe) peut confirmer la réception.'
      );
    }
  }

  if (targetStatus === 'ANNULE') {
    const canCancel =
      actorUserId === settlement.fromUserId ||
      actorUserId === settlement.proposedByUserId ||
      isGroupOwner;
    if (!canCancel) {
      throw new AuthorizationError(
        'Seul l’émetteur, le débiteur ou le créateur du groupe peut annuler cette proposition.'
      );
    }
  }
}
