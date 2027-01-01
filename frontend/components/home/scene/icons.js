// The small files in the air on the first screen. Round the invoice: Office and Google documents.
// Round the photo: a blue JPG as on Windows, a HEIC tile as on an iPhone and a PNG page as on Linux.
// All of them are drawn here in the colours people know; none is a company's own logo.
import * as T from "three";

import { canvas, rr, tex } from "./kit";

const PX = 200;

/** Draws in a space that is 100 wide, whatever the size of the picture. */
function picture(w, h, draw) {
  const c = canvas(PX, Math.round((PX * h) / w)),
    x = c.getContext("2d");
  x.scale(PX / 100, PX / 100);
  draw(x);
  return tex(c);
}

function fill(x, colour, path) {
  x.fillStyle = colour;
  x.beginPath();
  path(x);
  x.fill();
}

function shade(x, from, to, stops) {
  const g = x.createLinearGradient(...from, ...to);
  stops.forEach((colour, i) => g.addColorStop(i / (stops.length - 1), colour));
  return g;
}

/** Two hills, the near one in front, between the left and right edge of a picture. */
function hills(x, [l, r, floor], far, near) {
  const w = r - l;
  fill(x, far, () => {
    x.moveTo(l + w * 0.34, floor);
    x.lineTo(l + w * 0.68, floor - w * 0.42);
    x.lineTo(r, floor - w * 0.08);
    x.lineTo(r, floor);
  });
  fill(x, near, () => {
    x.moveTo(l, floor);
    x.lineTo(l, floor - w * 0.2);
    x.lineTo(l + w * 0.26, floor - w * 0.46);
    x.lineTo(l + w * 0.74, floor);
  });
}

function label(x, words, size, y, colour, font) {
  x.fillStyle = colour;
  x.font = `800 ${size}px ${font}`;
  x.textAlign = "center";
  x.fillText(words, 50, y);
}

function jpg(x, font) {
  x.fillStyle = shade(x, [0, 0], [60, 84], ["#55c8ff", "#1286e8", "#0a55c4"]);
  x.fillRect(0, 0, 100, 84);
  fill(x, "#fff6c9", () => x.arc(72, 21, 9, 0, 7));
  hills(x, [0, 100, 58], "#9fdcff", "#ffffff");
  x.fillStyle = "#0a4cb4";
  x.fillRect(0, 57.5, 100, 27);
  label(x, "JPG", 22, 78.5, "#fff", font);
}

function heic(x, font) {
  x.fillStyle = "#fff";
  x.fillRect(0, 0, 100, 100);
  x.save();
  x.beginPath();
  x.roundRect(17, 15, 66, 50, 11);
  x.clip();
  x.fillStyle = shade(x, [17, 15], [83, 65], ["#ffb02e", "#ff5d5d", "#c153e6", "#3f8cff"]);
  x.fillRect(17, 15, 66, 50);
  fill(x, "#fff", () => x.arc(66, 29, 6, 0, 7));
  hills(x, [17, 83, 65], "rgba(255,255,255,.5)", "rgba(255,255,255,.92)");
  x.restore();
  label(x, "HEIC", 18, 86, "#1c1c1f", font);
}

/** A penguin standing on snow, on a page with a folded corner. */
function png(x, font) {
  x.fillStyle = "#fbfaf7";
  x.fillRect(0, 0, 100, 122);
  fill(x, "#d6d2c8", () => {
    x.moveTo(72, 0);
    x.lineTo(72, 28);
    x.lineTo(100, 28);
  });
  x.save();
  x.beginPath();
  x.roundRect(13, 33, 74, 54, 4);
  x.clip();
  x.fillStyle = shade(x, [0, 33], [0, 87], ["#ff9a3d", "#ffd08a"]);
  x.fillRect(13, 33, 74, 54);
  fill(x, "#fff", () => x.ellipse(50, 92, 52, 15, 0, 0, 7));
  for (const k of [-1, 1]) fill(x, "#1c1c1f", () => x.ellipse(50 + k * 12.5, 65, 4, 11, k * -0.35, 0, 7));
  fill(x, "#1c1c1f", () => x.ellipse(50, 62, 13, 21, 0, 0, 7));
  fill(x, "#fff", () => x.ellipse(50, 68, 8.6, 13.5, 0, 0, 7));
  for (const k of [-1, 1]) {
    fill(x, "#fff", () => x.ellipse(50 + k * 4.2, 49.5, 3.4, 4, 0, 0, 7));
    fill(x, "#1c1c1f", () => x.arc(50 + k * 3.6, 50, 1.6, 0, 7));
    fill(x, "#ffb703", () => x.ellipse(50 + k * 6, 82, 6, 2.8, 0, 0, 7));
  }
  fill(x, "#ffb703", () => {
    x.moveTo(45.5, 54);
    x.lineTo(54.5, 54);
    x.lineTo(50, 59.5);
  });
  x.restore();
  label(x, "PNG", 21, 110, "#d95300", font);
}

