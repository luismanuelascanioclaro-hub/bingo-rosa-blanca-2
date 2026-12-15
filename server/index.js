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
  }
});

const roomManager = new RoomManager(io);
const ADMIN_KEY = String(process.env.ADMIN_KEY || 'ROSABLANCA2026').trim();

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
      const result = roomManager.requestJoinRoom({
        code: payload?.code,
        playerName: payload?.name,
        phone: payload?.phone || '',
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
    roomManager.handleDisconnect(socket.id);
  });
});

const PORT = Number(process.env.PORT) || 3001;
server.listen(PORT, '0.0.0.0', () => {
  console.log(`🎱 Servidor BINGO Online corriendo en http://localhost:${PORT}`);
});
