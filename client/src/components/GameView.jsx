import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  Play,
  Pause,
  Dices,
  Sparkles,
  Grid,
  ArrowUpDown,
  Trophy,
  RotateCcw,
  Users,
  CheckSquare,
  Square,
  X,
  LogOut
} from 'lucide-react';
import {
  COLUMNS,
  COLUMN_STYLES,
  PATTERNS,
  evaluateCardProgress,
  getPatternLabel,
  speakBall
} from '../utils/bingoHelpers';
import { formatDisplayDate } from '../utils/cardQrPdf';
import BingoCard from './BingoCard';

export default function GameView({
  room,
  playerId,
  cards,
  baseOrigin,
  onDrawManual,
  onToggleAuto,
  onUpdateSettings,
  onClaimBingo,
  onResetRoom,
  onLeaveRoom,
  onOpenPrintView,
  onVoiceSpeakingChange
}) {
  const isHost = room.hostId === playerId;
  const currentPlayer = room.players.find((p) => p.id === playerId);
  const [autoMark, setAutoMark] = useState(true);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [sortByClosest, setSortByClosest] = useState(true);
  const [compactView, setCompactView] = useState(cards.length >= 4);
  const [showBoardModal, setShowBoardModal] = useState(false);
  const [nextRoundPattern, setNextRoundPattern] = useState('line');

  const isSuperBingo = room.settings.pattern === 'super_bingo';

  // Manual marks per cardId -> Set<number>
  const [manualMarksByCard, setManualMarksByCard] = useState({});

  // Reset manual marks when a new round starts
  useEffect(() => {
    if (room.drawnBalls.length === 0) {
      setManualMarksByCard({});
    }
  }, [room.drawnBalls.length]);

  const drawnSet = useMemo(
    () => new Set(room.drawnBalls.map((b) => b.number)),
    [room.drawnBalls]
  );

  const lastBall = room.drawnBalls[room.drawnBalls.length - 1] || null;
  const recentBalls = useMemo(
    () => [...room.drawnBalls].reverse().slice(0, 8),
    [room.drawnBalls]
  );

  // Voice announcement + subtle mobile haptic vibration when a new ball arrives
  const lastSpokenRef = useRef(null);
  useEffect(() => {
    if (lastBall && lastSpokenRef.current !== lastBall.number) {
      lastSpokenRef.current = lastBall.number;
      if (voiceEnabled) {
        speakBall(lastBall, {
          onStart: () => onVoiceSpeakingChange?.(true),
          onEnd: () => onVoiceSpeakingChange?.(false)
        });
      }
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        navigator.vibrate(40);
      }
    }
  }, [lastBall, voiceEnabled, onVoiceSpeakingChange]);

  const handleToggleCell = (cardId, num) => {
    if (autoMark || room.status !== 'playing') return;
    // Allow toggling only if the ball was already drawn (prevents accidental wrong marks)
    if (!drawnSet.has(num)) return;
    setManualMarksByCard((prev) => {
      const nextSet = new Set(prev[cardId] || []);
      if (nextSet.has(num)) nextSet.delete(num);
      else nextSet.add(num);
      return { ...prev, [cardId]: nextSet };
    });
  };

  // Compute progress for each card
  const evaluatedCards = useMemo(() => {
    const list = cards.map((card) => {
      const activeSet = autoMark ? drawnSet : manualMarksByCard[card.id] || new Set();
      const { missing, isReady } = evaluateCardProgress(card, activeSet, room.settings.pattern);
      return { card, missing, isReady };
    });

    if (sortByClosest) {
      return [...list].sort((a, b) => {
        if (a.isReady !== b.isReady) return a.isReady ? -1 : 1;
        if (a.missing !== b.missing) return a.missing - b.missing;
        return a.card.number - b.card.number;
      });
    }
    return list;
  }, [cards, autoMark, drawnSet, manualMarksByCard, room.settings.pattern, sortByClosest]);

  const readyCard = evaluatedCards.find((c) => c.isReady);

  const renderMasterBoard = () => (
    <div className="space-y-1.5">
      {COLUMNS.map((letter, colIdx) => {
        const start = colIdx * 15 + 1;
        return (
          <div key={letter} className="flex items-center gap-1">
            <span
              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-xs font-black text-white ${COLUMN_STYLES[letter].bg}`}
            >
              {letter}
            </span>
            <div className="grid flex-1 grid-cols-15 gap-0.5" style={{ gridTemplateColumns: 'repeat(15, minmax(0, 1fr))' }}>
              {Array.from({ length: 15 }, (_, i) => start + i).map((num) => {
                const isCalled = drawnSet.has(num);
                const isLatest = lastBall?.number === num;
                return (
                  <div
                    key={num}
                    className={`flex h-6 items-center justify-center rounded text-[10px] font-bold ${
                      isLatest
                        ? 'bg-amber-400 text-slate-950 ring-1 ring-white'
                        : isCalled
                        ? 'bg-indigo-500/80 text-white'
                        : 'bg-slate-900 text-slate-600'
                    }`}
                  >
                    {num}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-950 pb-24 lg:pb-8">
      {/* Sticky Mobile/Desktop Top Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800 bg-slate-950/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-amber-400/15 px-2.5 py-1 font-mono text-xs font-black tracking-widest text-amber-400">
              {room.code}
            </span>
            <span className="rounded-lg bg-indigo-500/20 px-2 py-1 text-xs font-bold text-indigo-300">
              P#{room.roundNumber || 1}
            </span>
            <span
              className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                isSuperBingo
                  ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow'
                  : 'bg-slate-800 text-slate-200'
              }`}
            >
              {getPatternLabel(room.settings.pattern)}
            </span>
            <span className="hidden items-center gap-1 rounded-lg bg-slate-900 px-2 py-1 text-xs text-slate-400 sm:flex">
              <Users className="h-3.5 w-3.5" /> {room.players.length}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setAutoMark((v) => !v)}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                autoMark
                  ? 'bg-indigo-500/20 text-indigo-300 border border-indigo-500/40'
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
              title="Auto-marcar balotas cantadas"
            >
              {autoMark ? <CheckSquare className="h-3.5 w-3.5" /> : <Square className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">Auto-marcar</span>
            </button>

            <button
              type="button"
              onClick={() => setSortByClosest((v) => !v)}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                sortByClosest
                  ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
              title="Ordenar cartones más cercanos a Bingo primero"
            >
              <ArrowUpDown className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Ordenar</span>
            </button>

            <button
              type="button"
              onClick={() => setCompactView((v) => !v)}
              className={`flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                compactView
                  ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                  : 'bg-slate-800 text-slate-400 border border-slate-700'
              }`}
              title="Alternar vista compacta / amplia"
            >
              <Grid className="h-3.5 w-3.5" />
              <span className="hidden md:inline">{compactView ? 'Compacta' : 'Amplia'}</span>
            </button>

            <button
              type="button"
              onClick={() => setVoiceEnabled((v) => !v)}
              className="rounded-lg bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
              title={voiceEnabled ? 'Silenciar voz' : 'Activar voz'}
            >
              {voiceEnabled ? <Volume2 className="h-4 w-4 text-emerald-400" /> : <VolumeX className="h-4 w-4 text-slate-500" />}
            </button>

            <button
              type="button"
              onClick={() => setShowBoardModal(true)}
              className="rounded-lg bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-200 hover:bg-slate-700 lg:hidden"
            >
              1-75
            </button>

            <button
              type="button"
              onClick={onLeaveRoom}
              className="rounded-lg bg-rose-500/10 p-1.5 text-rose-400 hover:bg-rose-500/20"
              title="Salir de la sala"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Notice Banner */}
      {room.lastNotice && (
        <div
          className={`px-4 py-2 text-center text-xs font-bold ${
            room.lastNotice.type === 'error'
              ? 'bg-rose-500/20 text-rose-200 border-b border-rose-500/30'
              : room.lastNotice.type === 'success'
              ? 'bg-emerald-500/20 text-emerald-200 border-b border-emerald-500/30'
              : 'bg-indigo-500/20 text-indigo-200 border-b border-indigo-500/30'
          }`}
        >
          {room.lastNotice.text}
        </div>
      )}

      {/* Main Content */}
      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-4 px-3 pt-4 sm:px-4 lg:grid-cols-12">
        {/* Left Sidebar: Current Ball, Host Controls, Master Board (Desktop) */}
        <aside className="space-y-4 lg:col-span-4">
          {/* Current Ball & Recent Strip */}
          <div className="rounded-3xl border border-slate-800 bg-slate-900/90 p-4">
            <div className="flex items-center justify-between gap-4">
              {/* Big Ball */}
              <div className="flex items-center gap-4">
                <div
                  className={`flex h-20 w-20 shrink-0 flex-col items-center justify-center rounded-full border-4 shadow-xl transition-all ${
                    lastBall
                      ? `${COLUMN_STYLES[lastBall.letter].bg} border-white/80 text-white`
                      : 'border-slate-700 bg-slate-800 text-slate-500'
                  }`}
                >
                  {lastBall ? (
                    <>
                      <span className="text-xs font-black tracking-widest opacity-90">
                        {lastBall.letter}
                      </span>
                      <span className="text-3xl font-black leading-none">{lastBall.number}</span>
                    </>
                  ) : (
                    <Dices className="h-8 w-8" />
                  )}
                </div>
                <div>
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Última Balota
                  </div>
                  <div className="text-xl font-black text-white">
                    {lastBall ? lastBall.label : 'Esperando...'}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-400">
                    Salidas: <strong className="text-slate-200">{room.drawnBalls.length}</strong> / 75
                  </div>
                </div>
              </div>
            </div>

            {/* Recent Balls */}
            {recentBalls.length > 0 && (
              <div className="mt-4 border-t border-slate-800 pt-3">
                <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Recientes
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recentBalls.map((b, idx) => (
                    <span
                      key={b.number}
                      className={`rounded-lg border px-2 py-1 text-xs font-bold ${
                        idx === 0
                          ? 'border-amber-400 bg-amber-400/20 text-amber-300'
                          : COLUMN_STYLES[b.letter].badge
                      }`}
                    >
                      {b.label}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Host Controls */}
          {isHost && room.status === 'playing' && (
            <div className="rounded-3xl border border-amber-500/30 bg-slate-900/90 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black uppercase tracking-wider text-amber-400">
                  Control del Bombo (Anfitrión)
                </span>
                <div className="flex rounded-lg bg-slate-950 p-0.5 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ drawMode: 'manual' })}
                    className={`rounded-md px-2 py-1 ${
                      room.settings.drawMode === 'manual'
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-400'
                    }`}
                  >
                    Manual
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ drawMode: 'auto' })}
                    className={`rounded-md px-2 py-1 ${
                      room.settings.drawMode === 'auto'
                        ? 'bg-emerald-400 text-slate-950'
                        : 'text-slate-400'
                    }`}
                  >
                    Auto
                  </button>
                </div>
              </div>

              {room.settings.drawMode === 'manual' ? (
                <button
                  type="button"
                  onClick={onDrawManual}
                  disabled={room.remainingCount === 0}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 py-3.5 text-base font-black text-slate-950 shadow-lg shadow-amber-500/25 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
                >
                  <Dices className="h-5 w-5" />
                  Sacar Siguiente Balota
                </button>
              ) : (
                <div className="space-y-3">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onToggleAuto(!room.autoRunning)}
                      className={`flex flex-1 items-center justify-center gap-2 rounded-2xl py-3 text-sm font-black transition active:scale-[0.98] ${
                        room.autoRunning
                          ? 'bg-rose-500 text-white hover:bg-rose-400'
                          : 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                      }`}
                    >
                      {room.autoRunning ? (
                        <>
                          <Pause className="h-4 w-4" /> Pausar Auto
                        </>
                      ) : (
                        <>
                          <Play className="h-4 w-4 fill-slate-950" /> Iniciar Auto
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={onDrawManual}
                      className="rounded-2xl border border-slate-700 bg-slate-800 px-3.5 py-3 text-xs font-bold text-white hover:bg-slate-700"
                      title="Sacar una balota manualmente ahora"
                    >
                      +1 Ya
                    </button>
                  </div>

                  {/* Speed quick buttons */}
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-xs text-slate-400">Velocidad:</span>
                    <div className="flex gap-1">
                      {[3, 5, 7, 10].map((sec) => (
                        <button
                          key={sec}
                          type="button"
                          onClick={() => onUpdateSettings({ autoIntervalMs: sec * 1000 })}
                          className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                            room.settings.autoIntervalMs === sec * 1000
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'bg-slate-800 text-slate-400 hover:bg-slate-700'
                          }`}
                        >
                          {sec}s
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Master Board (Desktop visible) */}
          <div className="hidden rounded-3xl border border-slate-800 bg-slate-900/90 p-4 lg:block">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Tablero Maestro (1 - 75)
              </h3>
              <span className="text-xs text-slate-500">{room.remainingCount} restantes</span>
            </div>
            {renderMasterBoard()}
          </div>
        </aside>

        {/* Right Area: Player's 1-10 Cards */}
        <main className="lg:col-span-8">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-bold uppercase tracking-wider text-slate-300">
              Tus Cartones ({cards.length})
            </h2>
            {!autoMark && (
              <span className="text-xs text-amber-300">
                Toca los números cantados para marcarlos
              </span>
            )}
          </div>

          <div
            className={`grid gap-3 ${
              compactView
                ? 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-4'
                : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-3'
            }`}
          >
            {evaluatedCards.map(({ card, missing, isReady }) => (
              <BingoCard
                key={card.id}
                card={card}
                roomMeta={{
                  roomCode: room.code,
                  gameDate: room.gameDate,
                  pattern: room.settings.pattern,
                  playerName: currentPlayer?.name,
                  baseOrigin
                }}
                drawnSet={drawnSet}
                manualMarks={manualMarksByCard[card.id] || new Set()}
                autoMark={autoMark}
                compact={compactView}
                isReady={isReady}
                missingCount={missing}
                lastBallNumber={lastBall?.number}
                onToggleCell={handleToggleCell}
                onClaimBingo={onClaimBingo}
                onOpenPrintView={onOpenPrintView}
                disabled={room.status !== 'playing'}
              />
            ))}
          </div>
        </main>
      </div>

      {/* Floating Bottom ¡BINGO! Action Bar (Mobile & Quick Access) */}
      {room.status === 'playing' && (
        <div className="fixed bottom-4 left-1/2 z-30 w-[calc(100%-2rem)] max-w-md -translate-x-1/2">
          <button
            type="button"
            onClick={() => onClaimBingo(readyCard?.card.id)}
            className={`flex w-full items-center justify-center gap-2 rounded-2xl py-3.5 text-base font-black shadow-2xl transition active:scale-95 ${
              readyCard
                ? 'bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 text-slate-950 shadow-amber-500/40 animate-bounce'
                : 'border border-slate-700 bg-slate-900/95 text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Sparkles className="h-5 w-5" />
            {readyCard
              ? `¡CANTAR BINGO! (Cartón #${readyCard.card.number})`
              : '¡CANTAR BINGO!'}
          </button>
        </div>
      )}

      {/* Mobile Master Board Modal */}
      {showBoardModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-lg rounded-3xl border border-slate-800 bg-slate-900 p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold uppercase tracking-wider text-white">
                Tablero Maestro ({room.drawnBalls.length}/75)
              </h3>
              <button
                type="button"
                onClick={() => setShowBoardModal(false)}
                className="rounded-lg bg-slate-800 p-1.5 text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {renderMasterBoard()}
          </div>
        </div>
      )}

      {/* Winner Celebration Modal */}
      {room.status === 'finished' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl border border-amber-400/40 bg-slate-900 p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-full bg-amber-400/20 text-amber-400">
              <Trophy className="h-9 w-9" />
            </div>

            {room.winner ? (
              <>
                <h2 className="text-2xl font-black text-white">
                  {room.winner.isSuperBingo
                    ? '🏆 ¡GANADOR DEL SUPER BINGO!'
                    : `¡GANADOR PARTIDA #${room.winner.roundNumber || room.roundNumber || 1}!`}
                </h2>
                {room.winner.isSuperBingo && (
                  <div className="mt-1 inline-block rounded-full bg-amber-400/20 border border-amber-400/40 px-3 py-0.5 text-xs font-black text-amber-300">
                    PREMIO MAYOR • CARTÓN LLENO
                  </div>
                )}
                <p className="mt-1.5 text-base font-bold text-amber-300">
                  {room.winner.playerName} — Cartón Nº {room.winner.serialFormatted || room.winner.cardNumber}
                </p>
                <p className="mb-4 text-xs text-slate-400">
                  Fecha: {formatDisplayDate(room.gameDate)} • {room.winner.patternName} •{' '}
                  {room.winner.totalBallsDrawn} balotas
                </p>

                <div className="mx-auto mb-5 max-w-[260px]">
                  <BingoCard
                    card={{
                      id: room.winner.cardId,
                      number: room.winner.cardNumber,
                      serial: room.winner.serial,
                      serialFormatted: room.winner.serialFormatted,
                      gameDate: room.winner.gameDate || room.gameDate,
                      roomCode: room.code,
                      playerName: room.winner.playerName,
                      grid: room.winner.grid
                    }}
                    roomMeta={{
                      roomCode: room.code,
                      gameDate: room.winner.gameDate || room.gameDate,
                      pattern: room.winner.pattern,
                      playerName: room.winner.playerName,
                      baseOrigin
                    }}
                    drawnSet={drawnSet}
                    manualMarks={drawnSet}
                    autoMark
                    compact
                    winningCells={room.winner.winningCells}
                    hideQrFooter
                    disabled
                  />
                </div>
              </>
            ) : (
              <>
                <h2 className="text-2xl font-black text-white">Partida Finalizada</h2>
                <p className="mb-5 mt-1 text-sm text-slate-400">
                  Se sortearon las 75 balotas sin un ganador declarado.
                </p>
              </>
            )}

            {isHost ? (
              <div className="space-y-2.5 border-t border-slate-800 pt-4 text-left">
                <div className="text-center text-xs font-bold uppercase tracking-wider text-slate-300">
                  Siguiente Partida (Misma Fecha • Mismos Cartones)
                </div>
                <select
                  value={nextRoundPattern}
                  onChange={(e) => setNextRoundPattern(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm font-bold text-white"
                >
                  {PATTERNS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() =>
                      onResetRoom({ pattern: nextRoundPattern, startImmediately: true })
                    }
                    className={`flex items-center justify-center gap-1.5 rounded-2xl py-3 text-xs font-black text-slate-950 shadow-lg transition hover:brightness-110 ${
                      nextRoundPattern === 'super_bingo'
                        ? 'bg-gradient-to-r from-amber-300 via-yellow-400 to-orange-500'
                        : 'bg-gradient-to-r from-emerald-400 to-teal-500'
                    }`}
                  >
                    <Play className="h-4 w-4 fill-slate-950" />
                    Iniciar Partida #{(room.roundNumber || 1) + 1} Ya
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onResetRoom({ pattern: nextRoundPattern, startImmediately: false })
                    }
                    className="flex items-center justify-center gap-1.5 rounded-2xl border border-slate-700 bg-slate-800 py-3 text-xs font-bold text-white hover:bg-slate-700"
                  >
                    <RotateCcw className="h-4 w-4" />
                    Ir al Lobby
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-xl bg-slate-950 p-3 text-xs text-slate-400">
                Conservas tus mismos cartones para todas las partidas del {formatDisplayDate(room.gameDate)}. Esperando al anfitrión...
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
