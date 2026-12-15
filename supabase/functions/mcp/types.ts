// Shared types for the HomeCart MCP server.

export type Item = {
  id: string;
  list_id: string;
  name: string;
  quantity: number;
  unit: string;
  category: string | null;
  purchased: boolean;
  added_by_name: string | null;
  purchased_by_name: string | null;
  purchased_at: string | null;
  updated_at: string;
};

export type ListInfo = { id: string; name: string; household_id: string };

export type HouseholdSummary = {
  id: string;
  name: string;
  role: 'owner' | 'member';
  lists: { id: string; name: string; pending_count: number }[];
};

export type RemovedItem = { id: string; name: string; quantity: number; unit: string };

/**
 * Data access for one signed-in user. Every method runs under that user's RLS; "not found"
 * and "not allowed" are indistinguishable by design (null / empty results).
 */
export interface Repo {
  listHouseholds(): Promise<HouseholdSummary[]>;
  getList(listId: string): Promise<ListInfo | null>;
  listItems(listId: string, opts: { purchased: boolean; limit?: number }): Promise<Item[]>;
  findItemById(itemId: string): Promise<Item | null>;
  /** Pending items whose normalised name matches; `unit` undefined means any unit. */
  findPendingByName(listId: string, name: string, unit: string | undefined): Promise<Item[]>;
  /** Category id for a name (case-insensitive), or null when unknown. */
  resolveCategoryId(name: string): Promise<string | null>;
  addItem(input: { listId: string; name: string; quantity: number; unit: string; categoryId: string | null }): Promise<Item>;
  setQuantity(itemId: string, quantity: number): Promise<Item | null>;
  deleteItem(itemId: string): Promise<RemovedItem | null>;
  /** Mark pending items purchased in one transaction (`itemIds` null = all pending). */
  checkout(listId: string, itemIds: string[] | null): Promise<Item[]>;
}

export type NotifyEvent = 'item_added' | 'item_purchased';

export type NotifyInfo = { householdId: string; listId: string; listName: string; itemName: string };

export type ToolContext = {
  userId: string;
  repo: Repo;
  /** Sends the same push the app would. Callers must treat failure as non-fatal. */
  notify: (event: NotifyEvent, info: NotifyInfo) => Promise<void>;
  log: (message: string, fields?: Record<string, string | number>) => void;
};

export type ToolResult = { structured: Record<string, unknown>; text: string };
