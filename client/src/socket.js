import { io } from 'socket.io-client';

const SERVER_URL_KEY = 'bingo_server_url_v2';
export const DEFAULT_NATIVE_SERVER_URL = 'https://bingo-rosa-blanca.onrender.com';

export function isNativeMobileApp() {
  if (typeof window === 'undefined') return false;
  if (window.Capacitor?.isNativePlatform?.()) return true;
  if (window.location.protocol === 'capacitor:' || window.location.protocol === 'file:') return true;
  // Capacitor Android serves on https://localhost or http://localhost without port
  if (window.location.hostname === 'localhost' && !window.location.port) return true;
  return false;
}

export function getSavedServerUrl() {
  try {
    const saved = localStorage.getItem(SERVER_URL_KEY);
    if (saved && saved.trim()) return saved.trim().replace(/\/+$/, '');
  } catch {}
  return import.meta.env.VITE_SERVER_URL || DEFAULT_NATIVE_SERVER_URL;
}

export function setSavedServerUrl(nextUrl) {
  const cleaned = String(nextUrl || '').trim().replace(/\/+$/, '');
  try {
    if (cleaned) {
      localStorage.setItem(SERVER_URL_KEY, cleaned);
    } else {
      localStorage.removeItem(SERVER_URL_KEY);
    }
  } catch {}
  return cleaned || DEFAULT_NATIVE_SERVER_URL;
}

const URL = isNativeMobileApp()
  ? getSavedServerUrl()
  : import.meta.env.VITE_SERVER_URL || undefined;

export const socket = io(URL, {
  autoConnect: true,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1200,
  transports: ['websocket', 'polling']
});
