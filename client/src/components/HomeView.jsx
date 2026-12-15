import React, { useEffect, useRef, useState } from 'react';
import {
  Users,
  Play,
  LogIn,
  Layers,
  Sliders,
  Calendar,
  MessageCircle,
  Lock,
  ShieldCheck,
  Mail,
  Phone,
  ClipboardList,
  X
} from 'lucide-react';
import { PATTERNS } from '../utils/bingoHelpers';
import { isNativeMobileApp } from '../socket';

const ADMIN_SESSION_KEY = 'bingo_admin_key_v1';
const PROFILE_STORAGE_KEY = 'bingo_player_profile_v1';

function loadSavedProfile() {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed;
  } catch {}
  return null;
}

function saveProfileToLocal(profile) {
  try {
    localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(profile));
  } catch {}
}

function decodeJwtPayload(token) {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload);
  } catch {
    return null;
  }
}

function getTodayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export default function HomeView({
  initialRoomCode = '',
  baseOrigin = window.location.origin,
  onCreateRoom,
  onJoinRoom,
  onVerifyAdmin,
  loading
}) {
  const savedAdminKey = (() => {
    try {
      return sessionStorage.getItem(ADMIN_SESSION_KEY) || '';
    } catch {
      return '';
    }
  })();

  const initialProfile = loadSavedProfile();

  const [adminKey, setAdminKey] = useState(savedAdminKey);
  const [isAdmin, setIsAdmin] = useState(Boolean(savedAdminKey));
  const [showAdminPrompt, setShowAdminPrompt] = useState(false);
  const [adminInput, setAdminInput] = useState('');
  const [verifyingAdmin, setVerifyingAdmin] = useState(false);

  // Directorio de jugadores registrados (solo Admin)
  const [showDirectory, setShowDirectory] = useState(false);
  const [directoryPlayers, setDirectoryPlayers] = useState([]);
  const [loadingDirectory, setLoadingDirectory] = useState(false);

  const [tab, setTab] = useState('join');
  const [name, setName] = useState(initialProfile?.name || '');
  const [phone, setPhone] = useState(initialProfile?.phone || '');
  const [email, setEmail] = useState(initialProfile?.email || '');
  const [authMethod, setAuthMethod] = useState(initialProfile?.authMethod || 'manual');
  const [profileSaved, setProfileSaved] = useState(
    Boolean(initialProfile?.name && initialProfile?.phone && initialProfile?.email)
  );
  const [editingProfile, setEditingProfile] = useState(
    !Boolean(initialProfile?.name && initialProfile?.phone && initialProfile?.email)
  );
  const [registerNotice, setRegisterNotice] = useState('');
  const [googleClientId, setGoogleClientId] = useState('');
  const googleBtnRef = useRef(null);

  const [roomCode, setRoomCode] = useState(initialRoomCode);
  const [cardCount, setCardCount] = useState(1);

  // Host settings
  const [gameDate, setGameDate] = useState(getTodayIso());
  const [maxPlayers, setMaxPlayers] = useState(20);
  const [pattern, setPattern] = useState('line');
  const [drawMode, setDrawMode] = useState('manual');
  const [autoIntervalSec, setAutoIntervalSec] = useState(5);

  const apiRoot = isNativeMobileApp() ? baseOrigin : '';

  // Detectar si Google Sign-In está habilitado en el servidor
  useEffect(() => {
    fetch(`${apiRoot}/api/auth-config`)
      .then((r) => (r.ok ? r.json() : null))
      .then((cfg) => {
        if (cfg?.googleClientId) setGoogleClientId(cfg.googleClientId);
      })
      .catch(() => {});
  }, [apiRoot]);

  // Cargar botón oficial de Google / Gmail si hay Client ID configurado
  useEffect(() => {
    if (!googleClientId || !editingProfile || !googleBtnRef.current) return;
    const initGsi = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: (response) => {
          const payload = decodeJwtPayload(response.credential);
          if (payload?.email) {
            const gName = payload.name || name || payload.email.split('@')[0];
            setName(gName);
            setEmail(payload.email.toLowerCase());
            setAuthMethod('google');
            setRegisterNotice(`✅ Cuenta Gmail detectada: ${payload.email}. Completa tu teléfono y guarda.`);
          }
        }
      });
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        shape: 'pill',
        text: 'continue_with',
        locale: 'es'
      });
    };

    if (window.google?.accounts?.id) {
      initGsi();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGsi;
    document.head.appendChild(script);
  }, [googleClientId, editingProfile]);

  const handleSaveProfile = async () => {
    const cleanName = name.trim();
    const cleanPhone = phone.trim();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanName || cleanPhone.replace(/\D/g, '').length < 7 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setRegisterNotice('⚠️ Completa tu Nombre, Teléfono válido y Correo electrónico para registrarte.');
      return false;
    }

    const profile = { name: cleanName, phone: cleanPhone, email: cleanEmail, authMethod };
    saveProfileToLocal(profile);
    setProfileSaved(true);
    setEditingProfile(false);
    setRegisterNotice('✅ ¡Registro guardado! Ya puedes solicitar acceso al Bingo.');
    setTimeout(() => setRegisterNotice(''), 3500);

    try {
      await fetch(`${apiRoot}/api/players/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(profile)
      });
    } catch {}
    return true;
  };

  const handleOpenDirectory = async () => {
    if (!adminKey) return;
    setShowDirectory(true);
    setLoadingDirectory(true);
    try {
      const res = await fetch(`${apiRoot}/api/admin/players`, {
        headers: { 'x-admin-key': adminKey }
      });
      const data = await res.json();
      if (data?.ok) {
        setDirectoryPlayers(data.players || []);
      }
    } catch {}
    setLoadingDirectory(false);
  };

  const handleUnlockAdmin = async (e) => {
    e.preventDefault();
    if (!adminInput.trim() || !onVerifyAdmin) return;
    setVerifyingAdmin(true);
    const ok = await onVerifyAdmin(adminInput.trim());
    setVerifyingAdmin(false);
    if (ok) {
      const cleaned = adminInput.trim();
      setAdminKey(cleaned);
      setIsAdmin(true);
      setShowAdminPrompt(false);
      setAdminInput('');
      setTab('create');
      try {
        sessionStorage.setItem(ADMIN_SESSION_KEY, cleaned);
      } catch {}
    }
  };

  const handleLockAdmin = () => {
    setAdminKey('');
    setIsAdmin(false);
    setTab('join');
    try {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
    } catch {}
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (tab === 'create' && isAdmin) {
      onCreateRoom({
        name: name.trim(),
        cardCount,
        adminKey,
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
      const ok = await handleSaveProfile();
      if (!ok) return;
      onJoinRoom({
        code: roomCode.trim().toUpperCase(),
        name: name.trim(),
        phone: phone.trim(),
        email: email.trim().toLowerCase(),
        authMethod,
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
          {/* Tabs: solo el Administrador ve "Crear Sala"; jugadores solo ven "Unirse a Sala" */}
          {isAdmin ? (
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
          ) : (
            <div className="mb-5 rounded-2xl border border-amber-400/25 bg-amber-500/10 px-4 py-3 text-center">
              <div className="flex items-center justify-center gap-2 text-sm font-extrabold text-amber-300">
                <LogIn className="h-4 w-4" />
                Unirse a una Partida de Bingo
              </div>
              <p className="mt-1 text-xs text-slate-300">
                Ingresa la clave o código de sala autorizado por el Administrador.
              </p>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Registro / Datos de Contacto del Jugador (Nombre + Teléfono + Correo/Gmail) */}
            {tab === 'create' && isAdmin ? (
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Nombre del Administrador
                </label>
                <input
                  type="text"
                  required
                  maxLength={32}
                  autoComplete="name"
                  placeholder="Ej. Luis Manuel (Admin)"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-4 py-3 text-base text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none focus:ring-1 focus:ring-amber-400"
                />
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold uppercase tracking-wider text-cyan-300">
                    👤 Registro de Jugador (para localizarte)
                  </span>
                  {profileSaved && !editingProfile && (
                    <button
                      type="button"
                      onClick={() => setEditingProfile(true)}
                      className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
                    >
                      ✏️ Editar
                    </button>
                  )}
                </div>

                {profileSaved && !editingProfile ? (
                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs space-y-1">
                    <div className="font-extrabold text-emerald-300">✅ {name}</div>
                    <div className="flex items-center gap-1.5 text-slate-200">
                      <Phone className="h-3.5 w-3.5 text-emerald-400" />
                      <span>{phone}</span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-200">
                      <Mail className="h-3.5 w-3.5 text-cyan-400" />
                      <span className="truncate">{email}</span>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {googleClientId && (
                      <div className="flex flex-col items-center gap-1.5 pb-1">
                        <div ref={googleBtnRef} />
                        <span className="text-[11px] text-slate-500">o completa tus datos abajo</span>
                      </div>
                    )}

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Nombre Completo *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={40}
                        autoComplete="name"
                        placeholder="Ej. Carlos Pérez"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                        Número de Teléfono / WhatsApp *
                      </label>
                      <input
                        type="tel"
                        required
                        maxLength={24}
                        autoComplete="tel"
                        placeholder="Ej. 300 123 4567"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Correo Electrónico (Gmail) *
                        </label>
                        {!email.includes('@') && (
                          <button
                            type="button"
                            onClick={() =>
                              setEmail((prev) =>
                                prev.trim() ? `${prev.trim()}@gmail.com` : '@gmail.com'
                              )
                            }
                            className="rounded-md bg-cyan-500/15 px-2 py-0.5 text-[10px] font-bold text-cyan-300 hover:bg-cyan-500/25"
                          >
                            + @gmail.com
                          </button>
                        )}
                      </div>
                      <input
                        type="email"
                        required
                        maxLength={80}
                        autoComplete="email"
                        placeholder="tucorreo@gmail.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleSaveProfile}
                      className="w-full rounded-xl border border-cyan-400/40 bg-cyan-500/15 py-2 text-xs font-extrabold text-cyan-200 transition hover:bg-cyan-500/25"
                    >
                      💾 Guardar mi Registro
                    </button>
                  </div>
                )}

                {registerNotice && (
                  <p className="text-center text-xs font-semibold text-amber-300">{registerNotice}</p>
                )}
              </div>
            )}

            {/* Room Code (Join only) */}
            {(tab === 'join' || !isAdmin) && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400">
                  Clave / Código de Acceso de Sala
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

            {/* Host Settings (Create only - Admin verified) */}
            {tab === 'create' && isAdmin && (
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
                ? 'Enviando solicitud...'
                : tab === 'create' && isAdmin
                ? 'Crear Sala y Entrar al Lobby'
                : '📩 Solicitar Acceso al Administrador'}
            </button>
          </form>

          {/* Acceso exclusivo Administrador para crear salas */}
          <div className="mt-5 border-t border-slate-800 pt-4 text-center">
            {isAdmin ? (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-bold text-emerald-400">
                  <ShieldCheck className="h-4 w-4" />
                  Modo Administrador
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleOpenDirectory}
                    className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 font-bold text-cyan-200 hover:bg-cyan-500/25"
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    Registrados
                  </button>
                  <button
                    type="button"
                    onClick={handleLockAdmin}
                    className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 font-semibold text-slate-300 hover:bg-slate-700"
                  >
                    🔒 Cerrar
                  </button>
                </div>
              </div>
            ) : !showAdminPrompt ? (
              <button
                type="button"
                onClick={() => setShowAdminPrompt(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-amber-300"
              >
                <Lock className="h-3.5 w-3.5" />
                Acceso Administrador (Crear Sala)
              </button>
            ) : (
              <form onSubmit={handleUnlockAdmin} className="space-y-2 text-left">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  🔐 Clave de Administrador
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    required
                    placeholder="Ingresa clave de admin..."
                    value={adminInput}
                    onChange={(e) => setAdminInput(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={verifyingAdmin}
                    className="rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-black text-slate-950 hover:brightness-110 disabled:opacity-60"
                  >
                    {verifyingAdmin ? '...' : 'Entrar'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAdminPrompt(false);
                      setAdminInput('');
                    }}
                    className="rounded-xl border border-slate-700 px-2.5 py-2 text-xs font-bold text-slate-400 hover:text-white"
                  >
                    ✕
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* Modal Directorio de Jugadores Registrados (solo Administrador) */}
      {showDirectory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-3xl border border-slate-700 bg-slate-900 p-5 text-white shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-black text-cyan-300">
                📋 Directorio de Jugadores Registrados ({directoryPlayers.length})
              </h3>
              <button
                type="button"
                onClick={() => setShowDirectory(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {loadingDirectory ? (
              <p className="py-8 text-center text-sm text-slate-400">Cargando registros...</p>
            ) : directoryPlayers.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">
                Aún no hay jugadores registrados. Cuando un jugador guarde sus datos o solicite
                entrar a una sala, aparecerá aquí.
              </p>
            ) : (
              <div className="flex-1 space-y-2.5 overflow-y-auto pr-1">
                {directoryPlayers.map((p) => {
                  const digits = String(p.phone || '').replace(/\D/g, '');
                  return (
                    <div
                      key={p.id}
                      className="rounded-2xl border border-slate-800 bg-slate-950/80 p-3 text-xs space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-white text-sm">{p.name}</span>
                        {digits.length >= 7 && (
                          <a
                            href={`https://wa.me/${digits.length === 10 ? '57' + digits : digits}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/20 px-2 py-0.5 font-bold text-emerald-300"
                          >
                            <MessageCircle className="h-3 w-3" />
                            WhatsApp
                          </a>
                        )}
                      </div>
                      {p.phone && <div className="text-slate-300">📞 {p.phone}</div>}
                      {p.email && (
                        <div className="text-cyan-300">
                          ✉️{' '}
                          <a href={`mailto:${p.email}`} className="underline">
                            {p.email}
                          </a>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
