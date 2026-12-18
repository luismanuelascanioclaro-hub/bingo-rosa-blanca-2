import express from 'express';
import http from 'http';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import os from 'os';
import { fileURLToPath } from 'url';
import { Server } from 'socket.io';
import { RoomManager } from './roomManager.js';
import { PATTERNS, MIN_CARDS_PER_PLAYER, MAX_CARDS_PER_PLAYER } from './bingoEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  pingInterval: 25000,
  pingTimeout: 60000,
  connectionStateRecovery: {
    maxDisconnectionDuration: 2 * 60 * 1000,
    skipMiddlewares: true
  }
});

// Anti-crash guards so an unexpected runtime error never kills active rooms
process.on('uncaughtException', (err) => {
  console.error('[ANTI-CRASH] uncaughtException:', err?.stack || err?.message || err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[ANTI-CRASH] unhandledRejection:', reason);
});

const roomManager = new RoomManager(io);
const ADMIN_KEY = String(process.env.ADMIN_KEY || 'ROSABLANCA2026').trim();
const GOOGLE_CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || '').trim();

const dataDir = path.resolve(__dirname, './data');
const registryFile = path.join(dataDir, 'players_registry.json');

function loadPlayerRegistry() {
  try {
    if (!fs.existsSync(registryFile)) return [];
    const raw = fs.readFileSync(registryFile, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePlayerRegistry(list) {
  try {
    if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(registryFile, JSON.stringify(list, null, 2), 'utf8');
  } catch (err) {
    console.error('Error guardando registro de jugadores:', err.message);
  }
}

function upsertRegisteredPlayer({ name, phone, email, authMethod = 'manual', roomCode = '' }) {
  const cleanName = String(name || '').trim().slice(0, 60);
  const cleanPhone = String(phone || '').trim().slice(0, 30);
  const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 100);
  if (!cleanName || (!cleanPhone && !cleanEmail)) return null;

  const list = loadPlayerRegistry();
  const now = new Date().toISOString();
  const idx = list.findIndex(
    (p) =>
      (cleanEmail && p.email && p.email.toLowerCase() === cleanEmail) ||
      (cleanPhone && p.phone && p.phone.replace(/\D/g, '') === cleanPhone.replace(/\D/g, '') && cleanPhone.replace(/\D/g, '').length >= 7)
  );

  if (idx >= 0) {
    const existing = list[idx];
    existing.name = cleanName || existing.name;
    if (cleanPhone) existing.phone = cleanPhone;
    if (cleanEmail) existing.email = cleanEmail;
    existing.authMethod = authMethod || existing.authMethod || 'manual';
    existing.lastSeenAt = now;
    if (roomCode && !(existing.rooms || []).includes(roomCode)) {
      existing.rooms = [...(existing.rooms || []), roomCode].slice(-10);
    }
    savePlayerRegistry(list);
    return existing;
  }

  const record = {
    id: `usr_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
    authMethod: authMethod || 'manual',
    registeredAt: now,
    lastSeenAt: now,
    rooms: roomCode ? [roomCode] : []
  };
  list.unshift(record);
  savePlayerRegistry(list);
  return record;
}

function getLocalLanIp() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return null;
}

app.get('/api/network-info', (_req, res) => {
  const lanIp = getLocalLanIp();
  const port = Number(process.env.PORT) || 3001;
  res.json({
    lanIp,
    port,
    lanUrl: lanIp ? `http://${lanIp}:${port}` : null
  });
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    rooms: roomManager.rooms.size,
    patterns: PATTERNS,
    limits: { minCards: MIN_CARDS_PER_PLAYER, maxCards: MAX_CARDS_PER_PLAYER }
  });
});

app.get('/api/auth-config', (_req, res) => {
  res.json({
    googleClientId: GOOGLE_CLIENT_ID || null
  });
});

app.post('/api/players/register', (req, res) => {
  const { name, phone, email, authMethod } = req.body || {};
  const cleanName = String(name || '').trim();
  const cleanPhone = String(phone || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();

  if (!cleanName) {
    return res.status(400).json({ ok: false, error: 'Ingresa tu nombre completo.' });
  }
  if (!cleanPhone || cleanPhone.replace(/\D/g, '').length < 7) {
    return res.status(400).json({ ok: false, error: 'Ingresa un número de teléfono / WhatsApp válido.' });
  }
  if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ ok: false, error: 'Ingresa un correo electrónico válido.' });
  }

  const player = upsertRegisteredPlayer({
    name: cleanName,
    phone: cleanPhone,
    email: cleanEmail,
    authMethod: authMethod === 'google' ? 'google' : 'manual'
  });
  return res.json({ ok: true, player });
});

app.get('/api/admin/players', (req, res) => {
  const provided = String(req.headers['x-admin-key'] || req.query.adminKey || '').trim();
  if (!provided || provided !== ADMIN_KEY) {
    return res.status(403).json({ ok: false, error: '⛔ Clave de Administrador inválida.' });
  }
  const list = loadPlayerRegistry();
  return res.json({ ok: true, players: list });
});

app.get('/api/rooms/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = roomManager.rooms.get(code);
  if (!room) {
    return res.status(404).json({ exists: false });
  }
  return res.json({
    exists: true,
    status: room.status,
    playersCount: room.players.size,
    maxPlayers: room.settings.maxPlayers
  });
});

