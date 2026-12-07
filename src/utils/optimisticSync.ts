import { ApiError, apiRequest, toFriendlyErrorMessage } from '../services/api';

const OFFLINE_QUEUE_STORAGE_KEY = 'kova_offline_mutation_queue_v1';

export interface OfflineQueuedRequest {
  id: string;
  userId?: number | null;
  label: string;
  path: string;
  method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  dedupeKey?: string;
  createdAt: number;
  attempts: number;
}

export interface SyncSnapshot {
  isOnline: boolean;
  inFlightCount: number;
  inFlightLabel: string | null;
  queuedCount: number;
  flushingQueue: boolean;
}

type SyncListener = (snapshot: SyncSnapshot) => void;
type ReconcileListener = (detail: {
  syncedCount: number;
  paths: string[];
}) => void;

const syncListeners = new Set<SyncListener>();
const reconcileListeners = new Set<ReconcileListener>();
const deferredReconcilers = new Map<string, () => void>();
let globalToastHandler: ((msg: string) => void) | null = null;

export function registerSyncToastHandler(
  handler: (msg: string) => void,
): () => void {
  ensureNetworkListeners();
  globalToastHandler = handler;
  return () => {
    if (globalToastHandler === handler) {
      globalToastHandler = null;
    }
  };
}

function toSaveSubject(label: string): string {
  const trimmed = label.trim();
  if (!trimmed) return 'changes';
  const lower = trimmed.toLowerCase();
  if (lower === 'add to cart') return 'cart item';
  if (
    lower.includes('cart') &&
    (lower.startsWith('remove') || lower.startsWith('clear'))
  ) {
    return 'cart changes';
  }
  if (lower.includes('wishlist')) return 'wishlist';
  if (lower.includes('notification')) return 'notification changes';
  if (lower === 'follow store' || lower === 'unfollow store') {
    return 'store follow';
  }
  if (lower === 'mark all conversations read') return 'conversation status';
  if (lower.includes('bakong khqr')) return 'Bakong KHQR settings';
  if (lower.startsWith('delete ') || lower.startsWith('remove ')) {
    const rest = trimmed.replace(/^(delete|remove)\s+/i, '').trim();
    return rest
      ? `${rest.charAt(0).toLowerCase()}${rest.slice(1)} changes`
      : 'changes';
  }
  const stripped = trimmed
    .replace(
      /^(save|update|create|edit|adjust|toggle|change|set|enable|pause|activate|send|upload|approve|reject|resolve)\s+/i,
      '',
    )
    .trim();
  if (!stripped) return 'changes';
  return /^[A-Z]{2,}|^#/.test(stripped)
    ? stripped
    : `${stripped.charAt(0).toLowerCase()}${stripped.slice(1)}`;
}

