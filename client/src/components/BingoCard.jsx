import React, { useEffect, useState } from 'react';
import { Sparkles, FileDown, Printer } from 'lucide-react';
import { COLUMNS, COLUMN_STYLES } from '../utils/bingoHelpers';
import {
  buildCardQrUrl,
  downloadCardPdf,
  formatDisplayDate,
  generateQrDataUrl
} from '../utils/cardQrPdf';

export default function BingoCard({
  card,
  roomMeta = {},
  drawnSet,
  manualMarks,
  autoMark,
  compact = false,
  isReady = false,
  missingCount = null,
  winningCells = [],
  lastBallNumber = null,
  onToggleCell,
  onClaimBingo,
  onOpenPrintView,
  disabled = false,
  hideQrFooter = false
}) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const winningKeySet = new Set(winningCells.map(([r, c]) => `${r},${c}`));
  const serialStr = card.serialFormatted || String(card.serial ?? card.number ?? 1).padStart(4, '0');
  const gameDate = card.gameDate || roomMeta.gameDate || new Date().toISOString().slice(0, 10);
  const baseOrigin = roomMeta.baseOrigin || window.location.origin;

  useEffect(() => {
    if (hideQrFooter) return;
    const url = buildCardQrUrl(
      card,
      {
        roomCode: card.roomCode || roomMeta.roomCode,
        gameDate,
        playerName: card.playerName || roomMeta.playerName,
        pattern: roomMeta.pattern
      },
      baseOrigin
    );
    generateQrDataUrl(url, 120)
      .then(setQrDataUrl)
      .catch(() => {});
  }, [card, roomMeta.roomCode, roomMeta.playerName, roomMeta.pattern, gameDate, baseOrigin, hideQrFooter]);

  const handleDownloadPdf = async (e) => {
    e.stopPropagation();
    setDownloadingPdf(true);
    try {
      await downloadCardPdf(
        card,
        {
          roomCode: card.roomCode || roomMeta.roomCode,
          gameDate,
          playerName: card.playerName || roomMeta.playerName,
          pattern: roomMeta.pattern
        },
        baseOrigin
      );
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div
      className={`rounded-2xl border transition-all duration-200 ${
        isReady
          ? 'border-amber-400 bg-slate-900/95 shadow-lg shadow-amber-500/20 ring-2 ring-amber-400/50'
          : 'border-slate-800 bg-slate-900/80 hover:border-slate-700'
      } ${compact ? 'p-2' : 'p-3'}`}
    >
      {/* Header: Official Serial Number + Date + Progress / ¡BINGO! */}
      <div className="mb-2 flex items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-md bg-amber-400/15 border border-amber-400/30 px-2 py-0.5 font-mono text-xs font-black text-amber-300">
            Nº {serialStr}
          </span>
          {!compact && (
            <span className="text-[11px] font-medium text-slate-400">
              {formatDisplayDate(gameDate)}
            </span>
          )}
          {missingCount !== null && !isReady && (
            <span
              className={`rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                missingCount === 1
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-slate-800/80 text-slate-400'
              }`}
            >
              {missingCount === 1 ? '¡A 1!' : `Faltan ${missingCount}`}
            </span>
          )}
        </div>

        {isReady && onClaimBingo && !disabled && (
          <button
            type="button"
            onClick={() => onClaimBingo(card.id)}
            className="flex items-center gap-1 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 px-2.5 py-1 text-xs font-extrabold text-slate-950 shadow-md shadow-amber-500/30 transition hover:brightness-110 active:scale-95 animate-pulse"
          >
            <Sparkles className="h-3.5 w-3.5" />
            ¡BINGO!
          </button>
        )}
      </div>

      {/* B I N G O Header */}
      <div className="mb-1 grid grid-cols-5 gap-1">
        {COLUMNS.map((letter) => (
          <div
            key={letter}
            className={`flex items-center justify-center rounded-md font-black text-white ${
              COLUMN_STYLES[letter].bg
            } ${compact ? 'h-6 text-xs' : 'h-7 text-sm'}`}
          >
            {letter}
          </div>
        ))}
      </div>

      {/* 5x5 Grid */}
      <div className="grid grid-cols-5 gap-1">
        {card.grid.map((row, r) =>
          row.map((num, c) => {
            const isFree = num === 0;
            const isDrawn = isFree || drawnSet.has(num);
            const isMarked = isFree || (autoMark ? isDrawn : manualMarks?.has(num));
            const isLastBall = !isFree && num === lastBallNumber;
            const isWinningCell = winningKeySet.has(`${r},${c}`);

            return (
              <button
                key={`${r}-${c}`}
                type="button"
                disabled={disabled || isFree || autoMark}
                onClick={() => onToggleCell?.(card.id, num)}
                className={`relative flex aspect-square items-center justify-center overflow-hidden rounded-lg font-bold transition-all select-none ${
                  compact ? 'text-xs' : 'text-sm sm:text-base'
                } ${
                  isFree
                    ? isWinningCell
                      ? 'bg-white ring-2 ring-emerald-400 p-0.5'
                      : 'bg-white border border-amber-400/70 p-0.5'
                    : isWinningCell
                    ? 'bg-emerald-500 text-slate-950 ring-2 ring-emerald-300 scale-[1.03]'
                    : isMarked
                    ? isLastBall
                      ? 'bg-amber-400 text-slate-950 ring-2 ring-white shadow-md'
                      : 'bg-indigo-500 text-white shadow-inner'
                    : isDrawn && !autoMark
                    ? 'bg-slate-800 text-amber-200 border border-amber-500/50 hover:bg-slate-700'
                    : 'bg-slate-800/70 text-slate-200 border border-slate-700/60 hover:bg-slate-800'
                } ${!disabled && !isFree && !autoMark ? 'cursor-pointer active:scale-90' : 'cursor-default'}`}
              >
                {isFree ? (
                  <img
                    src="/rosa-blanca.jpg"
                    alt="Rosa Blanca"
                    className="h-full w-full rounded-md object-contain"
                  />
                ) : (
                  num
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Card QR & PDF/Print Footer */}
      {!hideQrFooter && (
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-800 pt-2">
          <div className="flex items-center gap-2 min-w-0">
            {qrDataUrl && (
              <button
                type="button"
                onClick={() => onOpenPrintView?.(card)}
                className="shrink-0 rounded-md bg-white p-0.5 transition hover:scale-105"
                title="Escanear o abrir vista imprimible del cartón"
              >
                <img
                  src={qrDataUrl}
                  alt={`QR Cartón Nº ${serialStr}`}
                  className={compact ? 'h-9 w-9' : 'h-11 w-11'}
                />
              </button>
            )}
            <div className="min-w-0">
              <div className="truncate text-[10px] font-bold text-slate-300">
                QR Cartón Nº {serialStr}
              </div>
              <div className="truncate text-[10px] text-slate-500">
                {formatDisplayDate(gameDate)}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-bold text-amber-300 hover:bg-slate-700 disabled:opacity-50"
              title="Descargar cartón en PDF"
            >
              <FileDown className="h-3 w-3" />
              {!compact && <span>PDF</span>}
            </button>
            {onOpenPrintView && (
              <button
                type="button"
                onClick={() => onOpenPrintView(card)}
                className="flex items-center gap-1 rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-bold text-slate-200 hover:bg-slate-700"
                title="Abrir vista para imprimir"
              >
                <Printer className="h-3 w-3" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
