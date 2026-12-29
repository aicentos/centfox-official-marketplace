import type { ConsoleDeck } from "../../../console-deck";
import type { OperationRecord } from "../../../domain/operation-gate";
import { describeOperation } from "./operation-wording";

/** Best effort: the SDK exposes the displayed session, but no window-focus flag. */
function appInForeground(): boolean {
  if (typeof document === "undefined") return true;
  if (document.visibilityState === "hidden") return false;
  return typeof document.hasFocus !== "function" || document.hasFocus();
}

/**
 * Tell the user about a waiting agent operation when they are not looking at its conversation.
 * Returns a close function when the host exposes one; the local host toast API returns void, so the
 * reminder cannot be closed programmatically and null is returned.
 */
export function notifyPendingApproval(deck: ConsoleDeck, record: OperationRecord, sessionId: string): (() => void) | null {
  if (record.status !== "waiting") return null;
  try {
    const inView = deck.ctx.ui.isSessionInView?.(sessionId) ?? false;
    if (inView && appInForeground()) return null;
    const wording = describeOperation(record);
    const action = deck.t(wording.key, wording.params);
    const message = deck.t("approval.notifyWaiting", { actor: deck.t(`approval.actor.${record.actor.kind}`), action });
    deck.ctx.ui.notify({
      title: deck.t("card.approval"),
      message,
      variant: "warning",
      durationMs: 0
    });
    return null;
  } catch {
    return null;
  }
}
