import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { SettlementDetail } from '../../src/server/models/types.ts';
import {
  AuthorizationError,
  IllegalStateTransitionError,
  assertSettlementTransition,
} from '../../src/server/services/settlementStateMachine.ts';

function makeSettlement(status: 'PROPOSE' | 'CONFIRME' | 'ANNULE'): SettlementDetail {
  return {
    id: 1,
    groupId: 1,
    fromUserId: 2,
    fromUserFullName: 'Sara',
    toUserId: 1,
    toUserFullName: 'Amine',
    amountDzdCentimes: 50_000,
    status,
    method: 'BARIDIMOB',
    note: '',
    proposedByUserId: 2,
    confirmedByUserId: status === 'CONFIRME' ? 1 : null,
    createdAt: '2026-12-01T00:00:00Z',
    updatedAt: '2026-12-01T00:00:00Z',
  };
}

describe('Settlement strict state machine (settlementStateMachine.ts)', () => {
  it('allows creditor to confirm PROPOSE settlement and debtor to cancel it', () => {
    assert.doesNotThrow(() =>
      assertSettlementTransition({
        settlement: makeSettlement('PROPOSE'),
        targetStatus: 'CONFIRME',
        actorUserId: 1,
        isGroupOwner: false,
      })
    );

    assert.doesNotThrow(() =>
      assertSettlementTransition({
        settlement: makeSettlement('PROPOSE'),
        targetStatus: 'ANNULE',
        actorUserId: 2,
        isGroupOwner: false,
      })
    );
  });

  it('forbids debtor from confirming their own payment (403)', () => {
    assert.throws(
      () =>
        assertSettlementTransition({
          settlement: makeSettlement('PROPOSE'),
          targetStatus: 'CONFIRME',
          actorUserId: 2,
          isGroupOwner: false,
        }),
      AuthorizationError
    );
  });

  it('forbids illegal transitions out of terminal states CONFIRME and ANNULE (409)', () => {
    assert.throws(
      () =>
        assertSettlementTransition({
          settlement: makeSettlement('CONFIRME'),
          targetStatus: 'ANNULE',
          actorUserId: 1,
          isGroupOwner: true,
        }),
      IllegalStateTransitionError
    );

    assert.throws(
      () =>
        assertSettlementTransition({
          settlement: makeSettlement('ANNULE'),
          targetStatus: 'CONFIRME',
          actorUserId: 1,
          isGroupOwner: true,
        }),
      IllegalStateTransitionError
    );
  });
});
