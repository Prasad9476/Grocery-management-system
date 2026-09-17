import { WebSocketServer } from 'ws';
import { verifyToken } from './jwt.js';

// Lightweight WebSocket hub for broadcasting stock changes to connected
// dashboards/POS terminals. Attach to an HTTP server via initRealtimeHub().
//
// Auth: the client passes its JWT as `?token=` on the upgrade URL. Invalid
// or missing tokens are rejected during the upgrade handshake. Users are
// scoped by store so a store only receives updates for its own location.

const clients = new Set();

export const initRealtimeHub = (server) => {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/ws') {
      socket.destroy();
      return;
    }

    const token = url.searchParams.get('token');
    const decoded = token ? verifyToken(token) : null;
    if (!decoded) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws) => {
      ws.storeId = decoded.storeId || null;
      ws.userId = decoded.userId;
      wss.emit('connection', ws, req);
    });
  });

  wss.on('connection', (ws) => {
    clients.add(ws);
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });
    ws.on('message', (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
      }
    });
    ws.on('close', () => clients.delete(ws));
    ws.on('error', () => clients.delete(ws));

    // Initial hello so the UI can show "connected"
    ws.send(JSON.stringify({ type: 'connected', storeId: ws.storeId, userId: ws.userId }));
  });

  // Heartbeat to reap dead connections
  const interval = setInterval(() => {
    for (const ws of clients) {
      if (!ws.isAlive) { ws.terminate(); clients.delete(ws); continue; }
      ws.isAlive = false;
      try { ws.ping(); } catch { clients.delete(ws); }
    }
  }, 30000);

  wss.on('close', () => clearInterval(interval));

  return wss;
};

// Broadcasts an arbitrary alert/message to connected clients. The payload is
// normalized to include type + ts so all messages share a predictable shape.
export const broadcastAlert = (type, payload = {}) => {
  if (!type) return;
  const message = JSON.stringify({ type, ...payload, ts: Date.now() });
  for (const ws of clients) {
    if (ws.readyState !== ws.OPEN) continue;
    try { ws.send(message); } catch { /* ignore */ }
  }
};

// Broadcasts a normalized stock event to every connected client whose store
// matches the event's store (or to clients without a store assignment).
export const broadcastStockUpdate = (payload) => {
  if (!payload || !payload.productId) return;

  const message = JSON.stringify({
    type: 'stock-update',
    productId: payload.productId,
    quantityInStock: payload.quantityInStock,
    previousQuantity: payload.previousQuantity ?? null,
    storeId: payload.storeId || null,
    productName: payload.productName || null,
    reason: payload.reason || null,
    ts: Date.now()
  });

  for (const ws of clients) {
    if (ws.readyState !== ws.OPEN) continue;
    const wsStore = ws.storeId || null;
    const eventStore = payload.storeId || null;
    if (eventStore && wsStore && eventStore !== wsStore) continue;
    try { ws.send(message); } catch { /* ignore */ }
  }
};