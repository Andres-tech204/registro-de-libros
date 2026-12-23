// Genera los iconos de la app (un libro abierto) sin dependencias: web/icons/icon.svg y los PNG.
// Uso: node scripts/make-icons.mjs. Los ficheros se guardan en el repo; la compilación no los regenera.
import { writeFile } from 'node:fs/promises';
import { crc32, deflateSync } from 'node:zlib';

const SIZE = 512;
const BG = '#2f6f4e';
/** Formas sobre un lienzo de 512×512, en orden de pintado. */
const SHAPES = [
  { fill: '#f6f4ef', points: [[96, 152], [248, 176], [248, 384], [96, 360]] }, // página izquierda
  { fill: '#ffffff', points: [[264, 176], [416, 152], [416, 360], [264, 384]] }, // página derecha
  { fill: '#e0a526', points: [[356, 150], [388, 145], [388, 240], [372, 224], [356, 242]] }, // marcapáginas
];

const hex = (color) => [1, 3, 5].map((i) => Number.parseInt(color.slice(i, i + 2), 16));

function inPolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function inRoundedSquare(x, y, radius) {
  const cx = Math.min(Math.max(x, radius), SIZE - radius);
  const cy = Math.min(Math.max(y, radius), SIZE - radius);
  return (x - cx) ** 2 + (y - cy) ** 2 <= radius ** 2;
}

/** Color RGBA del punto (x, y) del lienzo de 512, o null si es transparente. */
function colorAt(x, y, { radius, scale }) {
  if (!inRoundedSquare(x, y, radius)) return null;
  // El dibujo se escala alrededor del centro (iconos adaptables: zona segura).
  const ux = (x - SIZE / 2) / scale + SIZE / 2;
  const uy = (y - SIZE / 2) / scale + SIZE / 2;
  let color = BG;
  for (const shape of SHAPES) if (inPolygon(ux, uy, shape.points)) color = shape.fill;
  return [...hex(color), 255];
}

function render(px, options) {
  const samples = 4;
  const data = Buffer.alloc(px * px * 4);
  for (let y = 0; y < px; y++) {
    for (let x = 0; x < px; x++) {
      const acc = [0, 0, 0, 0];
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const c = colorAt(((x + (sx + 0.5) / samples) * SIZE) / px, ((y + (sy + 0.5) / samples) * SIZE) / px, options);
          if (c) for (let k = 0; k < 4; k++) acc[k] += c[k] * (k < 3 ? c[3] / 255 : 1);
        }
      }
      const n = samples * samples;
      const alpha = acc[3] / n;
      const i = (y * px + x) * 4;
      for (let k = 0; k < 3; k++) data[i + k] = alpha ? Math.round(acc[k] / n / (alpha / 255)) : 0;
      data[i + 3] = Math.round(alpha);
    }
  }
  return data;
}

function chunk(type, body) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(body.length);
  const typed = Buffer.concat([Buffer.from(type, 'ascii'), body]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(typed));
  return Buffer.concat([length, typed, crc]);
}

function png(px, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(px, 0);
  header.writeUInt32BE(px, 4);
  header.set([8, 6, 0, 0, 0], 8); // 8 bits, RGBA
  const rows = Buffer.alloc(px * (px * 4 + 1));
  for (let y = 0; y < px; y++) rgba.copy(rows, y * (px * 4 + 1) + 1, y * px * 4, (y + 1) * px * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <title>Mis libros y sagas</title>
  <rect width="512" height="512" rx="96" fill="${BG}"/>
${SHAPES.map((s) => `  <polygon points="${s.points.map((p) => p.join(',')).join(' ')}" fill="${s.fill}"/>`).join('\n')}
</svg>
`;

const ANY = { radius: 96, scale: 1 };
const MASKABLE = { radius: 0, scale: 0.8 };
await writeFile('web/icons/icon.svg', svg);
await writeFile('web/icons/icon-192.png', png(192, render(192, ANY)));
await writeFile('web/icons/icon-512.png', png(512, render(512, ANY)));
await writeFile('web/icons/icon-maskable-512.png', png(512, render(512, MASKABLE)));
console.log('Iconos generados en web/icons/');
