import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { AuthContext } from './AuthContext';

// Realtime WebSocket context: maintains a JWT-authenticated connection to
// ws://<host>/ws and exposes the live stock map so pages can react to stock
// changes from other terminals without polling.

function buildWsUrl() {
  const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
  // VITE_API_BASE_URL may be an absolute URL (external backend) or a relative
  // path like '/api' (dev/proxy setup). Only extract a host from absolute URLs;
  // for a relative base, the WebSocket is same-origin (the Vite dev proxy
  // forwards /ws → the backend). new URL('/api') would throw, so never parse
  // non-absolute values.
  const host = (() => {
    const base = import.meta.env.VITE_API_BASE_URL;
    if (base && /^https?:\/\//i.test(base)) {
      try { return new URL(base).host; } catch { /* fall through */ }
    }
    return window.location.host;
  })();
  return `${proto}://${host}/ws`;
}

const RealtimeContext = createContext();

export const RealtimeProvider = ({ children }) => {
  const auth = useContext(AuthContext);
  const token = auth?.token || localStorage.getItem('token');
  const [connected, setConnected] = useState(false);
  const [stockMap, setStockMap] = useState({}); // productId -> { quantityInStock, ts, reason }
  const wsRef = useRef(null);
  const retryRef = useRef(null);

  const cleanup = useCallback(() => {
    if (retryRef.current) {
      clearTimeout(retryRef.current);
      retryRef.current = null;
    }
    if (wsRef.current) {
      try { wsRef.current.close(); } catch { /* ignore */ }
      wsRef.current = null;
    }
    setConnected(false);
  }, []);

  const connect = useCallback(() => {
    if (!token) {
      cleanup();
      return;
    }

    // Close any prior socket before creating a new one
    if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const url = `${buildWsUrl()}?token=${encodeURIComponent(token)}`;
    let ws;
    try {
      ws = new WebSocket(url);
    } catch {
      return;
    }
    wsRef.current = ws;

    ws.onopen = () => setConnected(true);
    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data);
        if (msg.type === 'stock-update') {
          setStockMap(prev => ({
            ...prev,
            [msg.productId]: {
              quantityInStock: msg.quantityInStock,
              previousQuantity: msg.previousQuantity,
              reason: msg.reason,
              ts: msg.ts
            }
          }));
        }
      } catch { /* ignore malformed frames */ }
    };
    ws.onclose = () => {
      setConnected(false);
      // Auto-reconnect with backoff, unless the user logged out (no token)
      if (token) {
        retryRef.current = setTimeout(connect, 3000);
      }
    };
    ws.onerror = () => { try { ws.close(); } catch { /* ignore */ } };
  }, [token, cleanup]);

  useEffect(() => {
    if (token) {
      connect();
    } else {
      cleanup();
    }
    return () => {
      cleanup();
    };
  }, [token, connect, cleanup]);

  return (
    <RealtimeContext.Provider value={{ connected, stockMap }}>
      {children}
    </RealtimeContext.Provider>
  );
};

export const useRealtime = () => {
  const ctx = useContext(RealtimeContext);
  if (!ctx) {
    throw new Error('useRealtime must be used within a RealtimeProvider');
  }
  return ctx;
};