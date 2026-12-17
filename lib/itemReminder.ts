// The reminder attached to a list item, for the Edit item sheet. Reminders hold no item id:
// one belongs to an item when it would add that item again, i.e. same list, name and unit
// (the rule the list and the reminder job use to tell that two entries are the same).
import { normalizeName } from '../supabase/functions/_shared/items.ts';
import {
  buildReminderPayload,
  draftFromReminder,
  emptyReminderDraft,
  keepStoredSchedule,
  type ReminderDraft,
  type ReminderPayload,
} from './reminderForm.ts';
import { todayInZone } from './reminderRows.ts';
import { rowInZone } from './scheduleZone.ts';
import type { ListItem, ReminderRow } from './types.ts';

type ItemIdentity = Pick<ListItem, 'list_id' | 'name' | 'unit'>;
type EditedItem = ItemIdentity & Pick<ListItem, 'quantity' | 'category_id'>;

/** What the Edit item sheet holds for the item itself. */
export type ItemDetails = { name: string; quantity: number; unit: string; categoryId: string | null };

export type ItemReminderForm = { link: ReminderRow | null; remind: boolean; draft: ReminderDraft };

export type ItemReminderAction =
  | { type: 'none' }
  | { type: 'save'; id: string | null; payload: ReminderPayload }
  | { type: 'disable'; ids: string[] };

export type ItemReminderPlan = { error: string; action: null } | { error: null; action: ItemReminderAction };

/** Reminders for an item, enabled ones first, otherwise in the order given (oldest first). */
export function findItemReminders(rows: readonly ReminderRow[], item: ItemIdentity): ReminderRow[] {
  const name = normalizeName(item.name);
  const unit = item.unit.trim().toLowerCase();
  return rows
    .filter((r) => r.list_id === item.list_id && normalizeName(r.product_name) === name && r.unit.trim().toLowerCase() === unit)
    .sort((a, b) => Number(b.enabled) - Number(a.enabled));
}

/** The reminder fields as the sheet opens, on the user's clock. */
export function itemReminderForm(
  rows: readonly ReminderRow[],
  item: ItemIdentity,
  householdZone: string,
  timeZone: string,
  now: Date,
): ItemReminderForm {
  const link = findItemReminders(rows, item)[0] ?? null;
  const draft = link
    ? draftFromReminder(rowInZone(link, householdZone, timeZone, now))
    : emptyReminderDraft(todayInZone(now, timeZone));
  return { link, remind: link?.enabled ?? false, draft };
}

type PlanInput = ItemReminderForm & {
  rows: readonly ReminderRow[];
  /** The item as it was when the sheet opened. */
  item: EditedItem;
  details: ItemDetails;
  /** The reminder fields as they were filled when the sheet opened. */
  loaded: ReminderDraft;
  householdId: string;
  householdZone: string;
  timeZone: string;
  now: Date;
};

const done = (action: ItemReminderAction): ItemReminderPlan => ({ error: null, action });

const SCHEDULE_FIELDS = ['frequency', 'intervalDays', 'startDate', 'dayOfWeek', 'dayOfMonth', 'timeOfDay'] as const;

/** What saving the sheet should do to reminders, or why the reminder fields are not valid. */
export function planItemReminder(input: PlanInput): ItemReminderPlan {
  const { rows, item, details, link, loaded, draft, remind, householdId, householdZone, timeZone, now } = input;

  if (!remind) {
    const ids = findItemReminders(rows, item)
      .filter((r) => r.enabled)
      .map((r) => r.id);
    return done(ids.length ? { type: 'disable', ids } : { type: 'none' });
  }

  const changed = {
    name: details.name !== item.name.trim(),
    quantity: details.quantity !== Number(item.quantity),
    unit: details.unit !== item.unit.trim(),
    categoryId: details.categoryId !== item.category_id,
  };
  const untouched = !Object.values(changed).some(Boolean) && SCHEDULE_FIELDS.every((key) => loaded[key] === draft[key]);
  // Writing an unchanged reminder could rewind a run that happened since the sheet opened.
  if (link?.enabled && untouched) return done({ type: 'none' });

  // A rename may land on a product that already has a reminder: update it, never add a twin.
  const renamed = { list_id: item.list_id, name: details.name, unit: details.unit };
  const target = link ?? findItemReminders(rows, renamed)[0] ?? null;

  // An attached reminder keeps its own amount and category unless they were edited here:
  // the list row's quantity includes earlier merges.
  const source = link
    ? {
        name: changed.name ? details.name : link.product_name,
        quantity: changed.quantity ? details.quantity : Number(link.quantity),
        unit: changed.unit ? details.unit : link.unit,
        categoryId: changed.categoryId ? details.categoryId : link.category_id,
      }
    : details;
  const built = buildReminderPayload(
    {
      ...draft,
      productName: source.name,
      quantity: String(source.quantity),
      unit: source.unit,
      categoryId: source.categoryId,
      listId: item.list_id,
      enabled: true,
    },
    householdId,
    householdZone,
    now,
    timeZone,
  );
  if (built.error !== null) return { error: built.error, action: null };

  const payload = link ? keepStoredSchedule(link, loaded, draft, built.payload) : built.payload;
  return done({ type: 'save', id: target?.id ?? null, payload });
}

type Store = {
  saveReminder: (id: string | null, payload: ReminderPayload) => Promise<void>;
  patchReminder: (id: string, patch: { enabled: boolean }) => Promise<void>;
};

/** Switching off disables, as on the Reminders screen; nothing is deleted. */
export async function applyItemReminderPlan(action: ItemReminderAction, store: Store): Promise<void> {
  if (action.type === 'save') await store.saveReminder(action.id, action.payload);
  if (action.type === 'disable') await Promise.all(action.ids.map((id) => store.patchReminder(id, { enabled: false })));
}
