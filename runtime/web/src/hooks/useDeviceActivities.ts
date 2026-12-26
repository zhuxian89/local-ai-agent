import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import { sessionService } from "../services/session";
import { deviceActivities, type DeviceActivity } from "../services/deviceCollaboration";
import type { TimelineItem } from "./useSessionStream";

type Snapshot = { scope: string; rows: DeviceActivity[]; unread: Set<string>; offset: number; error?: string };
const empty: Snapshot = { scope: "", rows: [], unread: new Set(), offset: 0 };

export function useDeviceActivities(root: string, key: string, connected: boolean, localBusy = false) {
  const scope = JSON.stringify([root, key]);
  const [data, setData] = useState(empty);
  const [attempt, retry] = useReducer((n) => n + 1, 0);
  useEffect(() => {
    if (!root || !key || !connected) return;
    const controller = new AbortController();
    let request = 0;
    const load = async (id = "", notified = false) => {
      const order = ++request;
      try {
        const { items, now } = await deviceActivities(root, key, controller.signal, id);
        if (controller.signal.aborted) return;
        if (!items.length && (id || order !== request)) return;
        setData((previous) => {
          const snapshot = previous.scope === scope ? previous : empty;
          if (!items.length) return empty;
          const rows = new Map(snapshot.rows.map((row) => [row.request_id, row]));
          const unread = new Set(snapshot.unread);
          for (const row of items) {
            const old = rows.get(row.request_id);
            if (old && old.version >= row.version) continue;
            if (row.finished && (id || old || now - row.finished < 5000)) unread.add(row.request_id);
            rows.set(row.request_id, row);
          }
          return {
            scope,
            rows: [...rows.values()].sort((a, b) => a.started - b.started),
            unread,
            offset: now - Date.now(),
          };
        });
      } catch (e) {
        if (controller.signal.aborted) return;
        if (order === request) {
          setData((old) =>
            old.scope === scope || notified
              ? { ...(old.scope === scope ? old : empty), scope, error: (e as Error).message }
              : old,
          );
        }
      }
    };
    const unsubscribe = sessionService.subscribeEvents((event) => {
      if (event.type === "session.device" && event.sessionKey === key && event.payload?.root_id === root) {
        void load(String(event.payload.request_id || ""), true);
      }
    });
    void load();
    return () => {
      controller.abort();
      unsubscribe();
    };
  }, [scope, root, key, connected, attempt]);

  const seen = useCallback((id: string) => {
    setData((old) => {
      if (!old.unread.has(id)) return old;
      const unread = new Set(old.unread);
      unread.delete(id);
      return { ...old, unread };
    });
  }, []);
  const snapshot = data.scope === scope ? data : empty;
  const columns = useMemo(() => {
    const current = new Map<string, DeviceActivity>();
    // Keep a finished peer in its original slot while its teammates are busy.
    let end = 0;
    for (const row of snapshot.rows) {
      if (row.started > end) current.clear();
      end = Math.max(end, row.finished || Infinity);
      current.set(row.target, row);
    }
    const group = [...current.values()];
    return group.some((row) => !row.finished || snapshot.unread.has(row.request_id)) ? group : [];
  }, [snapshot]);
  const doneKey =
    !localBusy && columns.length > 0 && columns.every((row) => !!row.finished)
      ? columns.map((row) => row.request_id).join(",")
      : "";
  useEffect(() => {
    if (!doneKey) return;
    const ids = doneKey.split(",");
    const timer = window.setTimeout(() => {
      setData((old) => {
        if (old.scope !== scope) return old;
        let changed = false;
        const unread = new Set(old.unread);
        for (const id of ids) {
          if (unread.delete(id)) changed = true;
        }
        return changed ? { ...old, unread } : old;
      });
    }, 2500);
    return () => window.clearTimeout(timer);
  }, [doneKey, scope]);
  return { ...snapshot, columns, seen, retry };
}

// Put a reply after the local turn in progress at delivery, before the next user
// message. Never insert remote text into a streaming assistant message.
export function placeActivities(rows: DeviceActivity[], timeline: TimelineItem[], busy: boolean) {
  const users = !rows.length
    ? []
    : timeline.filter(
        (item): item is Extract<TimelineItem, { type: "user_text" | "assistant_text" }> =>
          item.type === "user_text",
      );
  const before = new Map<string, DeviceActivity[]>();
  const requests = new Map<number, DeviceActivity[]>();
  const pending: DeviceActivity[] = [];
  // Hidden turns anchor the timeline, but only a real question can be quoted.
  const originals = new Map(users.filter(user => !user.hidden).map(user => [user.seq, user.content]));
  const deferred = new Set<string>();
  const placed = new Set<string>();
  const replies = rows.filter((row) => row.finished).sort((a, b) => a.finished! - b.finished!);
  for (const row of replies) {
    const next = users.find(
      (user) => (user.seq || 0) > row.seq && user.timestamp && Date.parse(user.timestamp) > row.finished!,
    );
    if (!next && busy) {
      deferred.add(row.request_id);
      continue;
    }
    placed.add(row.request_id);
    const id = next?.id || "";
    before.set(id, [...(before.get(id) || []), row]);
  }
  for (const row of rows) {
    if (placed.has(row.request_id)) continue;
    if (row.seq && originals.has(row.seq)) {
      requests.set(row.seq, [...(requests.get(row.seq) || []), row]);
    } else pending.push(row);
  }
  return { before, requests, pending, originals, deferred };
}
