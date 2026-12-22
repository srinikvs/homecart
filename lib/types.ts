export type HouseholdRole = 'owner' | 'member';

/** invite_code is deliberately absent: only owners can read it (via get_household_invite_code). */
export type Household = {
  id: string;
  name: string;
  created_by: string;
  created_at: string;
  timezone: string;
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
  quantity: number;
  unit: string;
  category_id: string | null;
  checked: boolean;
  added_by: string | null;
  purchased_by: string | null;
  purchased_at: string | null;
  /** Absent until the item expiry migration is applied. */
  expires_on?: string | null;
  used_up_at?: string | null;
  created_at: string;
  updated_at: string;
};

export type Profile = { id: string; display_name: string };

export type ReminderRow = {
  id: string;
  household_id: string;
  list_id: string;
  product_name: string;
  quantity: number;
  unit: string;
  category_id: string | null;
  frequency: 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'custom';
  interval_days: number | null;
  start_date: string;
  day_of_week: number | null;
  day_of_month: number | null;
  time_of_day: string;
  enabled: boolean;
  next_run: string | null;
  last_run: string | null;
  created_by: string | null;
};
