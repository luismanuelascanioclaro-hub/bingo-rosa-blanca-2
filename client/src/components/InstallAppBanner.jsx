import React, { useEffect, useState } from 'react';
import { Download, Smartphone, X, Share } from 'lucide-react';
import { isNativeMobileApp } from '../socket';

export default function InstallAppBanner() {
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [isIos, setIsIos] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const standalone =
      isNativeMobileApp() ||
      window.matchMedia('(display-mode: standalone)').matches ||
      window.navigator.standalone === true;
    setIsStandalone(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const ios = /iphone|ipad|ipod/.test(ua);
    setIsIos(ios);

    const onBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', onBeforeInstall);
  }, []);

  if (isStandalone || dismissed) return null;
  if (!deferredPrompt && !isIos) return null;

  const handleInstallAndroid = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  return (
    <div className="border-b border-amber-500/30 bg-gradient-to-r from-slate-900 via-slate-900 to-amber-950/40 px-3 py-2.5">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-xs sm:text-sm">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400/20 text-amber-400">
            <Smartphone className="h-4 w-4" />
          </div>
          {deferredPrompt ? (
            <div>
              <span className="font-bold text-white">Instala la App BINGO Online</span>
              <span className="hidden text-slate-300 sm:inline">
                {' '}— Juega en pantalla completa desde tu inicio.
              </span>
            </div>
          ) : (
            <div className="text-slate-200">
              <span className="font-bold text-white">Instalar en iPhone:</span> toca{' '}
              <Share className="inline h-3.5 w-3.5 text-sky-400" /> <strong>Compartir</strong> y
              luego <strong>"Agregar a inicio"</strong>.
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {deferredPrompt && (
            <button
              type="button"
              onClick={handleInstallAndroid}
              className="flex items-center gap-1.5 rounded-xl bg-amber-400 px-3 py-1.5 text-xs font-black text-slate-950 shadow hover:brightness-110"
            >
              <Download className="h-3.5 w-3.5" />
              Instalar
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
