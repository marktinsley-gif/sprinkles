// The picture to share when a game ends, 1080 by 1350, drawn with the game's own art.
import { doughnutName } from './stats.js';

export const SITE = 'marktinsley-gif.github.io/sprinkles';
const INK = '#41353a', CREAM = '#fbf3e0', PLUM = '#6e2a45', NAVY = '#28315a', FELL = '"IM Fell DW Pica", Georgia, serif', JOS = '"Josefin Sans", "Trebuchet MS", sans-serif';
const load = (src) => new Promise((ok) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

export async function poster({ rows, days, headline }) {
  const fonts = [`90px ${FELL}`, `italic 40px ${FELL}`, `700 40px ${JOS}`, `600 40px ${JOS}`].map((f) => document.fonts.load(f).catch(() => 0));
  const [street, star, ...dough] = await Promise.all([load('img/street.webp'), load('img/t/points.webp'), ...rows.map((r) => load(`img/d/${r.fav?.o.join('-') ?? 'plain'}.webp`)), ...fonts]);
  const W = 1080, H = 1350, c = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = c.getContext('2d');
  /** Writes one line, smaller if it wouldn't fit. */
  const write = (t, x, y, size, { font = FELL, style = '', fill = INK, align = 'left', max = W } = {}) => {
    g.textAlign = align; g.fillStyle = fill; g.font = `${style} ${size}px ${font}`;
    const w = g.measureText(t).width; if (w > max) g.font = `${style} ${Math.floor(size * max / w)}px ${font}`;
    g.fillText(t, x, y);
  };
  const box = (x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); };

  // a night sky full of sprinkles, over the street
  g.fillStyle = NAVY; g.fillRect(0, 0, W, H);
  if (street) g.drawImage(street, 165, 0, 670, 560, 0, 335, W, 903);
  const sky = g.createLinearGradient(0, 332, 0, 540); sky.addColorStop(0, NAVY); sky.addColorStop(1, '#28315a00'); g.fillStyle = sky; g.fillRect(0, 332, W, 208);
  const colours = ['#e58aa4', '#e9b045', '#fbf3e0', '#5aa7a0', '#9b86c4'];
  g.lineCap = 'round'; g.lineWidth = 9;
  for (let k = 0; k < 90; k++) { // always in the same places
    const x = (k * 397 + 60) % W, y = 24 + (k * 173) % 290, a = k * 1.7; if (x > 120 && x < 960 && y > 12) continue;
    g.strokeStyle = colours[k % 5]; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 20, y + Math.sin(a) * 20); g.stroke();
  }
  write('Sprinkles', W / 2, 172, 178, { fill: CREAM, align: 'center' });
  write('A Game of Doughnuts and Minor Disasters', W / 2, 272, 44, { fill: CREAM, align: 'center', style: 'italic' });

  // the scores, on a sheet of cream paper that is as tall as it needs to be
  const each = 158, foot = 112, tall = 172 + rows.length * each + 14, top = H - foot - 34 - tall, left = 48, wide = W - 96;
  g.fillStyle = '#0005'; box(left + 6, top + 10, wide, tall, 38); g.fill();
  g.fillStyle = CREAM; box(left, top, wide, tall, 38); g.fill(); g.lineWidth = 6; g.strokeStyle = INK; g.stroke();
  write(headline, W / 2, top + 96, 92, { align: 'center', max: wide - 80 });
  write(`after ${days} days of business`, W / 2, top + 141, 31, { align: 'center', font: JOS, style: '600', fill: PLUM });
  rows.forEach((r, k) => {
    const y = top + 172 + k * each, x = left + 26;
    if (r.won) { g.fillStyle = '#f6dc9b'; box(x - 8, y + 2, wide - 36, each - 10, 24); g.fill(); }
    if (dough[k]) g.drawImage(dough[k], x + 2, y + 10, 132, 132);
    write(r.name, x + 156, y + 56, 58, { max: r.shop ? 330 : 600 });
    if (r.shop) { const w = g.measureText(r.name).width; write(r.shop, x + 156 + w + 18, y + 54, 31, { font: JOS, style: '600', fill: PLUM, max: 640 - w - 18 }); }
    write(r.title, x + 156, y + 96, 37, { style: 'italic', max: 640 });
    write(r.why, x + 156, y + 131, 29, { font: JOS, style: '600', max: 640 });
    if (star) g.drawImage(star, left + wide - 158, y + 8, 134, 134);
    write(String(r.total), left + wide - 91, y + 92, 48, { max: 58, font: JOS, style: '700', fill: '#fff', align: 'center' });
  });

  g.fillStyle = PLUM; g.fillRect(0, H - foot, W, foot);
  write(`Play it at ${SITE}`, W / 2, H - foot / 2 + 15, 42, { font: JOS, style: '700', fill: CREAM, align: 'center', max: W - 60 });
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('No picture'))), 'image/jpeg', 0.9));
}
export const posterText = ({ rows, headline }) => `${headline} ${rows.map((r) => `${r.name} ${r.total}`).join(', ')}.\n\nRun a doughnut shop of your own: https://${SITE}/`;
export const posterAlt = ({ rows, headline }) => `${headline} ${rows.map((r) => `${r.name}, ${r.total} points. ${r.title}: ${r.why}.${r.fav ? ` Sold most: ${doughnutName(r.fav.o)}.` : ''}`).join(' ')}`;
