import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  MIN_CARDS_PER_PLAYER,
  MAX_CARDS_PER_PLAYER,
  PATTERNS,
  createShuffledDeck,
  generateUniqueCard,
  getBallInfo,
  validateCardWin
} from './bingoEngine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SNAPSHOT_DIR = path.join(__dirname, 'data');
const SNAPSHOT_FILE = path.join(SNAPSHOT_DIR, 'rooms_snapshot.json');
const MAX_ROOM_AGE_MS = 24 * 60 * 60 * 1000;

function randomRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

function clampCardCount(n) {
  const parsed = Number(n);
  if (!Number.isFinite(parsed)) return MIN_CARDS_PER_PLAYER;
  return Math.max(MIN_CARDS_PER_PLAYER, Math.min(MAX_CARDS_PER_PLAYER, Math.floor(parsed)));
}

function clampPlayers(n) {
  const parsed = Number(n);
  if (!Number.isFinite(parsed)) return 10;
  return Math.max(2, Math.min(100, Math.floor(parsed)));
}

function clampInterval(ms) {
  const parsed = Number(ms);
  if (!Number.isFinite(parsed)) return 5000;
  return Math.max(2000, Math.min(20000, Math.floor(parsed)));
}

export class RoomManager {
  constructor(io) {
    this.io = io;
    this.rooms = new Map();
    this.socketToSession = new Map(); // socketId -> { code, playerId }
    this.socketToPending = new Map(); // socketId -> { code, requestId }
    this.saveTimer = null;
    this.loadRoomsSnapshot();
  }

