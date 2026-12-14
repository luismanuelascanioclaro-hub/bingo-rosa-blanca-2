import React, { useEffect, useState } from 'react';
import { Printer, FileDown, ArrowLeft, Calendar, Hash, User, ShieldCheck } from 'lucide-react';
import { COLUMNS, COLUMN_STYLES, getPatternLabel } from '../utils/bingoHelpers';
import {
  buildCardQrUrl,
  downloadCardPdf,
  formatDisplayDate,
  generateQrDataUrl
} from '../utils/cardQrPdf';

export default function CardPrintView({ card, onBack }) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [downloading, setDownloading] = useState(false);

  const serialStr = card.serialFormatted || String(card.serial ?? card.number ?? 1).padStart(4, '0');
  const gameDate = card.gameDate || new Date().toISOString().slice(0, 10);

  useEffect(() => {
    const url = buildCardQrUrl(card, {
      roomCode: card.roomCode,
      gameDate,
      playerName: card.playerName,
      pattern: card.pattern
    });
    generateQrDataUrl(url, 220)
      .then(setQrDataUrl)
      .catch(() => {});
  }, [card, gameDate]);

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadCardPdf(card, {
        roomCode: card.roomCode,
        gameDate,
        playerName: card.playerName,
        pattern: card.pattern
      });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 px-4 py-6 print:bg-white print:p-0">
      {/* Top Action Bar (hidden when printing) */}
      <div className="mx-auto mb-5 flex max-w-xl flex-wrap items-center justify-between gap-2 print:hidden">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al Juego
          </button>
        ) : (
          <a
            href="/"
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-200 hover:bg-slate-800"
          >
            <ArrowLeft className="h-4 w-4" />
            Ir a BINGO Online
          </a>
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-700"
          >
            <Printer className="h-4 w-4" />
            Imprimir Cartón
          </button>
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={downloading}
            className="flex items-center gap-1.5 rounded-xl bg-amber-400 px-4 py-2 text-xs font-black text-slate-950 shadow-lg shadow-amber-500/20 hover:brightness-110 disabled:opacity-60"
          >
            <FileDown className="h-4 w-4" />
            {downloading ? 'Generando PDF...' : 'Descargar PDF'}
          </button>
        </div>
      </div>

      {/* Printable Official Card */}
      <div className="mx-auto max-w-xl rounded-3xl border-2 border-slate-300 bg-white p-5 text-slate-900 shadow-2xl print:max-w-none print:rounded-none print:border print:shadow-none">
        {/* Header Banner */}
        <div className="mb-4 rounded-2xl bg-slate-900 px-4 py-3 text-center text-white">
          <h1 className="text-xl font-black tracking-wide text-amber-400 sm:text-2xl">
            BINGO ROSA BLANCA
          </h1>
          <p className="text-[11px] font-semibold tracking-widest text-slate-300 uppercase">
            La Playa de Belén • Norte de Santander
          </p>
        </div>

        {/* Metadata Bar */}
        <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-3 text-xs sm:grid-cols-4">
          <div>
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
              <Hash className="h-3 w-3" /> Cartón
            </div>
            <div className="text-sm font-black text-slate-900">Nº {serialStr}</div>
          </div>
          <div>
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
              <Calendar className="h-3 w-3" /> Fecha
            </div>
            <div className="text-sm font-bold text-slate-900">{formatDisplayDate(gameDate)}</div>
          </div>
          <div>
            <div className="flex items-center gap-1 text-[10px] font-bold uppercase text-slate-500">
              <User className="h-3 w-3" /> Jugador
            </div>
            <div className="truncate text-sm font-bold text-slate-900">
              {card.playerName || 'Invitado'}
            </div>
          </div>
          <div>
            <div className="text-[10px] font-bold uppercase text-slate-500">Sala / Figura</div>
            <div className="truncate text-sm font-bold text-slate-900">
              {card.roomCode || '-'} • {getPatternLabel(card.pattern)}
            </div>
          </div>
        </div>

        {/* B I N G O Header */}
        <div className="mb-1.5 grid grid-cols-5 gap-1.5">
          {COLUMNS.map((letter) => (
            <div
              key={letter}
              className={`flex h-10 items-center justify-center rounded-xl text-xl font-black text-white ${COLUMN_STYLES[letter].bg}`}
            >
              {letter}
            </div>
          ))}
        </div>

        {/* 5x5 Numbers Grid */}
        <div className="grid grid-cols-5 gap-1.5">
          {card.grid.map((row, r) =>
            row.map((num, c) => (
              <div
                key={`${r}-${c}`}
                className="flex aspect-square items-center justify-center overflow-hidden rounded-xl border-2 border-slate-300 bg-white text-2xl font-black text-slate-900 sm:text-3xl"
              >
                {num === 0 ? (
                  <img
                    src="/rosa-blanca.jpg"
                    alt="Rosa Blanca - La Playa de Belén"
                    className="h-full w-full object-contain p-0.5"
                  />
                ) : (
                  num
                )}
              </div>
            ))
          )}
        </div>

        {/* QR Footer */}
        <div className="mt-5 flex items-center gap-4 border-t border-slate-200 pt-4">
          {qrDataUrl && (
            <img
              src={qrDataUrl}
              alt={`QR Cartón Nº ${serialStr}`}
              className="h-24 w-24 shrink-0 rounded-xl border border-slate-200 p-1"
            />
          )}
          <div className="space-y-1 text-xs text-slate-600">
            <div className="flex items-center gap-1.5 font-black text-slate-900">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              Cartón Oficial Verificado — Nº {serialStr}
            </div>
            <p>
              Este código QR contiene la fecha de juego ({formatDisplayDate(gameDate)}), sala ({card.roomCode || '-'}) y los 25 números exactos de este cartón.
            </p>
            <p className="text-[11px] text-slate-500">
              Escanéalo desde cualquier celular para verificarlo, imprimirlo o descargarlo en PDF.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
