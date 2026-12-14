import assert from 'node:assert/strict';
import test from 'node:test';

import { can } from '../lib/roles.ts';

test('KAN-53 owner decision: a member CAN create and edit lists and items', () => {
  for (const capability of ['createList', 'editList', 'editItems']) {
    assert.equal(can('member', capability), true, capability);
  }
});

test('KAN-53: a member cannot see or generate the invite code, invite, remove members or delete the household', () => {
  for (const capability of [
    'viewInviteCode',
    'generateInvite',
    'removeMembers',
    'deleteHousehold',
    'editHouseholdSettings',
  ]) {
    assert.equal(can('member', capability), false, capability);
  }
});

test('KAN-53: the owner can do everything', () => {
  for (const capability of [
    'createList',
    'editList',
    'editItems',
    'viewInviteCode',
    'generateInvite',
    'removeMembers',
    'deleteHousehold',
    'editHouseholdSettings',
  ]) {
    assert.equal(can('owner', capability), true, capability);
  }
});

test('KAN-53: no role (not a member) has no capabilities', () => {
  assert.equal(can(null, 'createList'), false);
  assert.equal(can(undefined, 'viewInviteCode'), false);
});
