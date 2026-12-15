import type { HouseholdRole } from './types.ts';

/**
 * Role capabilities (KAN-53, owner decision 2026-12-14): members invited by the owner can
 * create and edit lists and items. Invite code/link, inviting, removing members and
 * deleting the household stay owner-only. The same rules are enforced in RLS/RPC.
 */
export type Capability =
  | 'createList'
  | 'editList'
  | 'editItems'
  | 'viewInviteCode'
  | 'generateInvite'
  | 'removeMembers'
  | 'deleteHousehold'
  | 'editHouseholdSettings';

const OWNER_ONLY: readonly Capability[] = [
  'viewInviteCode',
  'generateInvite',
  'removeMembers',
  'deleteHousehold',
  'editHouseholdSettings',
];

export function can(role: HouseholdRole | null | undefined, capability: Capability): boolean {
  if (!role) return false;
  if (role === 'owner') return true;
  return !OWNER_ONLY.includes(capability);
}
