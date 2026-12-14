import React, { useState } from 'react';
import { Users, Play, LogIn, Layers, Sliders, Calendar, MessageCircle } from 'lucide-react';
import { PATTERNS } from '../utils/bingoHelpers';

function getTodayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function HomeView({
  initialRoomCode = '',
  baseOrigin = window.location.origin,
  onCreateRoom,
  onJoinRoom,
  loading
}) {
  const [tab, setTab] = useState(initialRoomCode ? 'join' : 'create');
  const [name, setName] = useState('');
  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [cardCount, setCardCount] = useState(1);

  // Host settings
  const [gameDate, setGameDate] = useState(getTodayIso());
  const [maxPlayers, setMaxPlayers] = useState(20);
  const [pattern, setPattern] = useState('line');
  const [drawMode, setDrawMode] = useState('manual');
  const [autoIntervalSec, setAutoIntervalSec] = useState(5);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (tab === 'create') {
      onCreateRoom({
        name: name.trim(),
        cardCount,
        settings: {
          gameDate,
          maxPlayers,
          pattern,
          drawMode,
          autoIntervalMs: autoIntervalSec * 1000
        }
      });
    } else {
      if (!roomCode.trim()) return;
      onJoinRoom({
        code: roomCode.trim().toUpperCase(),
        name: name.trim(),
        cardCount
      });
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-950 via-slate-900 to-slate-950 px-4 py-8 flex items-center justify-center">
      <div className="w-full max-w-lg">
        {/* Brand Header */}
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 h-20 w-20 overflow-hidden rounded-full border-2 border-amber-400/70 bg-white p-1 shadow-xl shadow-amber-500/20">
            <img
              src="/rosa-blanca.jpg"
              alt="BINGO Rosa Blanca - La Playa de Belén"
              className="h-full w-full rounded-full object-contain"
            />
          </div>
          <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">
            BINGO <span className="text-amber-400">ROSA BLANCA</span>
          </h1>
          <p className="mt-1 text-xs font-semibold uppercase tracking-widest text-slate-400">
            La Playa de Belén • Norte de Santander
          </p>
          <p className="mt-1.5 text-xs text-slate-400">
            Android, iPhone y PC • Hasta 10 cartones con QR/PDF • 🏆 Super Bingo
          </p>
          <button
            type="button"
            onClick={() => {
              const text = [
                '🎱 *App BINGO ROSA BLANCA — La Playa de Belén*',
                '📲 Abre este enlace en tu celular Android o iPhone para jugar e instalar la App:',
                baseOrigin
              ].join('\n');
              window.open(
                `https://wa.me/?text=${encodeURIComponent(text)}`,
                '_blank',
                'noopener,noreferrer'
              );
            }}
            className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-bold text-emerald-300 transition hover:bg-emerald-500/25"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            Compartir App por WhatsApp
          </button>
        </div>

        {/* Main Card */}
        <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-5 shadow-2xl sm:p-6">
          {/* Tabs */}
          <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-2xl bg-slate-950 p-1.5">
            <button
              type="button"
              onClick={() => setTab('create')}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${
                tab === 'create'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Play className="h-4 w-4" />
              Crear Sala
            </button>
            <button
              type="button"
              onClick={() => setTab('join')}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${
                tab === 'join'
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <LogIn className="h-4 w-4" />
              Unirse a Sala
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Player Name */}
            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                Tu Nombre
              </label>
              <input
                type="text"
                required
                maxLength={24}
                placeholder="Ej. Carlos, María..."
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-base text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
              />
            </div>

            {/* Room Code (Join only) */}
            {tab === 'join' && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Código de Sala
                </label>
                <input
                  type="text"
                  required
                  maxLength={8}
                  placeholder="Ej. BNG4K2"
                  value={roomCode}
                  onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-center font-mono text-xl font-black tracking-[0.25em] text-amber-300 uppercase placeholder-slate-600 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                />
              </div>
            )}

            {/* Cards Selector (1 - 10) */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-400">
                  <Layers className="h-3.5 w-3.5 text-amber-400" />
                  Tus Cartones (1 a 10)
                </label>
                <span className="rounded-lg bg-amber-400/15 px-2.5 py-0.5 text-xs font-bold text-amber-300">
                  {cardCount} {cardCount === 1 ? 'cartón' : 'cartones'}
                </span>
              </div>
              <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCardCount(n)}
                    className={`rounded-xl py-2 text-sm font-bold transition ${
                      cardCount === n
                        ? 'bg-indigo-500 text-white shadow-md shadow-indigo-500/30'
                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {/* Host Settings (Create only) */}
            {tab === 'create' && (
              <div className="space-y-4 rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
                  <Sliders className="h-3.5 w-3.5 text-amber-400" />
                  Configuración de la Partida
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {/* Game Date */}
                  <div>
                    <label className="mb-1 flex items-center gap-1 text-xs text-slate-400">
                      <Calendar className="h-3.5 w-3.5 text-amber-400" /> Fecha del Juego
                    </label>
                    <input
                      type="date"
                      required
                      value={gameDate}
                      onChange={(e) => setGameDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>

                  {/* Max Players */}
                  <div>
                    <label className="mb-1 flex items-center gap-1 text-xs text-slate-400">
                      <Users className="h-3.5 w-3.5" /> Posibles Jugadores
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={100}
                      value={maxPlayers}
                      onChange={(e) => setMaxPlayers(Number(e.target.value) || 2)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
                    />
                  </div>
                </div>

                {/* Winning Pattern */}
                <div>
                  <label className="mb-1 block text-xs text-slate-400">Figura de la Partida #1</label>
                  <select
                    value={pattern}
                    onChange={(e) => setPattern(e.target.value)}
                    className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-bold text-white focus:border-amber-400 focus:outline-none"
                  >
                    {PATTERNS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Draw Mode */}
                <div>
                  <label className="mb-1.5 block text-xs text-slate-400">Modo de Sorteo</label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDrawMode('manual')}
                      className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        drawMode === 'manual'
                          ? 'border-amber-400 bg-amber-400/15 text-amber-300'
                          : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      Manual (Anfitrión)
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawMode('auto')}
                      className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        drawMode === 'auto'
                          ? 'border-emerald-400 bg-emerald-400/15 text-emerald-300'
                          : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      Automático (Temporizador)
                    </button>
                  </div>
                </div>

                {drawMode === 'auto' && (
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-slate-400">
                      <span>Velocidad del bombo</span>
                      <span className="font-bold text-emerald-300">Cada {autoIntervalSec}s</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={15}
                      value={autoIntervalSec}
                      onChange={(e) => setAutoIntervalSec(Number(e.target.value))}
                      className="w-full accent-emerald-400"
                    />
                  </div>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 py-3.5 text-base font-black text-slate-950 shadow-lg shadow-amber-500/25 transition hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
            >
              {loading
                ? 'Conectando...'
                : tab === 'create'
                ? 'Crear Sala y Entrar al Lobby'
                : 'Unirme a la Sala'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