  scheduleSaveSnapshot() {
    if (this.saveTimer) return;
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null;
      this.saveRoomsSnapshotNow();
    }, 400);
  }

  saveRoomsSnapshotNow() {
    try {
      if (!fs.existsSync(SNAPSHOT_DIR)) {
        fs.mkdirSync(SNAPSHOT_DIR, { recursive: true });
      }
      const now = Date.now();
      const serialized = [];
      for (const room of this.rooms.values()) {
        if (now - (room.createdAt || now) > MAX_ROOM_AGE_MS) continue;
        serialized.push({
          code: room.code,
          gameDate: room.gameDate,
          roundNumber: room.roundNumber,
          roundHistory: room.roundHistory || [],
          nextCardSerial: room.nextCardSerial,
          hostId: room.hostId,
          status: room.status,
          settings: room.settings,
          players: Array.from(room.players.values()).map((p) => ({
            id: p.id,
            name: p.name,
            phone: p.phone || '',
            email: p.email || '',
            isHost: p.isHost,
            cards: p.cards
          })),
          existingCardSignatures: Array.from(room.existingCardSignatures || []),
          deck: room.deck,
          drawnBalls: room.drawnBalls,
          winner: room.winner,
          lastNotice: room.lastNotice,
          createdAt: room.createdAt || now
        });
      }
      fs.writeFileSync(
        SNAPSHOT_FILE,
        JSON.stringify({ savedAt: now, rooms: serialized }),
        'utf8'
      );
    } catch (err) {
      console.error('Error guardando respaldo de salas:', err?.message || err);
    }
  }

  loadRoomsSnapshot() {
    try {
      if (!fs.existsSync(SNAPSHOT_FILE)) return;
      const parsed = JSON.parse(fs.readFileSync(SNAPSHOT_FILE, 'utf8'));
      const list = Array.isArray(parsed?.rooms) ? parsed.rooms : [];
      const now = Date.now();
      let restored = 0;
      for (const r of list) {
        if (!r?.code || now - (r.createdAt || 0) > MAX_ROOM_AGE_MS) continue;
        const playersMap = new Map();
        for (const p of r.players || []) {
          playersMap.set(p.id, {
            id: p.id,
            socketId: null,
            name: p.name,
            phone: p.phone || '',
            email: p.email || '',
            isHost: Boolean(p.isHost),
            connected: false,
            cards: Array.isArray(p.cards) ? p.cards : []
          });
        }
        const drawnBalls = Array.isArray(r.drawnBalls) ? r.drawnBalls : [];
        const room = {
          code: r.code,
          gameDate: r.gameDate,
          roundNumber: r.roundNumber || 1,
          roundHistory: Array.isArray(r.roundHistory) ? r.roundHistory : [],
          nextCardSerial: r.nextCardSerial || 1,
          hostId: r.hostId,
          status: r.status || 'lobby',
          settings: r.settings || { maxPlayers: 20, pattern: 'line', drawMode: 'manual', autoIntervalMs: 5000 },
          players: playersMap,
          pendingRequests: new Map(),
          existingCardSignatures: new Set(r.existingCardSignatures || []),
          deck: Array.isArray(r.deck) ? r.deck : createShuffledDeck(),
          drawnBalls,
          drawnSet: new Set(drawnBalls.map((b) => b.number)),
          winner: r.winner || null,
          firstEligibleWinner: null,
          autoTimer: null,
          lastNotice: r.lastNotice || null,
          createdAt: r.createdAt || now
        };
        this.rooms.set(room.code, room);
        restored++;
      }
      if (restored > 0) {
        console.log(`♻️ Respaldo restaurado: ${restored} sala(s) activa(s) recuperada(s).`);
      }
    } catch (err) {
      console.error('Error restaurando respaldo de salas:', err?.message || err);
    }
  }

  generateUniqueRoomCode() {
    for (let i = 0; i < 50; i++) {
      const code = randomRoomCode();
      if (!this.rooms.has(code)) return code;
    }
    return crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  buildCardsForPlayer(room, playerId, playerName, count) {
    const cards = [];
    const shortId = playerId.slice(0, 4).toUpperCase();
    for (let i = 1; i <= count; i++) {
      const serial = room.nextCardSerial++;
      cards.push(
        generateUniqueCard(room.existingCardSignatures, i, shortId, {
          serial,
          gameDate: room.gameDate,
          roomCode: room.code,
          playerName
        })
      );
    }
    return cards;
  }

  getPublicRoomState(room) {
    const players = Array.from(room.players.values()).map((p) => ({
      id: p.id,
      name: p.name,
      phone: p.phone || '',
      email: p.email || '',
      isHost: p.isHost,
      connected: p.connected,
      cardCount: p.cards.length
    }));

    const pendingRequests = Array.from(room.pendingRequests?.values() || []).map((req) => ({
      id: req.id,
      name: req.name,
      phone: req.phone || '',
      email: req.email || '',
      cardCount: req.cardCount,
      requestedAt: req.requestedAt
    }));

    return {
      code: room.code,
      gameDate: room.gameDate,
      roundNumber: room.roundNumber,
      roundHistory: room.roundHistory,
      status: room.status,
      hostId: room.hostId,
      settings: { ...room.settings },
      autoRunning: Boolean(room.autoTimer),
      players,
      pendingRequests,
      totalCards: players.reduce((acc, p) => acc + p.cardCount, 0),
      drawnBalls: room.drawnBalls,
      remainingCount: room.deck.length,
      winner: room.winner,
      lastNotice: room.lastNotice || null
    };
  }

  emitRoomState(room) {
    const state = this.getPublicRoomState(room);
    this.io.to(room.code).emit('room:state', state);
    this.scheduleSaveSnapshot();
  }

  emitPlayerCards(player) {
    if (player.socketId) {
      this.io.to(player.socketId).emit('player:cards', {
        playerId: player.id,
        cards: player.cards
      });
    }
  }

  createRoom({ hostName, cardCount, settings = {}, socketId }) {
    const cleanName = String(hostName || '').trim().slice(0, 24);
    if (!cleanName) throw new Error('Ingresa tu nombre para crear la sala.');

    const code = this.generateUniqueRoomCode();
    const playerId = crypto.randomUUID();
    const validCardCount = clampCardCount(cardCount);
    const validPattern = PATTERNS[settings.pattern] ? settings.pattern : 'line';
    const validDrawMode = settings.drawMode === 'auto' ? 'auto' : 'manual';

    const today = new Date();
    const localDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

    const room = {
      code,
      gameDate: settings.gameDate || localDate,
      roundNumber: 1,
      roundHistory: [],
      nextCardSerial: 1,
      hostId: playerId,
      status: 'lobby',
      settings: {
        maxPlayers: clampPlayers(settings.maxPlayers ?? 10),
        pattern: validPattern,
        drawMode: validDrawMode,
        autoIntervalMs: clampInterval(settings.autoIntervalMs ?? 5000)
      },
      players: new Map(),
      pendingRequests: new Map(),
      existingCardSignatures: new Set(),
      deck: createShuffledDeck(),
      drawnBalls: [],
      drawnSet: new Set(),
      winner: null,
      firstEligibleWinner: null,
      autoTimer: null,
      lastNotice: null,
      createdAt: Date.now()
    };

    const hostPlayer = {
      id: playerId,
      socketId,
      name: cleanName,
      isHost: true,
      connected: true,
      cards: []
    };
    hostPlayer.cards = this.buildCardsForPlayer(room, playerId, cleanName, validCardCount);

    room.players.set(playerId, hostPlayer);
    this.rooms.set(code, room);
    this.socketToSession.set(socketId, { code, playerId });
    this.scheduleSaveSnapshot();

    return {
      room,
      player: hostPlayer,
      state: this.getPublicRoomState(room)
    };
  }

  requestJoinRoom({ code, playerName, phone = '', email = '', cardCount, socketId, playerId: existingPlayerId }) {
    const normalizedCode = String(code || '').trim().toUpperCase();
    const room = this.rooms.get(normalizedCode);
    if (!room) throw new Error('Sala no encontrada. Verifica el código.');

    // Reconnection path for already-approved players
    if (existingPlayerId && room.players.has(existingPlayerId)) {
      const existing = room.players.get(existingPlayerId);
      existing.socketId = socketId;
      existing.connected = true;
      this.socketToSession.set(socketId, { code: normalizedCode, playerId: existing.id });
      return {
        approved: true,
        room,
        player: existing,
        state: this.getPublicRoomState(room)
      };
    }

    if (room.status !== 'lobby') {
      throw new Error('La partida ya comenzó. Espera a que termine la ronda actual.');
    }

    if (room.players.size >= room.settings.maxPlayers) {
      throw new Error(`La sala ya alcanzó el cupo máximo de ${room.settings.maxPlayers} jugadores.`);
    }

    const cleanName = String(playerName || '').trim().slice(0, 24);
    if (!cleanName) throw new Error('Ingresa tu nombre para solicitar acceso.');

    const cleanPhone = String(phone || '').trim().slice(0, 30);
    const cleanEmail = String(email || '').trim().toLowerCase().slice(0, 100);
    const validCardCount = clampCardCount(cardCount);

    // Replace any previous pending request from the same socket
    this.cancelJoinRequest(socketId, true);

    const requestId = crypto.randomUUID();
    const request = {
      id: requestId,
      socketId,
      name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      cardCount: validCardCount,
      requestedAt: Date.now()
    };

    room.pendingRequests.set(requestId, request);
    this.socketToPending.set(socketId, { code: normalizedCode, requestId });

    room.lastNotice = {
      type: 'info',
      text: `🔔 ${cleanName} solicita entrar con ${validCardCount} ${validCardCount === 1 ? 'cartón' : 'cartones'}. Pacta el pago y autoriza en el panel.`
    };
    this.emitRoomState(room);

    const host = room.players.get(room.hostId);
    if (host?.socketId) {
      this.io.to(host.socketId).emit('room:join_request', {
        id: request.id,
        name: request.name,
        phone: request.phone,
        email: request.email,
        cardCount: request.cardCount,
        requestedAt: request.requestedAt
      });
    }

    return {
      approved: false,
      pending: true,
      request: {
        id: request.id,
        code: room.code,
        name: request.name,
        phone: request.phone,
        email: request.email,
        cardCount: request.cardCount
      }
    };
  }

  approveJoinRequest(hostSocketId, requestId, approvedCardCount) {
    const session = this.socketToSession.get(hostSocketId);
    if (!session) throw new Error('Sesión no encontrada.');
    const room = this.rooms.get(session.code);
    if (!room) throw new Error('Sala no encontrada.');
    if (room.hostId !== session.playerId) {
      throw new Error('Solo el Administrador puede autorizar jugadores.');
    }
    if (room.status !== 'lobby') {
      throw new Error('Solo puedes autorizar nuevos jugadores mientras la sala está en espera.');
    }
    if (room.players.size >= room.settings.maxPlayers) {
      throw new Error(`La sala ya alcanzó el cupo máximo de ${room.settings.maxPlayers} jugadores.`);
    }

    const req = room.pendingRequests.get(requestId);
    if (!req) throw new Error('La solicitud ya no está disponible o el jugador se desconectó.');

    room.pendingRequests.delete(requestId);
    this.socketToPending.delete(req.socketId);

    const validCardCount = clampCardCount(approvedCardCount ?? req.cardCount);
    const playerId = crypto.randomUUID();
    const player = {
      id: playerId,
      socketId: req.socketId,
      name: req.name,
      phone: req.phone || '',
      email: req.email || '',
      isHost: false,
      connected: true,
      cards: []
    };
    player.cards = this.buildCardsForPlayer(room, playerId, req.name, validCardCount);

    room.players.set(playerId, player);
    this.socketToSession.set(req.socketId, { code: room.code, playerId });

    const playerSocket = this.io.sockets.sockets.get(req.socketId);
    if (playerSocket) {
      playerSocket.join(room.code);
    }

    room.lastNotice = {
      type: 'info',
      text: `✅ ${req.name} fue autorizado con ${validCardCount} ${validCardCount === 1 ? 'cartón' : 'cartones'}.`
    };

    const state = this.getPublicRoomState(room);
    this.io.to(req.socketId).emit('room:join_approved', {
      code: room.code,
      playerId: player.id,
      name: player.name,
      state,
      cards: player.cards
    });
    this.emitRoomState(room);
    return player;
  }

  rejectJoinRequest(hostSocketId, requestId, reason = '') {
    const session = this.socketToSession.get(hostSocketId);
    if (!session) throw new Error('Sesión no encontrada.');
    const room = this.rooms.get(session.code);
    if (!room) throw new Error('Sala no encontrada.');
    if (room.hostId !== session.playerId) {
      throw new Error('Solo el Administrador puede rechazar solicitudes.');
    }

    const req = room.pendingRequests.get(requestId);
    if (!req) return;

    room.pendingRequests.delete(requestId);
    this.socketToPending.delete(req.socketId);

    this.io.to(req.socketId).emit('room:join_rejected', {
      code: room.code,
      reason: reason || 'El Administrador no autorizó el ingreso a esta sala.'
    });
    this.emitRoomState(room);
  }

  cancelJoinRequest(socketId, silent = false) {
    const pending = this.socketToPending.get(socketId);
    if (!pending) return;
    this.socketToPending.delete(socketId);
    const room = this.rooms.get(pending.code);
    if (!room) return;
    if (room.pendingRequests.delete(pending.requestId) && !silent) {
      this.emitRoomState(room);
    }
  }

  joinRoom({ code, playerName, cardCount, socketId, playerId: existingPlayerId }) {
    const normalizedCode = String(code || '').trim().toUpperCase();
    const room = this.rooms.get(normalizedCode);
    if (!room) throw new Error('Sala no encontrada. Verifica el código.');

    // Reconnection path
    if (existingPlayerId && room.players.has(existingPlayerId)) {
      const existing = room.players.get(existingPlayerId);
      existing.socketId = socketId;
      existing.connected = true;
      this.socketToSession.set(socketId, { code: normalizedCode, playerId: existing.id });
      return {
        room,
        player: existing,
        state: this.getPublicRoomState(room)
      };
    }

    if (room.status !== 'lobby') {
      throw new Error('La partida ya comenzó. Espera a que termine la ronda actual.');
    }

    if (room.players.size >= room.settings.maxPlayers) {
      throw new Error(`La sala ya alcanzó el cupo máximo de ${room.settings.maxPlayers} jugadores.`);
    }

    const cleanName = String(playerName || '').trim().slice(0, 24);
    if (!cleanName) throw new Error('Ingresa tu nombre para unirte.');

    const validCardCount = clampCardCount(cardCount);
    const playerId = crypto.randomUUID();
    const player = {
      id: playerId,
      socketId,
      name: cleanName,
      isHost: false,
      connected: true,
      cards: []
    };
    player.cards = this.buildCardsForPlayer(room, playerId, cleanName, validCardCount);

    room.players.set(playerId, player);
    this.socketToSession.set(socketId, { code: normalizedCode, playerId });

    return {
      room,
      player,
      state: this.getPublicRoomState(room)
    };
  }

  setPlayerCardCount(socketId, cardCount) {
    const session = this.socketToSession.get(socketId);
    if (!session) throw new Error('Sesión no encontrada.');
    const room = this.rooms.get(session.code);
    if (!room) throw new Error('Sala no encontrada.');
    if (room.status !== 'lobby') throw new Error('Solo puedes cambiar tus cartones en la sala de espera.');

    const player = room.players.get(session.playerId);
    if (!player) throw new Error('Jugador no encontrado.');
    if (!player.isHost) {
      throw new Error('Solo el Administrador puede modificar la cantidad de cartones autorizados.');
    }

    const target = clampCardCount(cardCount);
    if (target > player.cards.length) {
      const shortId = player.id.slice(0, 4).toUpperCase();
      for (let i = player.cards.length + 1; i <= target; i++) {
        const serial = room.nextCardSerial++;
        player.cards.push(
          generateUniqueCard(room.existingCardSignatures, i, shortId, {
            serial,
            gameDate: room.gameDate,
            roomCode: room.code,
            playerName: player.name
          })
        );
      }
    } else if (target < player.cards.length) {
      player.cards = player.cards.slice(0, target);
    }

    this.emitPlayerCards(player);
    this.emitRoomState(room);
    return player.cards;
  }

  updateSettings(socketId, newSettings = {}) {
    const session = this.socketToSession.get(socketId);
    if (!session) throw new Error('Sesión no encontrada.');
    const room = this.rooms.get(session.code);
    if (!room) throw new Error('Sala no encontrada.');
    if (room.hostId !== session.playerId) throw new Error('Solo el anfitrión puede cambiar la configuración.');

    if (room.status === 'lobby') {
      if (newSettings.maxPlayers !== undefined) {
        const nextMax = clampPlayers(newSettings.maxPlayers);
        room.settings.maxPlayers = Math.max(nextMax, room.players.size);
      }
      if (newSettings.pattern && PATTERNS[newSettings.pattern]) {
        room.settings.pattern = newSettings.pattern;
      }
      if (newSettings.gameDate && room.roundNumber === 1) {
        room.gameDate = String(newSettings.gameDate).slice(0, 10);
        for (const player of room.players.values()) {
          for (const card of player.cards) {
            card.gameDate = room.gameDate;
          }
          this.emitPlayerCards(player);
        }
      }
    }

    const prevInterval = room.settings.autoIntervalMs;
    if (newSettings.drawMode === 'manual' || newSettings.drawMode === 'auto') {
      room.settings.drawMode = newSettings.drawMode;
      if (room.settings.drawMode === 'manual') {
        this.stopAutoTimer(room);
      }
    }

    if (newSettings.autoIntervalMs !== undefined) {
      room.settings.autoIntervalMs = clampInterval(newSettings.autoIntervalMs);
      if (room.autoTimer && prevInterval !== room.settings.autoIntervalMs) {
        this.startAutoTimer(room);
      }
    }

    this.emitRoomState(room);
  }

  startGame(socketId) {
    const session = this.socketToSession.get(socketId);
    if (!session) throw new Error('Sesión no encontrada.');
    const room = this.rooms.get(session.code);
    if (!room) throw new Error('Sala no encontrada.');
    if (room.hostId !== session.playerId) throw new Error('Solo el anfitrión puede iniciar la partida.');
    if (room.status !== 'lobby') throw new Error('La partida ya está en curso.');
    if (room.players.size < 1) throw new Error('Debe haber al menos 1 jugador en la sala.');

    room.status = 'playing';
    room.deck = createShuffledDeck();
    room.drawnBalls = [];
    room.drawnSet = new Set();
    room.winner = null;
    room.firstEligibleWinner = null;
    const isSuper = room.settings.pattern === 'super_bingo';
    room.lastNotice = {
      type: 'info',
      text: isSuper
        ? `🏆 ¡INICIA EL SUPER BINGO (Premio Mayor - Cartón Lleno)! Partida #${room.roundNumber} — 1 solo ganador garantizado.`
        : `¡Inicia la Partida #${room.roundNumber} (${PATTERNS[room.settings.pattern].name})! Modo Ganador Único activo.`
    };

    if (room.settings.drawMode === 'auto') {
      this.drawBallInternal(room);
      this.startAutoTimer(room);
    }

    this.emitRoomState(room);
  }

  drawBallManual(socketId) {
    const session = this.socketToSession.get(socketId);
    if (!session) throw new Error('Sesión no encontrada.');
    const room = this.rooms.get(session.code);
    if (!room) throw new Error('Sala no encontrada.');
    if (room.hostId !== session.playerId) throw new Error('Solo el anfitrión puede sacar balotas.');
    if (room.status !== 'playing') throw new Error('La partida no está activa.');

    const ball = this.drawBallInternal(room);
    this.emitRoomState(room);
    return ball;
  }

  toggleAutoDraw(socketId, shouldRun) {
    const session = this.socketToSession.get(socketId);
    if (!session) throw new Error('Sesión no encontrada.');
    const room = this.rooms.get(session.code);
    if (!room) throw new Error('Sala no encontrada.');
    if (room.hostId !== session.playerId) throw new Error('Solo el anfitrión controla el sorteo automático.');
    if (room.status !== 'playing') throw new Error('La partida no está activa.');

    if (shouldRun) {
      room.settings.drawMode = 'auto';
      this.startAutoTimer(room);
    } else {
      this.stopAutoTimer(room);
    }

    this.emitRoomState(room);
  }

  getWinningPlayersForSet(room, drawnSet) {
    const winners = [];
    for (const player of room.players.values()) {
      for (const card of player.cards) {
        const res = validateCardWin(card, drawnSet, room.settings.pattern);
        if (res.isWin) {
          winners.push({ player, card, winningCells: res.winningCells });
          break; // Count each distinct player once
        }
      }
    }
    return winners;
  }

  pickAntiTieBall(room) {
    // Scan shuffled deck from the end to find a ball that never creates a multi-player tie
    let bestIndex = room.deck.length - 1;
    let bestWinnerCount = Infinity;

    for (let i = room.deck.length - 1; i >= 0; i--) {
      const candidate = room.deck[i];
      room.drawnSet.add(candidate);
      const winners = this.getWinningPlayersForSet(room, room.drawnSet);
      room.drawnSet.delete(candidate);

      if (winners.length <= 1) {
        bestIndex = i;
        bestWinnerCount = winners.length;
        break;
      }

      if (winners.length < bestWinnerCount) {
        bestWinnerCount = winners.length;
        bestIndex = i;
      }
    }

    const [chosen] = room.deck.splice(bestIndex, 1);
    return chosen;
  }

  finalizeSingleWinner(room, player, card, winningCells, reasonText) {
    if (room.winner) return room.winner; // Atomic single-winner lock
    this.stopAutoTimer(room);
    room.status = 'finished';
    const patternObj = PATTERNS[room.settings.pattern] || PATTERNS.line;
    room.winner = {
      playerId: player.id,
      playerName: player.name,
      cardId: card.id,
      cardNumber: card.number,
      serial: card.serial,
      serialFormatted: card.serialFormatted,
      gameDate: card.gameDate || room.gameDate,
      roundNumber: room.roundNumber,
      pattern: room.settings.pattern,
      patternName: patternObj.name,
      isSuperBingo: Boolean(patternObj.isSuperBingo),
      winningCells,
      grid: card.grid,
      totalBallsDrawn: room.drawnBalls.length,
      claimedAt: Date.now()
    };
    room.roundHistory.push({
      roundNumber: room.roundNumber,
      pattern: room.settings.pattern,
      patternName: patternObj.name,
      isSuperBingo: Boolean(patternObj.isSuperBingo),
      winnerName: player.name,
      serialFormatted: card.serialFormatted,
      totalBallsDrawn: room.drawnBalls.length
    });
    room.lastNotice = {
      type: 'success',
      text:
        reasonText ||
        (patternObj.isSuperBingo
          ? `🏆 ¡SUPER BINGO VÁLIDO! Ganador único del Premio Mayor: ${player.name} (Cartón Nº ${card.serialFormatted}).`
          : `¡BINGO VÁLIDO! Ganador único Partida #${room.roundNumber}: ${player.name} (Cartón Nº ${card.serialFormatted}).`)
    };
    return room.winner;
  }

  drawBallInternal(room) {
    if (room.status !== 'playing' || room.winner) {
      this.stopAutoTimer(room);
      return null;
    }

    if (room.deck.length === 0) {
      this.stopAutoTimer(room);
      // Guarantee there is ALWAYS 1 winner if the deck ever finishes without a manual claim
      if (room.firstEligibleWinner) {
        const { player, card, winningCells } = room.firstEligibleWinner;
        this.finalizeSingleWinner(
          room,
          player,
          card,
          winningCells,
          `¡Fin del bombo! Ganador único automático: ${player.name} (Cartón #${card.number}).`
        );
      } else {
        const currentWinners = this.getWinningPlayersForSet(room, room.drawnSet);
        if (currentWinners.length > 0) {
          const first = currentWinners[0];
          this.finalizeSingleWinner(
            room,
            first.player,
            first.card,
            first.winningCells,
            `¡Fin del bombo! Ganador único automático: ${first.player.name} (Cartón #${first.card.number}).`
          );
        } else {
          room.status = 'finished';
        }
      }
      return null;
    }

    const nextNumber = this.pickAntiTieBall(room);
    const ball = {
      ...getBallInfo(nextNumber),
      drawnAt: Date.now()
    };
    room.drawnBalls.push(ball);
    room.drawnSet.add(nextNumber);
    room.lastNotice = null;

    // Record the very first eligible single winner as soon as one appears
    if (!room.firstEligibleWinner) {
      const eligible = this.getWinningPlayersForSet(room, room.drawnSet);
      if (eligible.length >= 1) {
        room.firstEligibleWinner = eligible[0];
      }
    }

    // If this was the 75th ball and nobody claimed yet, guarantee a single winner immediately
    if (room.deck.length === 0) {
      this.stopAutoTimer(room);
      if (!room.winner && room.firstEligibleWinner) {
        const { player, card, winningCells } = room.firstEligibleWinner;
        this.finalizeSingleWinner(
          room,
          player,
          card,
          winningCells,
          `¡Última balota! Ganador único verificado: ${player.name} (Cartón #${card.number}).`
        );
      }
    }
    return ball;
  }

  startAutoTimer(room) {
    this.stopAutoTimer(room);
    room.autoTimer = setInterval(() => {
      if (room.status !== 'playing') {
        this.stopAutoTimer(room);
        return;
      }
      this.drawBallInternal(room);
      this.emitRoomState(room);
    }, room.settings.autoIntervalMs);
  }

  stopAutoTimer(room) {
    if (room.autoTimer) {
      clearInterval(room.autoTimer);
      room.autoTimer = null;
    }
  }

  claimBingo(socketId, cardId) {
    const session = this.socketToSession.get(socketId);
    if (!session) throw new Error('Sesión no encontrada.');
    const room = this.rooms.get(session.code);
    if (!room) throw new Error('Sala no encontrada.');
    if (room.winner || room.status !== 'playing') {
      throw new Error(
        room.winner
          ? `Ya hay un ganador único: ${room.winner.playerName}.`
          : 'La partida no está activa.'
      );
    }

    const player = room.players.get(session.playerId);
    if (!player) throw new Error('Jugador no encontrado.');

    const card = cardId
      ? player.cards.find((c) => c.id === cardId)
      : player.cards.find((c) => validateCardWin(c, room.drawnSet, room.settings.pattern).isWin);

    if (!card) {
      room.lastNotice = {
        type: 'error',
        text: `¡Falso Bingo! ${player.name} reclamó Bingo pero ningún cartón cumple el patrón aún.`
      };
      this.emitRoomState(room);
      return { valid: false };
    }

    const result = validateCardWin(card, room.drawnSet, room.settings.pattern);
    if (!result.isWin) {
      room.lastNotice = {
        type: 'error',
        text: `¡Falso Bingo! El Cartón #${card.number} de ${player.name} aún no completa ${PATTERNS[room.settings.pattern].name}.`
      };
      this.emitRoomState(room);
      return { valid: false };
    }

    const winner = this.finalizeSingleWinner(room, player, card, result.winningCells);
    this.emitRoomState(room);
    return { valid: true, winner };
  }

  resetRoom(socketId, options = {}) {
    const session = this.socketToSession.get(socketId);
    if (!session) throw new Error('Sesión no encontrada.');
    const room = this.rooms.get(session.code);
    if (!room) throw new Error('Sala no encontrada.');
    if (room.hostId !== session.playerId) throw new Error('Solo el anfitrión puede iniciar la siguiente partida.');

    this.stopAutoTimer(room);

    if (options.pattern && PATTERNS[options.pattern]) {
      room.settings.pattern = options.pattern;
    }

    // Increment round number on the SAME date while KEEPING every player's EXACT SAME cards!
    room.roundNumber += 1;
    room.deck = createShuffledDeck();
    room.drawnBalls = [];
    room.drawnSet = new Set();
    room.winner = null;
    room.firstEligibleWinner = null;

    if (options.startImmediately) {
      room.status = 'playing';
      const isSuper = room.settings.pattern === 'super_bingo';
      room.lastNotice = {
        type: 'info',
        text: isSuper
          ? `🏆 ¡INICIA EL SUPER BINGO (Premio Mayor - Cartón Lleno)! Partida #${room.roundNumber} con los mismos cartones.`
          : `¡Inicia la Partida #${room.roundNumber} (${PATTERNS[room.settings.pattern].name}) con tus mismos cartones!`
      };
      if (room.settings.drawMode === 'auto') {
        this.drawBallInternal(room);
        this.startAutoTimer(room);
      }
    } else {
      room.status = 'lobby';
      room.lastNotice = {
        type: 'info',
        text: `Partida #${room.roundNumber} lista para la fecha ${room.gameDate}. Todos conservan sus mismos cartones.`
      };
    }

    this.emitRoomState(room);
  }

  handleDisconnect(socketId) {
    this.cancelJoinRequest(socketId);
    const session = this.socketToSession.get(socketId);
    if (!session) return;
    this.socketToSession.delete(socketId);

    const room = this.rooms.get(session.code);
    if (!room) return;

    const player = room.players.get(session.playerId);
    if (player && player.socketId === socketId) {
      player.connected = false;
      player.socketId = null;
      this.emitRoomState(room);
    }

    // Cleanup empty rooms where everyone disconnected for > 15 minutes
    const anyConnected = Array.from(room.players.values()).some((p) => p.connected);
    if (!anyConnected) {
      this.stopAutoTimer(room);
    }
  }
}
