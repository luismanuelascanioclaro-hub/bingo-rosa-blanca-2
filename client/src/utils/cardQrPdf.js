import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import { COLUMNS, getPatternLabel } from './bingoHelpers';

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64) {
  const padded = b64.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function formatDisplayDate(isoDate) {
  if (!isoDate) return '';
  const parts = String(isoDate).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function encodeCardPayload(card, meta = {}) {
  const payload = {
    s: card.serial ?? card.number ?? 1,
    r: card.roomCode || meta.roomCode || '',
    d: card.gameDate || meta.gameDate || new Date().toISOString().slice(0, 10),
    p: (card.playerName || meta.playerName || '').slice(0, 24),
    m: meta.pattern || 'line',
    g: card.grid.flat()
  };
  return toBase64Url(JSON.stringify(payload));
}

export function decodeCardPayload(encoded) {
  try {
    const raw = JSON.parse(fromBase64Url(encoded));
    if (!Array.isArray(raw.g) || raw.g.length !== 25) return null;
    const grid = [];
    for (let r = 0; r < 5; r++) {
      grid.push(raw.g.slice(r * 5, r * 5 + 5));
    }
    const serial = Number(raw.s) || 1;
    return {
      serial,
      serialFormatted: String(serial).padStart(4, '0'),
      number: serial,
      roomCode: raw.r || '',
      gameDate: raw.d || '',
      playerName: raw.p || '',
      pattern: raw.m || 'line',
      grid
    };
  } catch {
    return null;
  }
}

export function buildCardQrUrl(card, meta = {}, baseOrigin = window.location.origin) {
  const encoded = encodeCardPayload(card, meta);
  return `${baseOrigin}/?carton=${encoded}`;
}

export async function generateQrDataUrl(text, width = 180) {
  return QRCode.toDataURL(text, {
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0f172a',
      light: '#ffffff'
    }
  });
}

function loadImageAsDataUrl(url) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 256;
        canvas.height = img.naturalHeight || 256;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL('image/jpeg', 0.92));
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

export async function downloadCardPdf(card, meta = {}, baseOrigin = window.location.origin) {
  const serialStr = card.serialFormatted || String(card.serial ?? card.number ?? 1).padStart(4, '0');
  const gameDate = card.gameDate || meta.gameDate || new Date().toISOString().slice(0, 10);
  const roomCode = card.roomCode || meta.roomCode || '-';
  const playerName = card.playerName || meta.playerName || 'Jugador';
  const patternName = getPatternLabel(meta.pattern || card.pattern || 'line');

  const qrUrl = buildCardQrUrl(card, { ...meta, roomCode, gameDate, playerName }, baseOrigin);
  const [qrDataUrl, logoDataUrl] = await Promise.all([
    generateQrDataUrl(qrUrl, 240),
    loadImageAsDataUrl('/rosa-blanca.jpg')
  ]);

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a5' });
  const pageW = doc.internal.pageSize.getWidth(); // 148mm

  // Outer decorative border
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.8);
  doc.roundedRect(8, 8, pageW - 16, 194, 4, 4);

  // Title banner
  doc.setFillColor(15, 23, 42);
  doc.roundedRect(12, 12, pageW - 24, 22, 3, 3, 'F');
  doc.setTextColor(251, 191, 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('BINGO ROSA BLANCA', pageW / 2, 21, { align: 'center' });
  doc.setTextColor(226, 232, 240);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'normal');
  doc.text('LA PLAYA DE BELÉN • NORTE DE SANTANDER', pageW / 2, 29, { align: 'center' });

  // Metadata box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.roundedRect(12, 37, pageW - 24, 18, 2, 2, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(`CARTÓN Nº ${serialStr}`, 16, 44.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Fecha de juego: ${formatDisplayDate(gameDate)}`, 16, 51);
  doc.text(`Sala: ${roomCode}   |   Jugador: ${playerName}`, pageW - 16, 44.5, { align: 'right' });
  doc.text(`Figura: ${patternName}`, pageW - 16, 51, { align: 'right' });

  // B I N G O Grid
  const gridLeft = 14;
  const gridTop = 59;
  const cellSize = (pageW - 28) / 5; // 24mm
  const colColors = [
    [14, 165, 233],  // B
    [244, 63, 94],   // I
    [16, 185, 129],  // N
    [245, 158, 11],  // G
    [139, 92, 246]   // O
  ];

  // Header letters
  COLUMNS.forEach((letter, c) => {
    const x = gridLeft + c * cellSize;
    doc.setFillColor(...colColors[c]);
    doc.roundedRect(x + 0.6, gridTop, cellSize - 1.2, 11, 1.5, 1.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.text(letter, x + cellSize / 2, gridTop + 7.8, { align: 'center' });
  });

  // 5x5 cells
  const cellsStartY = gridTop + 13;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      const x = gridLeft + c * cellSize;
      const y = cellsStartY + r * cellSize;
      const num = card.grid[r][c];

      doc.setDrawColor(148, 163, 184);
      doc.setLineWidth(0.35);
      doc.setFillColor(255, 255, 255);
      doc.roundedRect(x + 0.6, y + 0.6, cellSize - 1.2, cellSize - 1.2, 1.5, 1.5, 'FD');

      if (num === 0) {
        if (logoDataUrl) {
          doc.addImage(logoDataUrl, 'JPEG', x + 1.4, y + 1.4, cellSize - 2.8, cellSize - 2.8);
        } else {
          doc.setTextColor(180, 83, 9);
          doc.setFontSize(8);
          doc.setFont('helvetica', 'bold');
          doc.text('ROSA BLANCA', x + cellSize / 2, y + cellSize / 2 + 1, { align: 'center' });
        }
      } else {
        doc.setTextColor(15, 23, 42);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(17);
        doc.text(String(num), x + cellSize / 2, y + cellSize / 2 + 2.5, { align: 'center' });
      }
    }
  }

  // Footer QR Verification section
  const footerY = cellsStartY + 5 * cellSize + 4;
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.3);
  doc.line(14, footerY, pageW - 14, footerY);

  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', 14, footerY + 2, 24, 24);
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('QR Oficial de Verificación e Impresión', 42, footerY + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  doc.text(
    [
      `Cartón Nº ${serialStr} • Fecha: ${formatDisplayDate(gameDate)} • Sala: ${roomCode}`,
      'Escanea este código QR desde cualquier celular Android o iPhone',
      'para ver todos los números, imprimir o descargar este cartón en PDF.'
    ],
    42,
    footerY + 13.5
  );

  doc.save(`Carton_Bingo_N${serialStr}_${gameDate}.pdf`);
}
