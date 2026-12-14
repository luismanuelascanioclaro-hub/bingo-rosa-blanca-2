import React, { useEffect, useRef, useState } from 'react';
import { Music, Play, Pause, SkipForward, Volume2, VolumeX } from 'lucide-react';

function isDesktopAdminDevice() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return !/android|iphone|ipad|ipod|mobile/i.test(ua);
}

export default function HostMusicPlayer({ isHost, isVoiceSpeaking = false }) {
  const [tracks, setTracks] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [volume, setVolume] = useState(0.12); // Low default volume (12%) so voice is always clear
  const [muted, setMuted] = useState(false);
  const audioRef = useRef(null);

  const isDesktop = isDesktopAdminDevice();

  // Only fetch host music list on Desktop Admin PC (never on mobile phones)
  useEffect(() => {
    if (!isHost || !isDesktop) return;
    fetch('/api/host-music')
      .then((r) => r.json())
      .then((data) => {
        if (Array.isArray(data?.tracks) && data.tracks.length > 0) {
          setTracks(data.tracks);
        }
      })
      .catch(() => {});
  }, [isHost, isDesktop]);

  // Adjust volume with automatic ducking when voice announces a ball
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (muted) {
      audio.volume = 0;
    } else if (isVoiceSpeaking) {
      audio.volume = Math.min(volume, 0.03); // Duck down to 3% while voice speaks
    } else {
      audio.volume = volume;
    }
  }, [volume, muted, isVoiceSpeaking]);

  // Auto-play next track when switching track index while playing
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || tracks.length === 0) return;
    if (playing) {
      audio.play().catch(() => setPlaying(false));
    }
  }, [currentIndex, tracks]);

  if (!isHost || !isDesktop || tracks.length === 0) return null;

  const currentTrack = tracks[currentIndex];

  const togglePlay = () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (playing) {
      audio.pause();
      setPlaying(false);
    } else {
      audio.volume = muted ? 0 : isVoiceSpeaking ? Math.min(volume, 0.03) : volume;
      audio
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
    }
  };

  const handleNextTrack = () => {
    setCurrentIndex((idx) => (idx + 1) % tracks.length);
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 hidden items-center gap-2.5 rounded-2xl border border-amber-400/30 bg-slate-900/95 px-3.5 py-2.5 shadow-2xl backdrop-blur md:flex print:hidden">
      <audio
        ref={audioRef}
        src={currentTrack.url}
        preload="none"
        onEnded={handleNextTrack}
      />

      <div className="flex items-center gap-2">
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-xl ${
            playing ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-amber-400'
          }`}
        >
          <Music className="h-4 w-4" />
        </div>
        <div className="leading-tight">
          <div className="text-[11px] font-black text-white">{currentTrack.title}</div>
          <div className="text-[10px] text-slate-400">
            {isVoiceSpeaking ? 'Bajando por voz...' : 'Solo PC Admin'}
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={togglePlay}
        className="rounded-xl bg-amber-400 p-2 text-slate-950 transition hover:brightness-110 active:scale-95"
        title={playing ? 'Pausar música de fondo' : 'Reproducir música de fondo'}
      >
        {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-slate-950" />}
      </button>

      {tracks.length > 1 && (
        <button
          type="button"
          onClick={handleNextTrack}
          className="rounded-xl bg-slate-800 p-2 text-slate-300 hover:bg-slate-700 hover:text-white"
          title="Siguiente pista"
        >
          <SkipForward className="h-3.5 w-3.5" />
        </button>
      )}

      <div className="flex items-center gap-1.5 border-l border-slate-800 pl-2">
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          className="text-slate-400 hover:text-white"
          title={muted ? 'Activar sonido' : 'Silenciar música'}
        >
          {muted || volume === 0 ? (
            <VolumeX className="h-4 w-4 text-rose-400" />
          ) : (
            <Volume2 className="h-4 w-4 text-emerald-400" />
          )}
        </button>
        <input
          type="range"
          min={0}
          max={40}
          value={muted ? 0 : Math.round(volume * 100)}
          onChange={(e) => {
            setMuted(false);
            setVolume(Number(e.target.value) / 100);
          }}
          className="w-16 accent-amber-400"
          title={`Volumen: ${Math.round(volume * 100)}%`}
        />
        <span className="w-7 text-right text-[10px] font-bold text-slate-400">
          {muted ? '0%' : `${Math.round(volume * 100)}%`}
        </span>
      </div>
    </div>
  );
}