const GENERIC_ERROR_PHRASES =
  /^(something went wrong|we couldn't connect|please try again|request failed|unable to (save|update|create|delete|remove|send|upload|resolve|approve|reject|adjust|clear|mark))/i;

export function formatUnableToSaveMessage(
  label: string,
  err?: unknown,
  customMessage?: string,
): string {
  const base = `Unable to save ${toSaveSubject(label)}`;
  const rawDetail =
    customMessage?.trim() ||
    (err instanceof ApiError
      ? err.message
      : toFriendlyErrorMessage(
          err instanceof Error ? err.message : undefined,
          0,
        ));
  const detail = rawDetail ? toFriendlyErrorMessage(rawDetail, 0).trim() : '';

  if (/^unable to save\b/i.test(detail)) {
    return detail;
  }

  const isSpecificServerReason =
    err instanceof ApiError &&
    err.status >= 400 &&
    err.status < 500 &&
    detail.length > 0 &&
    detail.length <= 120 &&
    !GENERIC_ERROR_PHRASES.test(detail);

  if (isSpecificServerReason) {
    return `${base}: ${detail}`;
  }

  return `${base}.`;
}

let isOnlineState =
  typeof navigator !== 'undefined' ? navigator.onLine : true;
let inFlightCount = 0;
let inFlightLabels: string[] = [];
let flushingQueue = false;
let initializedListeners = false;

function readQueue(): OfflineQueuedRequest[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(OFFLINE_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineQueuedRequest[]) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: OfflineQueuedRequest[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (items.length === 0) {
      window.localStorage.removeItem(OFFLINE_QUEUE_STORAGE_KEY);
    } else {
      window.localStorage.setItem(
        OFFLINE_QUEUE_STORAGE_KEY,
        JSON.stringify(items),
      );
    }
  } catch {
  }
}

let cachedQueue: OfflineQueuedRequest[] = readQueue();
let activeQueueUserId: number | null | undefined = undefined;
let queueEpoch = 0;

export function setOfflineQueueUserId(userId: number | null): void {
  const normalized = userId ?? null;
  const changed = activeQueueUserId !== normalized;
  activeQueueUserId = normalized;

  const filtered = cachedQueue.filter(
    (item) => (item.userId ?? null) === normalized,
  );
  if (filtered.length !== cachedQueue.length) {
    const keptIds = new Set(filtered.map((item) => item.id));
    cachedQueue.forEach((item) => {
      if (!keptIds.has(item.id)) {
        deferredReconcilers.delete(item.id);
      }
    });
    cachedQueue = filtered;
    queueEpoch += 1;
    writeQueue(cachedQueue);
    notifySyncListeners();
  } else if (changed && cachedQueue.length > 0 && isOnlineState) {
    window.setTimeout(() => {
      void flushOfflineQueue();
    }, 0);
  }
}

export function getSyncSnapshot(): SyncSnapshot {
  return {
    isOnline: isOnlineState,
    inFlightCount,
    inFlightLabel: inFlightLabels[inFlightLabels.length - 1] ?? null,
    queuedCount: cachedQueue.length,
    flushingQueue,
  };
}

function notifySyncListeners(): void {
  const snap = getSyncSnapshot();
  syncListeners.forEach((listener) => {
    try {
      listener(snap);
    } catch {
    }
  });
}

export function subscribeSyncState(listener: SyncListener): () => void {
  ensureNetworkListeners();
  syncListeners.add(listener);
  listener(getSyncSnapshot());
  return () => {
    syncListeners.delete(listener);
  };
}

export function subscribeSyncReconcile(
  listener: ReconcileListener,
): () => void {
  ensureNetworkListeners();
  reconcileListeners.add(listener);
  return () => {
    reconcileListeners.delete(listener);
  };
}

export function isNetworkOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return true;
  }
  if (err instanceof ApiError && err.status === 0) {
    return true;
  }
  if (err instanceof TypeError) {
    const msg = err.message.toLowerCase();
    return (
      msg.includes('fetch') ||
      msg.includes('network') ||
      msg.includes('load failed')
    );
  }
  return false;
}