// Host-only background music (kept on server, never bundled into mobile PWA)
const musicDir = path.resolve(__dirname, './music');
app.get('/api/host-music', (_req, res) => {
  if (!fs.existsSync(musicDir)) {
    return res.json({ tracks: [] });
  }
  const files = fs
    .readdirSync(musicDir)
    .filter((f) => f.toLowerCase().endsWith('.mp3'))
    .sort();
  const tracks = files.map((file, idx) => ({
    id: file,
    title: `Fondo Musical ${idx + 1}`,
    url: `/api/host-music/${encodeURIComponent(file)}`
  }));
  return res.json({ tracks });
});
if (fs.existsSync(musicDir)) {
  app.use('/api/host-music', express.static(musicDir));
}

// Serve built frontend in production if present
const clientDistPath = path.resolve(__dirname, '../client/dist');
if (fs.existsSync(clientDistPath)) {
  app.use('/minijuegos', express.static(path.join(clientDistPath, 'minijuegos')));
  app.use(express.static(clientDistPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io') || req.path.startsWith('/minijuegos')) return next();
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

io.on('connection', (socket) => {
  socket.on('admin:verify', (payload, cb) => {
    const provided = String(payload?.adminKey || '').trim();
    if (!provided || provided !== ADMIN_KEY) {
      return cb?.({ ok: false, error: '⛔ Clave de Administrador incorrecta.' });
    }
    return cb?.({ ok: true });
  });

  socket.on('room:create', (payload, cb) => {
    try {
      const provided = String(payload?.adminKey || '').trim();
      if (!provided || provided !== ADMIN_KEY) {
        return cb?.({
          ok: false,
          error: '⛔ Solo el Administrador autorizado puede crear salas de Bingo.'
        });
      }
      const { room, player, state } = roomManager.createRoom({
        hostName: payload?.name,
        cardCount: payload?.cardCount ?? 1,
        settings: payload?.settings ?? {},
        socketId: socket.id
      });
      socket.join(room.code);
      cb?.({ ok: true, code: room.code, playerId: player.id, state, cards: player.cards });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on('room:join', (payload, cb) => {
    try {
      if (payload?.name && (payload?.phone || payload?.email)) {
        upsertRegisteredPlayer({
          name: payload?.name,
          phone: payload?.phone || '',
          email: payload?.email || '',
          authMethod: payload?.authMethod || 'manual',
          roomCode: String(payload?.code || '').trim().toUpperCase()
        });
      }
      const result = roomManager.requestJoinRoom({
        code: payload?.code,
        playerName: payload?.name,
        phone: payload?.phone || '',
        email: payload?.email || '',
        cardCount: payload?.cardCount ?? 1,
        playerId: payload?.playerId,
        socketId: socket.id
      });
      if (result.approved) {
        socket.join(result.room.code);
        roomManager.emitRoomState(result.room);
        return cb?.({
          ok: true,
          approved: true,
          code: result.room.code,
          playerId: result.player.id,
          state: result.state,
          cards: result.player.cards
        });
      }
      return cb?.({
        ok: true,
        approved: false,
        pending: true,
        request: result.request
      });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on('room:cancel_request', (_payload, cb) => {
    try {
      roomManager.cancelJoinRequest(socket.id);
      cb?.({ ok: true });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on('room:approve_request', (payload, cb) => {
    try {
      roomManager.approveJoinRequest(socket.id, payload?.requestId, payload?.cardCount);
      cb?.({ ok: true });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on('room:reject_request', (payload, cb) => {
    try {
      roomManager.rejectJoinRequest(socket.id, payload?.requestId, payload?.reason);
      cb?.({ ok: true });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on('player:set_cards', (payload, cb) => {
    try {
      const cards = roomManager.setPlayerCardCount(socket.id, payload?.cardCount);
      cb?.({ ok: true, cards });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on('room:update_settings', (payload, cb) => {
    try {
      roomManager.updateSettings(socket.id, payload);
      cb?.({ ok: true });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on('game:start', (_payload, cb) => {
    try {
      roomManager.startGame(socket.id);
      cb?.({ ok: true });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on('game:draw_manual', (_payload, cb) => {
    try {
      const ball = roomManager.drawBallManual(socket.id);
      cb?.({ ok: true, ball });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on('game:toggle_auto', (payload, cb) => {
    try {
      roomManager.toggleAutoDraw(socket.id, Boolean(payload?.run));
      cb?.({ ok: true });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on('game:claim_bingo', (payload, cb) => {
    try {
      const result = roomManager.claimBingo(socket.id, payload?.cardId);
      cb?.({ ok: true, ...result });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on('game:reset', (payload, cb) => {
    try {
      roomManager.resetRoom(socket.id, payload || {});
      cb?.({ ok: true });
    } catch (err) {
      cb?.({ ok: false, error: err.message });
    }
  });

  socket.on('disconnect', () => {
    try {
      roomManager.handleDisconnect(socket.id);
    } catch (err) {
      console.error('Error en disconnect:', err?.message || err);
    }
  });
});

const PORT = Number(process.env.PORT) || 3001;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🎱 Servidor BINGO Online corriendo en http://localhost:${PORT}`);

  // Keep-alive self-ping on Render when RENDER_EXTERNAL_URL is configured
  const externalUrl = String(process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
  if (externalUrl) {
    setInterval(() => {
      fetch(`${externalUrl}/api/health`).catch(() => {});
    }, 10 * 60 * 1000);
  }
});
