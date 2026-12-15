import React, { useEffect, useState } from 'react';
import {
  Copy,
  Check,
  Crown,
  Users,
  Layers,
  Play,
  Sliders,
  Share2,
  LogOut,
  MessageCircle,
  Calendar,
  Trophy
} from 'lucide-react';
import { PATTERNS, getPatternLabel } from '../utils/bingoHelpers';
import { formatDisplayDate } from '../utils/cardQrPdf';
import BingoCard from './BingoCard';

export default function LobbyView({
  room,
  playerId,
  cards,
  baseOrigin,
  onSetCardCount,
  onUpdateSettings,
  onStartGame,
  onLeaveRoom,
  onOpenPrintView,
  onApproveRequest,
  onRejectRequest
}) {
  const [copied, setCopied] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [baseShareOrigin, setBaseShareOrigin] = useState(window.location.origin);
  const [requestCardCounts, setRequestCardCounts] = useState({});
  const isHost = room.hostId === playerId;
  const currentPlayer = room.players.find((p) => p.id === playerId);
  const myCardCount = currentPlayer?.cardCount || cards.length || 1;
  const pendingRequests = room.pendingRequests || [];

  // Sonido de campanita al Administrador cuando llega una nueva solicitud de ingreso
  useEffect(() => {
    if (!isHost || pendingRequests.length === 0) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [660, 880].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.12);
        gain.gain.setValueAtTime(0.18, now + idx * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.12);
        osc.stop(now + idx * 0.12 + 0.25);
      });
    } catch {}
  }, [isHost, pendingRequests.length]);

  useEffect(() => {
    const isLocalhost =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (!isLocalhost) return;
    fetch('/api/network-info')
      .then((r) => r.json())
      .then((info) => {
        if (info?.lanUrl) setBaseShareOrigin(info.lanUrl);
      })
      .catch(() => {});
  }, []);

  const shareUrl = `${baseShareOrigin}${window.location.pathname}?sala=${room.code}`;

  const handleShareWhatsApp = () => {
    const text = [
      `🎱 *BINGO ROSA BLANCA — La Playa de Belén*`,
      `📅 *Fecha:* ${formatDisplayDate(room.gameDate)} • *Partida #${room.roundNumber || 1}*`,
      `🔑 *Código de sala:* ${room.code}`,
      `🏆 *Figura:* ${getPatternLabel(room.settings.pattern)}`,
      ``,
      `📲 *Entra desde Android, iPhone o PC aquí:*`,
      shareUrl,
      ``,
      `💡 _Tip: Al abrir el enlace en tu celular, puedes instalarlo como App y descargar tus cartones en PDF con QR._`
    ].join('\n');
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  const copyInviteLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {}
  };

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
          <div className="flex flex-wrap items-center gap-4">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Código de Sala
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-2xl font-black tracking-[0.2em] text-amber-400">
                  {room.code}
                </span>
                <button
                  type="button"
                  onClick={copyCode}
                  className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700 hover:text-white"
                  title="Copiar código"
                >
                  {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="h-9 w-px bg-slate-800 hidden sm:block" />

            <div>
              <div className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Calendar className="h-3.5 w-3.5 text-amber-400" /> Fecha de Juego
              </div>
              <div className="mt-0.5 flex items-center gap-2">
                <span className="text-base font-black text-white">
                  {formatDisplayDate(room.gameDate)}
                </span>
                <span className="rounded-md bg-indigo-500/20 px-2 py-0.5 text-xs font-bold text-indigo-300">
                  Partida #{room.roundNumber || 1}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleShareWhatsApp}
              className="flex items-center gap-1.5 rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-black text-slate-950 shadow-md shadow-emerald-500/20 transition hover:bg-emerald-400 active:scale-95"
            >
              <MessageCircle className="h-4 w-4" />
              Enviar por WhatsApp
            </button>
            <button
              type="button"
              onClick={copyInviteLink}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-700"
            >
              {copiedLink ? <Check className="h-4 w-4 text-emerald-400" /> : <Share2 className="h-4 w-4" />}
              {copiedLink ? '¡Enlace copiado!' : 'Copiar enlace'}
            </button>
            <button
              type="button"
              onClick={onLeaveRoom}
              className="flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-bold text-rose-300 hover:bg-rose-500/20"
            >
              <LogOut className="h-4 w-4" />
              Salir
            </button>
          </div>
        </div>

        {/* Main Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Column: Players & Settings */}
          <div className="space-y-5 lg:col-span-5">
            {/* Summary Stats */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Users className="h-4 w-4 text-sky-400" /> Jugadores
                </div>
                <div className="mt-1 text-2xl font-black text-white">
                  {room.players.length}{' '}
                  <span className="text-sm font-semibold text-slate-500">/ {room.settings.maxPlayers}</span>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                <div className="flex items-center gap-2 text-xs text-slate-400">
                  <Layers className="h-4 w-4 text-amber-400" /> Cartones en Juego
                </div>
                <div className="mt-1 text-2xl font-black text-white">{room.totalCards}</div>
              </div>
            </div>

            {/* Panel exclusivo del Administrador: Solicitudes de Pago / Autorización */}
            {isHost && (
              <div
                className={`rounded-2xl border p-4 ${
                  pendingRequests.length > 0
                    ? 'border-amber-400/60 bg-amber-500/10 shadow-[0_0_25px_rgba(251,191,36,0.18)]'
                    : 'border-slate-800 bg-slate-900/80'
                }`}
              >
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-black uppercase tracking-wider text-amber-300">
                    🔔 Solicitudes por Autorizar ({pendingRequests.length})
                  </h2>
                  {pendingRequests.length > 0 && (
                    <span className="animate-pulse rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950">
                      NUEVA
                    </span>
                  )}
                </div>

                {pendingRequests.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    Cuando un jugador solicite entrar a la sala, aparecerá aquí para que pactes el
                    pago y autorices su ingreso.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {pendingRequests.map((req) => {
                      const chosenCards = requestCardCounts[req.id] ?? req.cardCount;
                      const cleanPhoneDigits = String(req.phone || '').replace(/\D/g, '');
                      return (
                        <div
                          key={req.id}
                          className="rounded-xl border border-amber-400/30 bg-slate-950/90 p-3 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-extrabold text-white">{req.name}</div>
                              <div className="text-xs text-slate-400">
                                Pidió{' '}
                                <span className="font-bold text-amber-300">
                                  {req.cardCount} {req.cardCount === 1 ? 'cartón' : 'cartones'}
                                </span>
                                {req.phone ? ` • 📞 ${req.phone}` : ''}
                              </div>
                              {req.email && (
                                <div className="text-[11px] text-cyan-300 truncate">
                                  ✉️ {req.email}
                                </div>
                              )}
                            </div>
                            {cleanPhoneDigits.length >= 7 && (
                              <a
                                href={`https://wa.me/${
                                  cleanPhoneDigits.length === 10
                                    ? '57' + cleanPhoneDigits
                                    : cleanPhoneDigits
                                }?text=${encodeURIComponent(
                                  `Hola ${req.name}, recibí tu solicitud para jugar BINGO Rosa Blanca (Sala ${room.code}, ${chosenCards} cartón(es)). ¡Pactemos el pago para activar tus cartones!`
                                )}`}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-500/30"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                WhatsApp
                              </a>
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-slate-400">Cartones a autorizar:</span>
                            <select
                              value={chosenCards}
                              onChange={(e) =>
                                setRequestCardCounts((prev) => ({
                                  ...prev,
                                  [req.id]: Number(e.target.value)
                                }))
                              }
                              className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 font-bold text-amber-300"
                            >
                              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                                <option key={n} value={n}>
                                  {n} {n === 1 ? 'cartón' : 'cartones'}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => onApproveRequest?.(req.id, chosenCards)}
                              className="rounded-xl bg-emerald-500 py-2 text-xs font-black text-slate-950 transition hover:bg-emerald-400 active:scale-95"
                            >
                              ✅ Autorizar (Pago OK)
                            </button>
                            <button
                              type="button"
                              onClick={() => onRejectRequest?.(req.id)}
                              className="rounded-xl border border-rose-500/40 bg-rose-500/15 py-2 text-xs font-bold text-rose-300 transition hover:bg-rose-500/25 active:scale-95"
                            >
                              ❌ Rechazar
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Players List */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
              <h2 className="mb-3 text-sm font-bold uppercase tracking-wider text-slate-300">
                Jugadores en Sala
              </h2>
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {room.players.map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2.5 ${
                      p.id === playerId
                        ? 'border-indigo-500/40 bg-indigo-500/10'
                        : 'border-slate-800 bg-slate-950/60'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                          p.connected ? 'bg-emerald-400' : 'bg-slate-600'
                        }`}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-semibold text-white">
                            {p.name}
                            {p.id === playerId && (
                              <span className="ml-1.5 text-xs text-indigo-300">(Tú)</span>
                            )}
                          </span>
                          {p.isHost && <Crown className="h-4 w-4 shrink-0 text-amber-400" />}
                        </div>
                        {isHost && !p.isHost && (p.phone || p.email) && (
                          <div className="truncate text-[11px] text-slate-400">
                            {p.phone ? `📞 ${p.phone}` : ''}
                            {p.phone && p.email ? ' • ' : ''}
                            {p.email ? `✉️ ${p.email}` : ''}
                          </div>
                        )}
                      </div>
                    </div>
                    <span className="rounded-lg bg-slate-800 px-2 py-0.5 text-xs font-bold text-slate-300">
                      {p.cardCount} {p.cardCount === 1 ? 'cartón' : 'cartones'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Host Settings / Read-only Settings */}
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-slate-300">
                <Sliders className="h-4 w-4 text-amber-400" />
                Reglas de la Sala
              </div>

              {isHost ? (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Máx. Jugadores</label>
                      <input
                        type="number"
                        min={Math.max(2, room.players.length)}
                        max={100}
                        value={room.settings.maxPlayers}
                        onChange={(e) =>
                          onUpdateSettings({ maxPlayers: Number(e.target.value) || 2 })
                        }
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-bold text-white"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Figura</label>
                      <select
                        value={room.settings.pattern}
                        onChange={(e) => onUpdateSettings({ pattern: e.target.value })}
                        className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm font-bold text-white"
                      >
                        {PATTERNS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ drawMode: 'manual' })}
                      className={`rounded-xl border py-2 text-xs font-bold ${
                        room.settings.drawMode === 'manual'
                          ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                          : 'border-slate-800 bg-slate-950 text-slate-400'
                      }`}
                    >
                      Sorteo Manual
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSettings({ drawMode: 'auto' })}
                      className={`rounded-xl border py-2 text-xs font-bold ${
                        room.settings.drawMode === 'auto'
                          ? 'border-emerald-400 bg-emerald-400/15 text-emerald-300'
                          : 'border-slate-800 bg-slate-950 text-slate-400'
                      }`}
                    >
                      Automático ({room.settings.autoIntervalMs / 1000}s)
                    </button>
                  </div>

                  {room.settings.drawMode === 'auto' && (
                    <div>
                      <div className="mb-1 flex justify-between text-xs text-slate-400">
                        <span>Intervalo automático</span>
                        <span className="font-bold text-emerald-300">
                          {room.settings.autoIntervalMs / 1000}s
                        </span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={15}
                        value={Math.round(room.settings.autoIntervalMs / 1000)}
                        onChange={(e) =>
                          onUpdateSettings({ autoIntervalMs: Number(e.target.value) * 1000 })
                        }
                        className="w-full accent-emerald-400"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={onStartGame}
                    className={`mt-2 flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-base font-black text-slate-950 shadow-lg transition hover:brightness-110 active:scale-[0.99] ${
                      room.settings.pattern === 'super_bingo'
                        ? 'bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-500 shadow-amber-500/30'
                        : 'bg-gradient-to-r from-emerald-400 to-teal-500 shadow-emerald-500/20'
                    }`}
                  >
                    <Play className="h-5 w-5 fill-slate-950" />
                    {room.settings.pattern === 'super_bingo'
                      ? `Iniciar 🏆 SUPER BINGO (Partida #${room.roundNumber || 1})`
                      : `Iniciar Partida #${room.roundNumber || 1} (${room.players.length} ${
                          room.players.length === 1 ? 'jugador' : 'jugadores'
                        })`}
                  </button>
                </div>
              ) : (
                <div className="space-y-2 text-sm text-slate-300">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Figura ganadora:</span>
                    <span className="font-bold text-amber-300">
                      {getPatternLabel(room.settings.pattern)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Modo de sorteo:</span>
                    <span className="font-bold text-white">
                      {room.settings.drawMode === 'auto'
                        ? `Automático (cada ${room.settings.autoIntervalMs / 1000}s)`
                        : 'Manual (Anfitrión)'}
                    </span>
                  </div>
                  <div className="mt-3 rounded-xl bg-slate-950 p-3 text-center text-xs text-slate-400">
                    Esperando a que el anfitrión inicie la partida...
                  </div>
                </div>
              )}
            </div>
            {/* Round History for this Date */}
            {room.roundHistory?.length > 0 && (
              <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
                <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-400">
                  <Trophy className="h-4 w-4" /> Ganadores del {formatDisplayDate(room.gameDate)}
                </div>
                <div className="space-y-1.5">
                  {room.roundHistory.map((h) => (
                    <div
                      key={h.roundNumber}
                      className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs ${
                        h.isSuperBingo
                          ? 'border-amber-400/40 bg-amber-400/10'
                          : 'border-slate-800 bg-slate-950/60'
                      }`}
                    >
                      <div>
                        <span className="font-bold text-white">Partida #{h.roundNumber}:</span>{' '}
                        <span className="text-slate-300">{h.patternName}</span>
                      </div>
                      <div className="text-right">
                        <span className="font-bold text-amber-300">{h.winnerName}</span>{' '}
                        <span className="text-slate-400">(Nº {h.serialFormatted})</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column: My Cards Selector & Preview */}
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold uppercase tracking-wider text-slate-200">
                    {isHost ? 'Elige tus Cartones (1 a 10)' : 'Tus Cartones Autorizados'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {isHost
                      ? 'Cada cartón es único en la sala. Puedes ajustar antes de empezar.'
                      : '✅ Acceso y cartones autorizados por el Administrador.'}
                  </p>
                </div>
                <span className="rounded-xl bg-indigo-500/20 px-3 py-1 text-xs font-bold text-indigo-300">
                  {myCardCount} {myCardCount === 1 ? 'cartón activo' : 'cartones activos'}
                </span>
              </div>

              {isHost && (
                <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                  {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => onSetCardCount(n)}
                      className={`rounded-xl py-2 text-sm font-bold transition ${
                        myCardCount === n
                          ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Cards Preview */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {cards.map((card) => (
                <BingoCard
                  key={card.id}
                  card={card}
                  roomMeta={{
                    roomCode: room.code,
                    gameDate: room.gameDate,
                    pattern: room.settings.pattern,
                    playerName: currentPlayer?.name,
                    baseOrigin: baseOrigin || baseShareOrigin
                  }}
                  drawnSet={new Set()}
                  manualMarks={new Set()}
                  autoMark={false}
                  compact={cards.length > 2}
                  onOpenPrintView={onOpenPrintView}
                  disabled
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