/** An Office file: a sheet in three shades of its colour with a letter on a dark tile. */
function office(x, font, letter, [light, mid, dark, tile]) {
  x.fillStyle = light;
  x.fillRect(0, 0, 100, 34);
  x.fillStyle = mid;
  x.fillRect(0, 31, 100, 32);
  x.fillStyle = dark;
  x.fillRect(0, 62, 100, 34);
  x.fillStyle = "rgba(0,0,0,.16)";
  x.beginPath();
  x.roundRect(8, 24, 56, 56, 8);
  x.fill();
  x.fillStyle = tile;
  x.beginPath();
  x.roundRect(5, 20, 56, 56, 8);
  x.fill();
  x.fillStyle = "#fff";
  x.font = `800 46px ${font}`;
  x.textAlign = "center";
  x.fillText(letter, 33, 64);
}

/** A Google file: one colour, a folded corner and what is in it in white. */
function google(x, colour, fold, draw) {
  x.fillStyle = colour;
  x.fillRect(0, 0, 100, 122);
  fill(x, fold, () => {
    x.moveTo(72, 0);
    x.lineTo(72, 28);
    x.lineTo(100, 28);
  });
  x.fillStyle = "#fff";
  draw();
}

const docs = (x) =>
  google(x, "#3b7ded", "#a9c7fa", () => [0, 1, 2, 3].forEach((i) => x.fillRect(22, 50 + i * 14, i === 3 ? 36 : 56, 7.5)));

const sheets = (x) =>
  google(x, "#12a05c", "#9adbb8", () => {
    x.fillRect(20, 48, 60, 50);
    x.fillStyle = "#12a05c";
    for (const y of [55, 69.5, 84]) for (const left of [27, 53.5]) x.fillRect(left, y, 19.5, 7.5);
  });

const slides = (x) =>
  google(x, "#f6b400", "#fde08a", () => {
    x.fillRect(20, 50, 60, 44);
    x.fillStyle = "#f6b400";
    x.fillRect(28, 60, 44, 24);
  });

/** A sheet with its top right corner cut off. */
function page(w, h, cut) {
  const s = new T.Shape(),
    x = w / 2,
    y = h / 2;
  s.moveTo(-x, -y);
  s.lineTo(x, -y);
  s.lineTo(x, y - cut);
  s.lineTo(x - cut, y);
  s.lineTo(-x, y);
  return s;
}

const BEVEL = 0.004;

/** A thin solid plate of 100 by `tall` with a picture on it, `w` wide in the scene. */
function plate(w, tall, outline, edge, draw) {
  const h = (w * tall) / 100,
    g = new T.ExtrudeGeometry(outline(w - 2 * BEVEL, h - 2 * BEVEL), {
      depth: 0.03,
      bevelEnabled: true,
      bevelSize: BEVEL,
      bevelThickness: BEVEL,
      bevelSegments: 2,
      curveSegments: 8,
    }),
    p = g.attributes.position,
    u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return {
    geometry: g,
    material: [
      new T.MeshStandardMaterial({ map: picture(w, h, draw), roughness: 0.42 }),
      new T.MeshStandardMaterial({ color: edge, roughness: 0.42 }),
    ],
  };
}

const sheet = (w, h) => page(w, h, w * 0.28),
  tile = (w, h) => rr(w, h, w * 0.1),
  app = (w, h) => rr(w, h, w * 0.24);

/** One plate per kind of file, for the stories that have files in the air. */
export function fileIcons(font) {
  return {
    pdf: [
      plate(0.29, 96, tile, "#1b5cbe", (x) => office(x, font, "W", ["#41a5ee", "#2b7cd3", "#185abd", "#103f91"])),
      plate(0.29, 96, tile, "#107c41", (x) => office(x, font, "X", ["#33c481", "#21a366", "#107c41", "#0b5c30"])),
      plate(0.25, 122, sheet, "#2f6ad0", docs),
      plate(0.25, 122, sheet, "#0d8049", sheets),
      plate(0.29, 96, tile, "#c43e1c", (x) => office(x, font, "P", ["#ff9a76", "#ed6c47", "#d35230", "#a33014"])),
      plate(0.25, 122, sheet, "#d69c00", slides),
    ],
    images: [
      plate(0.3, 84, tile, "#0a4cb4", (x) => jpg(x, font)),
      plate(0.27, 100, app, "#e4e4ea", (x) => heic(x, font)),
      plate(0.25, 122, sheet, "#e6e2d8", (x) => png(x, font)),
    ],
  };
}