export function enqueueOfflineMutation(
  entry: Omit<OfflineQueuedRequest, 'id' | 'createdAt' | 'attempts'>,
  onReconcile?: () => void,
): OfflineQueuedRequest {
  const item: OfflineQueuedRequest = {
    ...entry,
    userId: activeQueueUserId ?? null,
    id: `${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
    createdAt: Date.now(),
    attempts: 0,
  };

  let next = [...cachedQueue];
  if (entry.dedupeKey) {
    const existingIdx = next.findIndex((q) => q.dedupeKey === entry.dedupeKey);
    if (existingIdx >= 0) {
      deferredReconcilers.delete(next[existingIdx].id);
      next[existingIdx] = item;
    } else {
      next.push(item);
    }
  } else {
    next.push(item);
  }

  if (next.length > 50) {
    next = next.slice(-50);
  }

  cachedQueue = next;
  writeQueue(cachedQueue);
  if (onReconcile) {
    deferredReconcilers.set(item.id, onReconcile);
  }
  notifySyncListeners();
  return item;
}

let activeFlushPromise: Promise<{ synced: number; failed: number }> | null =
  null;

export async function flushOfflineQueue(
  onToast?: (msg: string) => void,
): Promise<{ synced: number; failed: number }> {
  if (activeFlushPromise) return activeFlushPromise;
  if (activeQueueUserId === undefined) {
    return { synced: 0, failed: 0 };
  }
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return { synced: 0, failed: 0 };
  }
  if (cachedQueue.length === 0) {
    return { synced: 0, failed: 0 };
  }

  activeFlushPromise = (async () => {
    const epochAtStart = queueEpoch;
    const userAtStart = activeQueueUserId;
    flushingQueue = true;
    notifySyncListeners();

    let synced = 0;
    let failed = 0;
    const syncedPaths: string[] = [];
    const remaining: OfflineQueuedRequest[] = [];
    const snapshot = [...cachedQueue];
    const snapshotIds = new Set(snapshot.map((entry) => entry.id));

    for (let i = 0; i < snapshot.length; i++) {
      if (epochAtStart !== queueEpoch || activeQueueUserId !== userAtStart) {
        break;
      }
      const item = snapshot[i];
      if ((item.userId ?? null) !== userAtStart) {
        deferredReconcilers.delete(item.id);
        continue;
      }
      try {
        await apiRequest<unknown>(item.path, {
          method: item.method,
          body:
            item.body !== undefined ? JSON.stringify(item.body) : undefined,
        });
        if (epochAtStart !== queueEpoch || activeQueueUserId !== userAtStart) {
          break;
        }
        synced += 1;
        syncedPaths.push(item.path);
        const reconciler = deferredReconcilers.get(item.id);
        if (reconciler) {
          deferredReconcilers.delete(item.id);
          try {
            reconciler();
          } catch {
          }
        }
      } catch (err) {
        if (epochAtStart !== queueEpoch || activeQueueUserId !== userAtStart) {
          break;
        }
        if (isNetworkOfflineError(err)) {
          remaining.push({ ...item, attempts: item.attempts + 1 });
          for (let j = i + 1; j < snapshot.length; j++) {
            remaining.push(snapshot[j]);
          }
          break;
        }
        const status = err instanceof ApiError ? err.status : 0;
        if (status >= 500 && item.attempts < 2) {
          remaining.push({ ...item, attempts: item.attempts + 1 });
        } else {
          failed += 1;
          deferredReconcilers.delete(item.id);
          const notify = onToast ?? globalToastHandler;
          if (notify) {
            notify(formatUnableToSaveMessage(item.label, err));
          }
        }
      }
    }

    if (epochAtStart === queueEpoch && activeQueueUserId === userAtStart) {
      const newlyEnqueued = cachedQueue.filter(
        (entry) =>
          !snapshotIds.has(entry.id) &&
          (entry.userId ?? null) === activeQueueUserId,
      );
      cachedQueue = [...remaining, ...newlyEnqueued].slice(-50);
      writeQueue(cachedQueue);
    }
    flushingQueue = false;
    notifySyncListeners();

    if (synced > 0) {
      reconcileListeners.forEach((listener) => {
        try {
          listener({ syncedCount: synced, paths: syncedPaths });
        } catch {
        }
      });
      const notify = onToast ?? globalToastHandler;
      if (notify) {
        notify(
          synced === 1
            ? 'Synced 1 offline change.'
            : `Synced ${synced} offline changes.`,
        );
      }
    }

    return { synced, failed };
  })().finally(() => {
    activeFlushPromise = null;
  });

  return activeFlushPromise;
}

export function clearOfflineQueue(): void {
  queueEpoch += 1;
  cachedQueue = [];
  deferredReconcilers.clear();
  writeQueue([]);
  notifySyncListeners();
}

function ensureNetworkListeners(): void {
  if (initializedListeners || typeof window === 'undefined') return;
  initializedListeners = true;

  const handleOnline = () => {
    isOnlineState = true;
    notifySyncListeners();
    if (cachedQueue.length > 0) {
      void flushOfflineQueue();
    }
  };

  const handleOffline = () => {
    isOnlineState = false;
    notifySyncListeners();
  };

  const handleFocus = () => {
    const nowOnline = navigator.onLine;
    if (nowOnline !== isOnlineState) {
      isOnlineState = nowOnline;
      notifySyncListeners();
    }
    if (nowOnline && cachedQueue.length > 0) {
      void flushOfflineQueue();
    }
  };

  window.addEventListener('online', handleOnline);
  window.addEventListener('offline', handleOffline);
  window.addEventListener('focus', handleFocus);

  if (isOnlineState && cachedQueue.length > 0) {
    window.setTimeout(() => {
      void flushOfflineQueue();
    }, 1200);
  }
}

export interface OptimisticMutationOptions<T> {
  label: string;
  applyOptimistic: () => void;
  commit: () => Promise<T>;
  onSuccess?: (result: T) => void;
  rollback?: () => void;
  offlineRequest?: {
    path: string;
    method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    dedupeKey?: string;
  };
  onReconcileAfterOffline?: () => void;
  onToast?: (msg: string) => void;
  successToast?: string | ((result: T) => string | null | undefined);
  errorToast?: string | ((err: unknown) => string);
  offlineToast?: string;
}

export type OptimisticMutationResult<T> =
  | { status: 'synced'; data: T }
  | { status: 'queued' }
  | { status: 'failed'; error: unknown };

export function runOptimisticMutation<T>(
  options: OptimisticMutationOptions<T>,
): Promise<OptimisticMutationResult<T>> {
  ensureNetworkListeners();

  try {
    options.applyOptimistic();
  } catch {
  }

  if (
    typeof navigator !== 'undefined' &&
    !navigator.onLine &&
    options.offlineRequest
  ) {
    enqueueOfflineMutation(
      {
        label: options.label,
        ...options.offlineRequest,
      },
      options.onReconcileAfterOffline,
    );
    const notifyOffline = options.onToast ?? globalToastHandler;
    if (notifyOffline) {
      notifyOffline(
        options.offlineToast ||
          'Saved offline — will sync automatically when back online.',
      );
    }
    return Promise.resolve({ status: 'queued' });
  }

  inFlightCount += 1;
  inFlightLabels = [...inFlightLabels, options.label];
  notifySyncListeners();

  return options
    .commit()
    .then((result) => {
      try {
        options.onSuccess?.(result);
      } catch {
      }
      if (options.onToast && options.successToast) {
        const msg =
          typeof options.successToast === 'function'
            ? options.successToast(result)
            : options.successToast;
        if (msg) options.onToast(msg);
      }
      return { status: 'synced' as const, data: result };
    })
    .catch((err) => {
      if (isNetworkOfflineError(err) && options.offlineRequest) {
        isOnlineState = false;
        enqueueOfflineMutation(
          {
            label: options.label,
            ...options.offlineRequest,
          },
          options.onReconcileAfterOffline,
        );
        const notifyLost = options.onToast ?? globalToastHandler;
        if (notifyLost) {
          notifyLost(
            options.offlineToast ||
              'Connection lost — change queued and will sync automatically.',
          );
        }
        return { status: 'queued' as const };
      }

      try {
        options.rollback?.();
      } catch {
      }

      const notify = options.onToast ?? globalToastHandler;
      if (notify) {
        const custom = options.errorToast
          ? typeof options.errorToast === 'function'
            ? options.errorToast(err)
            : options.errorToast
          : undefined;
        const msg = formatUnableToSaveMessage(options.label, err, custom);
        if (msg) notify(msg);
      }
      return { status: 'failed' as const, error: err };
    })
    .finally(() => {
      inFlightCount = Math.max(0, inFlightCount - 1);
      const idx = inFlightLabels.lastIndexOf(options.label);
      if (idx >= 0) {
        inFlightLabels = [
          ...inFlightLabels.slice(0, idx),
          ...inFlightLabels.slice(idx + 1),
        ];
      }
      notifySyncListeners();
    });
}
