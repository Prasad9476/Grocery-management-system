import { createContext, useState, useEffect, useContext, useCallback } from 'react';
import { toast } from 'react-toastify';
import api from '../services/api';

// Offline POS queue: sales made while disconnected are persisted locally and
// flushed in order once connectivity returns. Each queued record keeps the
// full payload so the server sees an identical sale when synced.
const QUEUE_KEY = 'groceryos_offline_sales';

const loadQueue = () => {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY)) || [];
  } catch { return []; }
};

const saveQueue = (q) => {
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
  } catch { /* storage full — in-memory only */ }
};

export const OfflineContext = createContext();

export const OfflineProvider = ({ children }) => {
  const [isOnline, setIsOnline] = useState(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [pending, setPending] = useState(() => loadQueue());
  const [flushing, setFlushing] = useState(false);

  const enqueueSale = useCallback((payload, idempotencyKey = null) => {
    const record = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      type: 'sale',
      createdAt: new Date().toISOString(),
      // Preserve the originating checkout intent so sync replays the same sale
      // instead of creating a duplicate if the first attempt actually committed.
      clientTimestamp: new Date().toISOString(),
      idempotencyKey,
      payload
    };
    setPending(prev => {
      const next = [...prev, record];
      saveQueue(next);
      return next;
    });
    return record.id;
  }, []);

  const flushQueue = useCallback(async () => {
    if (flushing) return;
    setFlushing(true);
    try {
      const queue = loadQueue();
      if (queue.length === 0) return;

      const results = [];
      for (const record of queue) {
        try {
          const headers = record.idempotencyKey ? { 'Idempotency-Key': record.idempotencyKey } : {};
          await api.post('/sales', record.payload, { headers });
          results.push({ id: record.id, ok: true });
        } catch (err) {
          // Shipping the remaining queue is better than blocking on one bad
          // record — keep it for the next sync attempt.
          results.push({ id: record.id, ok: false, error: err.response?.data?.error || err.message });
        }
      }

      const failed = results.filter(r => !r.ok);
      const synced = results.length - failed.length;
      if (synced > 0) toast.success(`Synced ${synced} offline sale${synced !== 1 ? 's' : ''} to server`);
      if (failed.length > 0 && failed.length !== queue.length) {
        toast.warning(`${failed.length} offline sale${failed.length !== 1 ? 's' : ''} still pending`);
      }

      // Keep records that failed, drop the ones that succeeded.
      const failedIds = new Set(failed.map(r => r.id));
      const remaining = queue.filter(r => failedIds.has(r.id));
      saveQueue(remaining);
      setPending(remaining);
      if (failed.length === queue.length && queue.length > 0) {
        toast.error('Could not sync offline sales — check connection');
      }
    } finally {
      setFlushing(false);
    }
  }, [flushing]);

  useEffect(() => {
    const onOnline = () => {
      setIsOnline(true);
      toast.info('Back online — syncing queued sales');
      flushQueue();
    };
    const onOffline = () => {
      setIsOnline(false);
      toast.warning('Offline mode — sales will be queued');
    };

    // On mount, if we're already online, clear the counter with the SW so the
    // queue is retried even when the page is opened fresh while connected.
    if (typeof navigator !== 'undefined' && navigator.onLine && loadQueue().length > 0) {
      flushQueue();
    }

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [flushQueue]);

  return (
    <OfflineContext.Provider value={{ isOnline, pending: pending.length, flushing, enqueueSale, flushQueue }}>
      {children}
    </OfflineContext.Provider>
  );
};

export const useOffline = () => useContext(OfflineContext);