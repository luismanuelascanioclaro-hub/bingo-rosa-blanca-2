import React, { useEffect, useState } from 'react';
import {
  socket,
  isNativeMobileApp,
  getSavedServerUrl,
  setSavedServerUrl,
  DEFAULT_NATIVE_SERVER_URL
} from './socket';
import InstallAppBanner from './components/InstallAppBanner';
import HostMusicPlayer from './components/HostMusicPlayer';
import HomeView from './components/HomeView';
import LobbyView from './components/LobbyView';
import GameView from './components/GameView';
import CardPrintView from './components/CardPrintView';
import { decodeCardPayload } from './utils/cardQrPdf';

const STORAGE_KEY = 'bingo_online_session_v1';

export default function App() {
  const [room, setRoom] = useState(null);
  const [playerId, setPlayerId] = useState(null);
  const [cards, setCards] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [baseOrigin, setBaseOrigin] = useState(
    isNativeMobileApp() ? getSavedServerUrl() : window.location.origin
  );
  const [inspectingCard, setInspectingCard] = useState(null);
  const [isVoiceSpeaking, setIsVoiceSpeaking] = useState(false);
  const [showMinigames, setShowMinigames] = useState(false);
  const [isConnected, setIsConnected] = useState(socket.connected);
  const [showServerModal, setShowServerModal] = useState(false);
  const [serverInput, setServerInput] = useState(getSavedServerUrl());
  const nativeApp = isNativeMobileApp();

  const urlParams = new URLSearchParams(window.location.search);
  const initialCodeFromUrl = urlParams.get('sala') || '';
  const encodedCardFromUrl = urlParams.get('carton') || '';
  const scannedCard = encodedCardFromUrl ? decodeCardPayload(encodedCardFromUrl) : null;

  useEffect(() => {
    const onConnect = () => setIsConnected(true);
    const onDisconnect = () => setIsConnected(false);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    setIsConnected(socket.connected);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, []);

  useEffect(() => {
    if (nativeApp) return;
    const isLocalhost =
      window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (!isLocalhost) return;
    fetch('/api/network-info')
      .then((r) => r.json())
      .then((info) => {
        if (info?.lanUrl) setBaseOrigin(info.lanUrl);
      })
      .catch(() => {});
  }, [nativeApp]);

  const showError = (msg) => {
    setError(msg);
    setTimeout(() => setError(''), 4000);
  };

  useEffect(() => {
    const onRoomState = (nextState) => {
      setRoom(nextState);
    };

    const onPlayerCards = (payload) => {
      if (payload?.cards) {
        setCards(payload.cards);
      }
    };

    socket.on('room:state', onRoomState);
    socket.on('player:cards', onPlayerCards);

    // Attempt seamless reconnection if session exists
    try {
      const saved = JSON.parse(sessionStorage.getItem(STORAGE_KEY) || 'null');
      if (saved?.code && saved?.playerId) {
        socket.emit(
          'room:join',
          { code: saved.code, playerId: saved.playerId, name: saved.name },
          (res) => {
            if (res?.ok) {
              setRoom(res.state);
              setPlayerId(res.playerId);
              setCards(res.cards || []);
            } else {
              sessionStorage.removeItem(STORAGE_KEY);
            }
          }
        );
      }
    } catch {}

    return () => {
      socket.off('room:state', onRoomState);
      socket.off('player:cards', onPlayerCards);
    };
  }, []);

  const persistSession = (code, pid, name) => {
    try {
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ code, playerId: pid, name }));
    } catch {}
  };

  const handleVerifyAdmin = (adminKey) =>
    new Promise((resolve) => {
      socket.emit('admin:verify', { adminKey }, (res) => {
        if (!res?.ok) {
          showError(res?.error || '⛔ Clave de Administrador incorrecta.');
          resolve(false);
        } else {
          resolve(true);
        }
      });
    });

  const handleCreateRoom = ({ name, cardCount, settings, adminKey }) => {
    setLoading(true);
    socket.emit('room:create', { name, cardCount, settings, adminKey }, (res) => {
      setLoading(false);
      if (!res?.ok) {
        showError(res?.error || 'No se pudo crear la sala.');
        return;
      }
      setRoom(res.state);
      setPlayerId(res.playerId);
      setCards(res.cards || []);
      persistSession(res.code, res.playerId, name);
    });
  };

  const handleJoinRoom = ({ code, name, cardCount }) => {
    setLoading(true);
    socket.emit('room:join', { code, name, cardCount }, (res) => {
      setLoading(false);
      if (!res?.ok) {
        showError(res?.error || 'No se pudo unir a la sala.');
        return;
      }
      setRoom(res.state);
      setPlayerId(res.playerId);
      setCards(res.cards || []);
      persistSession(res.code, res.playerId, name);
    });
  };

  const handleSetCardCount = (cardCount) => {
    socket.emit('player:set_cards', { cardCount }, (res) => {
      if (!res?.ok) showError(res?.error || 'No se pudo actualizar los cartones.');
    });
  };

  const handleUpdateSettings = (settings) => {
    socket.emit('room:update_settings', settings, (res) => {
      if (!res?.ok) showError(res?.error || 'No se pudo actualizar la configuración.');
    });
  };

  const handleStartGame = () => {
    socket.emit('game:start', {}, (res) => {
      if (!res?.ok) showError(res?.error || 'No se pudo iniciar la partida.');
    });
  };

  const handleDrawManual = () => {
    socket.emit('game:draw_manual', {}, (res) => {
      if (!res?.ok) showError(res?.error || 'No se pudo sacar la balota.');
    });
  };

  const handleToggleAuto = (run) => {
    socket.emit('game:toggle_auto', { run }, (res) => {
      if (!res?.ok) showError(res?.error || 'No se pudo cambiar el modo automático.');
    });
  };

  const handleClaimBingo = (cardId) => {
    socket.emit('game:claim_bingo', { cardId }, (res) => {
      if (!res?.ok) showError(res?.error || 'Error al validar el Bingo.');
    });
  };

  const handleResetRoom = (options = {}) => {
    socket.emit('game:reset', options, (res) => {
      if (!res?.ok) showError(res?.error || 'No se pudo iniciar la siguiente partida.');
    });
  };

  const handleLeaveRoom = () => {
    sessionStorage.removeItem(STORAGE_KEY);
    setRoom(null);
    setPlayerId(null);
    setCards([]);
    socket.disconnect();
    socket.connect();
  };

  if (scannedCard) {
    return <CardPrintView card={scannedCard} />;
  }

  if (inspectingCard) {
    return (
      <CardPrintView
        card={{
          ...inspectingCard,
          roomCode: inspectingCard.roomCode || room?.code,
          gameDate: inspectingCard.gameDate || room?.gameDate,
          pattern: room?.settings?.pattern || 'line'
        }}
        onBack={() => setInspectingCard(null)}
      />
    );
  }

  const handleSaveServerUrl = (e) => {
    e.preventDefault();
    const cleaned = setSavedServerUrl(serverInput);
    setServerInput(cleaned);
    setBaseOrigin(cleaned);
    setShowServerModal(false);
    window.location.reload();
  };

  return (
    <>
      {nativeApp && (
        <div
          className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-white/10 bg-slate-950/95 px-3 py-2 text-xs text-slate-200 backdrop-blur"
          style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                isConnected ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]' : 'animate-pulse bg-rose-500'
              }`}
            />
            <span className="truncate font-bold">
              {isConnected ? 'Bingo Conectado' : 'Sin conexión al servidor Bingo'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowServerModal(true)}
              className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 font-bold text-slate-200 active:scale-95"
            >
              ⚙️ IP
            </button>
            <button
              type="button"
              onClick={() => setShowMinigames(true)}
              className="rounded-lg border border-cyan-400/40 bg-cyan-500/20 px-2.5 py-1 font-extrabold text-cyan-200 active:scale-95"
            >
              🎮 Juegos
            </button>
          </div>
        </div>
      )}

      {showServerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveServerUrl}
            className="w-full max-w-sm rounded-2xl border border-white/15 bg-slate-900 p-5 text-white shadow-2xl"
          >
            <h3 className="text-base font-extrabold text-amber-300">⚙️ Servidor de Bingo</h3>
            <p className="mt-1 text-xs text-slate-300">
              Ingresa la dirección IP o URL del PC anfitrión (ej.{' '}
              <span className="font-mono text-cyan-300">{DEFAULT_NATIVE_SERVER_URL}</span>). Los 8
              minijuegos funcionan sin conexión.
            </p>
            <input
              type="url"
              value={serverInput}
              onChange={(e) => setServerInput(e.target.value)}
              placeholder={DEFAULT_NATIVE_SERVER_URL}
              required
              className="mt-3 w-full rounded-xl border border-white/20 bg-slate-950 px-3 py-2.5 font-mono text-sm text-white outline-none focus:border-cyan-400"
            />
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setShowServerModal(false)}
                className="flex-1 rounded-xl border border-white/15 bg-white/5 py-2.5 text-xs font-bold text-slate-300"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="flex-1 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 py-2.5 text-xs font-black text-slate-950"
              >
                Guardar y Conectar
              </button>
            </div>
          </form>
        </div>
      )}

      <InstallAppBanner />
      {error && (
        <div className="fixed top-4 left-1/2 z-50 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 rounded-2xl border border-rose-500/40 bg-rose-950/95 px-4 py-3 text-center text-sm font-bold text-rose-200 shadow-2xl">
          {error}
        </div>
      )}

      {!room ? (
        <HomeView
          initialRoomCode={initialCodeFromUrl}
          baseOrigin={baseOrigin}
          onCreateRoom={handleCreateRoom}
          onJoinRoom={handleJoinRoom}
          onVerifyAdmin={handleVerifyAdmin}
          loading={loading}
        />
      ) : room.status === 'lobby' ? (
        <LobbyView
          room={room}
          playerId={playerId}
          cards={cards}
          baseOrigin={baseOrigin}
          onSetCardCount={handleSetCardCount}
          onUpdateSettings={handleUpdateSettings}
          onStartGame={handleStartGame}
          onLeaveRoom={handleLeaveRoom}
          onOpenPrintView={setInspectingCard}
        />
      ) : (
        <GameView
          room={room}
          playerId={playerId}
          cards={cards}
          baseOrigin={baseOrigin}
          onDrawManual={handleDrawManual}
          onToggleAuto={handleToggleAuto}
          onUpdateSettings={handleUpdateSettings}
          onClaimBingo={handleClaimBingo}
          onResetRoom={handleResetRoom}
          onLeaveRoom={handleLeaveRoom}
          onOpenPrintView={setInspectingCard}
          onVoiceSpeakingChange={setIsVoiceSpeaking}
        />
      )}

      <HostMusicPlayer
        isHost={Boolean(room && room.hostId === playerId)}
        isVoiceSpeaking={isVoiceSpeaking}
      />

      {/* Botón flotante para abrir la Suite de Minijuegos sin desconectarse del Bingo */}
      {!showMinigames && (
        <button
          type="button"
          onClick={() => setShowMinigames(true)}
          style={{ bottom: 'max(1rem, env(safe-area-inset-bottom))' }}
          className="fixed right-4 z-40 flex items-center gap-2 rounded-full border border-cyan-400/40 bg-gradient-to-r from-indigo-600 via-purple-600 to-cyan-500 px-4 py-2.5 text-sm font-extrabold text-white shadow-[0_8px_25px_rgba(0,240,255,0.35)] transition hover:scale-105 active:scale-95"
          title="Abrir Suite de Minijuegos"
        >
          <span>🎮</span>
          <span>Minijuegos</span>
        </button>
      )}

      {/* Panel pantalla completa de Minijuegos (mantiene viva la sesión de Bingo en segundo plano) */}
      {showMinigames && (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#0a0c16]">
          <div
            className="flex items-center justify-between gap-2 border-b border-white/10 bg-[#111528] px-3 py-2 text-white shadow-lg"
            style={{ paddingTop: 'max(0.5rem, env(safe-area-inset-top))' }}
          >
            <button
              type="button"
              onClick={() => setShowMinigames(false)}
              className="flex items-center gap-1.5 rounded-xl border border-emerald-400/40 bg-emerald-500/20 px-3 py-1.5 text-xs font-extrabold text-emerald-200 transition hover:bg-emerald-500/30 sm:text-sm"
            >
              <span>🎱</span>
              <span>Volver al Bingo</span>
            </button>

            {room ? (
              <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-bold">
                <span
                  className={`h-2 w-2 rounded-full ${
                    room.status === 'playing' ? 'animate-pulse bg-rose-500' : 'bg-amber-400'
                  }`}
                />
                <span>
                  Sala {room.code} ·{' '}
                  {room.status === 'playing'
                    ? `En vivo (${room.drawnBalls?.length || 0} balotas)`
                    : 'En espera'}
                </span>
              </div>
            ) : (
              <span className="hidden text-xs font-bold tracking-wide text-cyan-300 sm:inline">
                ⚡ Suite de 8 Minijuegos
              </span>
            )}

            {!nativeApp ? (
              <a
                href="/minijuegos/index.html"
                target="_blank"
                rel="noreferrer"
                className="rounded-xl border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/10"
                title="Abrir Minijuegos en pestaña aparte"
              >
                ↗ Pestaña
              </a>
            ) : (
              <span className="text-[11px] font-bold text-cyan-300">Offline OK</span>
            )}
          </div>

          <iframe
            src="/minijuegos/index.html"
            title="Suite de Minijuegos"
            className="h-full w-full flex-1 border-0 bg-[#0a0c16]"
          />
        </div>
      )}
    </>
  );
}
