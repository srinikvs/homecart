// Push for MCP changes: the same planning and delivery the `notify` function uses
// (_shared/notifications.ts + recipients.ts), preferences respected, actor never notified.
import { dispatchPush, planPush, type PushProvider } from '../_shared/notifications.ts';
import { loadRecipients, type Db } from '../_shared/recipients.ts';
import type { NotifyEvent, NotifyInfo } from './types.ts';

export type NotifierDeps = {
  actorId: string;
  /** Display name of the signed-in user (read with their own token). */
  actorName: () => Promise<string>;
  /** Service-role client: ONLY used to read push tokens and preferences, like `notify`. */
  admin: Db;
  provider: PushProvider;
};

export function createNotifier(deps: NotifierDeps): (event: NotifyEvent, info: NotifyInfo) => Promise<void> {
  return async (event, info) => {
    const [recipients, actorName] = await Promise.all([loadRecipients(deps.admin, info.householdId), deps.actorName()]);
    const messages = planPush(event, recipients, {
      actorId: deps.actorId,
      actorName,
      itemName: info.itemName,
      listName: info.listName,
      listId: info.listId,
    });
    await dispatchPush(deps.provider, messages);
  };
}
