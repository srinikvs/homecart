export type HouseholdRole = 'owner' | 'member';

export type Household = {
  id: string;
  name: string;
  invite_code: string;
  created_by: string;
  created_at: string;
};

export type HouseholdMember = {
  id: string;
  household_id: string;
  user_id: string;
  role: HouseholdRole;
  joined_at: string;
};

export type ShoppingList = {
  id: string;
  household_id: string;
  name: string;
  created_at: string;
};

export type ListItem = {
  id: string;
  list_id: string;
  name: string;
  qty: string;
  checked: boolean;
  added_by: string | null;
  created_at: string;
  updated_at: string;
};