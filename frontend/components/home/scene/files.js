// The file that travels through the story: one object per mode, each driven by the chapter position p.
import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

import { filtered } from "./sky";
import { S, canvas, card, clamp, dusty, lerp, mat, mesh, poly, rr, tex } from "./kit";

// ---------- PDF ----------
export function makePdf({ fonts }) {
  const g = new T.Group(),
    W = 2.15,
    H = 3.04,
    N = 7,
    cw = 860,
    ch = 1216;
  // Only the top sheet lifts a corner. On the others it would poke through the sheet in front.
  const sheet = (curl) => {
    const geo = new T.PlaneGeometry(W, H, 14, 18),
      gp = geo.attributes.position;
    for (let i = 0; i < gp.count; i++) {
      const x = gp.getX(i) / W,
        y = gp.getY(i) / H;
      gp.setZ(i, 0.1 * x * x + curl * Math.max(0, x + y - 0.62) ** 2);
    }
    geo.computeVertexNormals();
    return geo;
  };
  const top = sheet(0.88),
    under = sheet(0);
  const c = canvas(cw, ch),
    x = c.getContext("2d"),
    front = tex(c);
  const rows = [
    ["Customer", "Amirtha Yogan", 1],
    ["Phone", "555 0142", 1],
    ["Bird", "Scarlet macaw"],
    ["Address", "14 Sample Street", 1],
    ["Work done", "Wing check, nail trim"],
  ];
  const sig = [];
  for (let i = 0; i <= 90; i++) {
    const t = i / 90;
    sig.push([430 + t * 320 + Math.sin(t * 21) * 26, 1050 - Math.sin(t * 27) * 46 * (1 - t * 0.6) - t * 16]);
  }
  const own = [];
  let key = "";
  function draw(red, sign) {
    const k = ((red * 60) | 0) + "/" + ((sign * 90) | 0) + "/" + own.length;
    if (k === key) return;
    key = k;
    x.fillStyle = "#fff";
    x.fillRect(0, 0, cw, ch);
    x.fillStyle = "#c62828";
    x.fillRect(0, 0, cw, 150);
    x.fillStyle = "#fff";
    x.font = `800 58px ${fonts.head}`;
    x.fillText("Sample invoice", 64, 95);
    rows.forEach(([a, b, secret], i) => {
      const y = 265 + i * 112;
      x.fillStyle = "#77737b";
      x.font = `500 27px ${fonts.body}`;
      x.fillText(a, 64, y);
      x.fillStyle = "#1c1c1f";
      x.font = `600 41px ${fonts.body}`;
      x.fillText(b, 64, y + 48);
      if (secret) {
        const n = [0, 1, 3].indexOf(i),
          t = clamp(red * 3 - n);
        x.fillStyle = "#111";
        x.fillRect(58, y + 8, (x.measureText(b).width + 16) * t, 56);
      }
    });
    x.fillStyle = "#e9e8eb";
    x.fillRect(64, 838, cw - 128, 4);
    x.fillStyle = "#1c1c1f";
    x.font = `700 46px ${fonts.body}`;
    x.fillText("Total", 64, 912);
    x.textAlign = "right";
    x.fillText("Rs 2,450", cw - 64, 912);
    x.textAlign = "left";
    x.fillStyle = "#a9a6ad";
    x.fillRect(400, 1088, 396, 3);
    x.font = `500 25px ${fonts.body}`;
    x.fillText("Signature", 400, 1128);
    x.strokeStyle = "#1f3fae";
    x.lineWidth = 7;
    x.lineCap = x.lineJoin = "round";
    x.beginPath();
    sig.slice(0, (sign * 91) | 0).forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b)));
    x.stroke();
    x.beginPath();
    own.forEach((q) => (q[2] ? x.moveTo(q[0], q[1]) : x.lineTo(q[0], q[1])));
    x.stroke();
    front.needsUpdate = true;
  }
  draw(0, 0);
  const inner = [0, 1, 2].map((k) => {
    const d = canvas(430, 608),
      q = d.getContext("2d");
    q.fillStyle = "#fff";
    q.fillRect(0, 0, 430, 608);
    q.fillStyle = ["#f0b429", "#2444c0", "#0b7350"][k];
    q.fillRect(34, 40, [210, 362, 150][k], [26, 130, 150][k]);
    q.fillStyle = "#cfced3";
    for (let i = 0; i < 12; i++) q.fillRect(34, 222 + i * 28, 362 - ((i * 67 + k * 40) % 130), 9);
    return tex(d);
  });
  // A soft shadow under every sheet keeps white paper readable on white paper
  const shade = (() => {
    const d = canvas(256, 362),
      q = d.getContext("2d");
    q.shadowColor = "#000";
    q.shadowBlur = 26;
    q.shadowOffsetX = 1000;
    q.fillRect(28 - 1000, 28, 200, 306);
    return tex(d);
  })();
  const shadeGeo = new T.PlaneGeometry(W * 1.2, H * 1.14);
  const pages = Array.from({ length: N }, (_, i) => {
    const m = mat("#fff", { map: i ? inner[(i - 1) % 3] : front, side: T.DoubleSide, roughness: 0.75 }),
      o = mesh(i ? under : top, m);
    o.shade = mesh(
      shadeGeo,
      dusty(new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false })),
      [0.03, -0.06, -0.03],
    );
    o.shade.raycast = () => {};
    o.add(o.shade);
    g.add(o);
    return o;
  });
  // Where each sheet waits before the merge: [x, y, turn, lean x, lean y]. Every sheet keeps its own depth.
  const SPREAD = [
    [0, 0, -0.05, 0, 0],
    [-1.4, 0.6, 0.19, 0.02, -0.025],
    [1.2, 0.5, -0.16, -0.015, 0.025],
    [-1.2, -0.95, -0.13, 0.015, 0.02],
    [1.1, -1.05, 0.12, 0.02, -0.015],
    [-0.35, 1.4, 0.07, -0.02, 0.015],
    [0.35, -1.5, -0.06, 0.015, -0.02],
  ];
  const at = (px, py) => new T.Vector3((px / cw - 0.5) * W, (0.5 - py / ch) * H, 0.09);
  return {
    g,
    h: 3.3,
    pages,
    draw,
    own,
    cw,
    ch,
    update(p, t) {
      const scatter = p < 0.5 ? 0.2 + 0.8 * S(0.1, 0.6, p) : 1 - S(0.68, 1.2, p),
        red = S(1.7, 2.25, p),
        sign = S(2.66, 3.02, p),
        thin = S(3.05, 3.3, p);
      pages.forEach((o, i) => {
        const f = clamp(scatter * 1.4 - i * 0.05 * (1 - scatter) * Math.min(1, scatter * 4)),
          [x, y, turn, lx, ly] = SPREAD[i],
          loose = 1 - thin;
        o.position.set(
          x * f + i * 0.03 * loose,
          y * f - i * 0.026 * loose + Math.sin(t * 1.1 + i) * 0.04 * f,
          -i * (lerp(0.012, 0.075, loose) + 0.2 * f) + 0.5 * f,
        );
        o.rotation.set(lx * f, ly * f, turn * f + (i % 2 ? 0.01 : -0.008) * i * loose);
        o.shade.material.opacity = 0.3 * loose;
        o.shade.visible = loose > 0.02;
      });
      draw(red, sign);
      g.scale.setScalar(1 - thin * 0.2);
      this.h = 3.3 * (1 - thin * 0.2);
      let tip = null;
      if (red > 0.01 && red < 0.99) {
        const n = Math.min(2, (red * 3) | 0),
          r = [0, 1, 3][n];
        tip = at(66 + (red * 3 - n) * 230, 265 + r * 112 + 36);
      } else if (sign > 0.01 && sign < 0.995) tip = at(...sig[(sign * 90) | 0]);
      this.tip = tip;
      this.nib = red < 0.99 ? "#111111" : "#1f3fae";
    },
  };
}

// ---------- Images ----------
/** How the macaw holds still for its photo: wings high, turned a little. */
const REST = { beat: 0.04, turn: 0.5, y: 0.05 };

export function makeImages({ shots, macaw }) {
  const g = new T.Group(),
    W = 3.5,
    H = 2.62,
    full = shots(1120, 840, REST),
    empty = shots(1120, 840, { show: false }),
    bird = macaw?.make(),
    // How large the photographed world is on the print
    SCALE = W / (2 * 7.2 * Math.tan((13 * Math.PI) / 180) * (1120 / 840)),
    dull = filtered(full, "saturate(.2) contrast(.7) brightness(1.02)");
  const quad = (c, z, o = {}) => {
    const m = mesh(
      new T.PlaneGeometry(1, 1),
      mat("#fff", { map: c && tex(c), roughness: 0.5, transparent: true, ...o }),
    );
    m.position.z = z;
    g.add(m);
    return m;
  };
  const plate = mesh(new RoundedBoxGeometry(1, 1, 0.06, 4, 0.025), mat("#fff", { roughness: 0.6 }));
  g.add(plate);
  const ck = canvas(448, 336),
    q = ck.getContext("2d");
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 12; j++) {
      q.fillStyle = (i + j) % 2 ? "#fff" : "#cfd4d2";
      q.fillRect(i * 28, j * 28, 28, 28);
    }
  const check = quad(ck, 0.034),
    bg = quad(empty, 0.038),
    sharp = quad(full, 0.042),
    flat = quad(dull, 0.046);
  const win = (m, u0, u1, v0, v1) => {
    const a = m.geometry.attributes,
      ps = [
        [u0, v1],
        [u1, v1],
        [u0, v0],
        [u1, v0],
      ];
    ps.forEach(([u, v], i) => {
      a.position.setXY(i, (u - 0.5) * W, (v - 0.5) * H);
      a.uv.setXY(i, u, v);
    });
    a.position.needsUpdate = a.uv.needsUpdate = true;
  };
  const sweep = mesh(new T.BoxGeometry(0.035, H + 0.3, 0.05), new T.MeshBasicMaterial({ color: "#ffffff" }));
  g.add(sweep);
  const marks = [0, 1, 2, 3].map((i) => {
    const b = new T.Group(),
      m = mat("#0b7350", { roughness: 0.3 }),
      sx = i % 2 ? 1 : -1,
      sy = i < 2 ? 1 : -1;
    b.add(
      mesh(new RoundedBoxGeometry(0.5, 0.09, 0.09, 2, 0.03), m, [-sx * 0.2, 0, 0]),
      mesh(new RoundedBoxGeometry(0.09, 0.5, 0.09, 2, 0.03), m, [0, -sy * 0.2, 0]),
    );
    b.s = [sx, sy];
    g.add(b);
    return b;
  });
  // Pressed flat against the print at first, then it fills out
  const press = new T.Group();
  g.add(press);
  if (bird) press.add(bird.object);
  let beat = REST.beat,
    lastP = 0,
    rush = 0;
  /** The bird stands up out of the print, then beats its wings its own way: gently in the air, hard while you scroll. */
  function fly(p, t, dt, cut, pop) {
    const { object, pose } = bird,
      speed = dt > 0 ? Math.min(4, Math.abs(p - lastP) / dt) : 0;
    lastP = p;
    rush += (speed - rush) * (1 - Math.exp(-5 * dt));
    if (pop > 0.02) beat += dt * (0.85 + rush * 1.5) * Math.min(1, pop * 2.2);
    else beat = REST.beat;
    pose(beat);

    // Each downstroke lifts the body a little
    const lift = Math.sin(beat * Math.PI * 2) * 0.07 * pop,
      air = S(0.15, 1, pop),
      size = 2.7 * SCALE * lerp(1, 1.4, air);
    press.visible = cut > 0.12;
    press.scale.z = lerp(0.04, 1, S(0.12, 0.75, cut));
    object.scale.setScalar(size);
    press.position.set(
      Math.sin(pop * Math.PI) * -0.45 + Math.sin(t * 0.7) * 0.1 * air,
      air * 0.34 + lift + Math.sin(t * 1.1) * 0.05 * air,
      0.1 + air * 1.45,
    );
    object.rotation.set(
      -0.12 * air,
      lerp(REST.turn, 0.12, air) + Math.sin(t * 0.45) * 0.16 * air,
      Math.sin(pop * Math.PI) * 0.3 + Math.sin(t * 0.7 + 1) * 0.06 * air,
    );
  }
  return {
    g,
    h: 3,
    update(p, t, dt) {
      const wake = S(0.7, 1.25, p),
        cr = S(1.7, 2.25, p),
        cut = S(2.68, 2.95, p),
        pop = S(2.8, 3.3, p),
        fr = [lerp(0, 0.13, cr), lerp(1, 0.87, cr), lerp(0, 0.07, cr), lerp(1, 0.88, cr)];
      const w = (fr[1] - fr[0]) * W,
        h = (fr[3] - fr[2]) * H,
        cx = ((fr[0] + fr[1] - 1) / 2) * W,
        cy = ((fr[2] + fr[3] - 1) / 2) * H;
      plate.scale.set(w + 0.24, h + 0.24, 1);
      plate.position.set(cx, cy, 0);
      for (const m of [check, bg, sharp]) win(m, ...fr);
      const s = lerp(fr[0], fr[1], wake);
      win(flat, s, fr[1], fr[2], fr[3]);
      flat.visible = wake < 0.999;
      sweep.visible = wake > 0.005 && wake < 0.995;
      sweep.position.set((s - 0.5) * W, 0, 0.09);
      sharp.material.opacity = 1 - S(0, 0.35, cut);
      bg.material.opacity = 1 - S(0.35, 1, cut);
      sharp.visible = cut < 0.36;
      marks.forEach((b) => {
        const o = S(1.5, 1.72, p) * (1 - S(2.35, 2.5, p));
        b.visible = o > 0.01;
        b.scale.setScalar(Math.max(0.01, o));
        b.position.set(cx + b.s[0] * (w / 2 + 0.03), cy + b.s[1] * (h / 2 + 0.03), 0.12);
      });
      if (bird) fly(p, t, dt, cut, pop);
      this.tip = null;
    },
  };
}

// ---------- Videos ----------
export function makeVideos({ shots, still }) {
  const g = new T.Group(),
    FL = 1.28,
    HT = 1.55,
    good = 6,
    bad = 3;
  const strip = (pics) => {
    const fw = 360,
      fh = 436,
      c = canvas(fw * pics.length, fh),
      x = c.getContext("2d");
    x.fillStyle = "#17171b";
    x.fillRect(0, 0, c.width, fh);
    pics.forEach((im, i) => {
      x.drawImage(im, i * fw + 12, 62, fw - 24, fh - 124);
      x.globalCompositeOperation = "destination-out";
      for (let k = 0; k < 6; k++)
        for (const y of [17, fh - 45]) {
          x.beginPath();
          x.roundRect(i * fw + 15 + k * 60, y, 30, 28, 7);
          x.fill();
        }
      x.globalCompositeOperation = "source-over";
    });
    const t = tex(c);
    t.wrapS = T.RepeatWrapping;
    return t;
  };
  // Six frames are one whole wing beat, so the loop at the end never jumps
  const A = strip(
      Array.from({ length: good }, (_, i) =>
        shots(448, 416, {
          beat: i / good,
          turn: 0.95,
          x: -0.75 + i * 0.3,
          y: Math.sin((i / good) * 6.28) * 0.12,
          z: 7.4,
        }),
      ),
    ),
    B = strip(
      Array.from({ length: bad }, (_, i) =>
        filtered(
          shots(448, 416, { beat: i / 3, x: 1.9 + i * 0.35, y: 0.9, z: 4.6, drift: i * 0.2 }),
          "blur(7px) saturate(.55)",
        ),
      ),
    );
  const SEG = 130,
    build = (map) => {
      const ge = new T.PlaneGeometry(1, 1, SEG, 1),
        m = mesh(
          ge,
          mat("#fff", { map, side: T.DoubleSide, alphaTest: 0.5, roughness: 0.32, metalness: 0.05 }),
        );
      m.frustumCulled = false;
      g.add(m);
      return m;
    };
  const a = build(A),
    b = build(B),
    LA = 4.1,
    LOOP = good * FL,
    LB = bad * FL,
    x0 = -2.5;
  const wave = (s, t) => [
    x0 + s * 0.93,
    0.3 * Math.sin(s * 0.85 + 0.4 + t * 0.5),
    0.75 * Math.sin(s * 0.72 + 2.2 + t * 0.35),
  ];
  function shape(m, s0, len, n, off, ring, t) {
    const fr = len / FL;
    const P = m.geometry.attributes.position,
      U = m.geometry.attributes.uv;
    // The strip bends like real film: its total turn grows from 0 to a full circle
    for (let i = 0; i <= SEG; i++) {
      const f = i / SEG,
        s = s0 + f * len,
        [x, y, z] = wave(s, t),
        u = f * fr - off;
      let X = x,
        Y = y,
        Z = z;
      if (ring > 0.002) {
        const th = (f - 0.5) * 2 * Math.PI * ring,
          rad = len / (2 * Math.PI * ring),
          mid = (x0 + len * 0.465) * (1 - ring),
          flatten = (1 - ring) ** 2;
        X = mid + rad * Math.sin(th);
        Y = y * flatten;
        Z = z * flatten + rad * (Math.cos(th) - 1) + (ring * len) / (2 * Math.PI);
      }
      P.setXYZ(i, X, Y + HT / 2, Z);
      P.setXYZ(i + SEG + 1, X, Y - HT / 2, Z);
      U.setXY(i, u / n, 1);
      U.setXY(i + SEG + 1, u / n, 0);
    }
    P.needsUpdate = U.needsUpdate = true;
    m.geometry.computeVertexNormals();
  }
  const sc = new T.Group(),
    steel = mat("#d9dbe1", { metalness: 0.9, roughness: 0.22 }),
    grip = mat("#2444c0", { roughness: 0.35 });
  const blades = [1, -1].map((k) => {
    const o = new T.Group(),
      e = new T.ExtrudeGeometry(
        poly([
          [0, -0.09],
          [1.45, -0.015],
          [1.5, 0.03],
          [0, 0.1],
        ]),
        { depth: 0.035, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.012 },
      );
    o.add(mesh(e, steel));
    const h = mesh(new T.TorusGeometry(0.27, 0.075, 12, 30), grip, [-0.78, -0.17, 0.02]);
    h.scale.x = 1.25;
    o.add(h);
    const s = mesh(new RoundedBoxGeometry(0.62, 0.12, 0.07, 3, 0.03), grip, [-0.22, -0.05, 0.02]);
    s.rotation.z = 0.2;
    o.add(s);
    if (k < 0) o.scale.y = -1;
    o.position.z = k * 0.03;
    sc.add(o);
    return o;
  });
  sc.add(mesh(new T.CylinderGeometry(0.06, 0.06, 0.12, 16).rotateX(Math.PI / 2), steel));
  sc.rotation.z = Math.PI / 2;
  g.add(sc);
  let run = 0;
  return {
    g,
    h: 2.4,
    update(p, t, dt) {
      const snip = S(0.9, 1.02, p),
        fall = S(1, 1.32, p),
        ring = S(2.66, 3.18, p),
        back = S(1.6, 2.35, p),
        tt = still.matches ? 0 : t;
      // The strip runs on while it is flat and stands still once it is a loop
      run += dt * (p > 1.5 && p < 2.5 ? -0.35 : 0.35) * (1 - ring);
      const off =
        p * 2.2 * (1 - S(1.5, 1.6, p)) +
        S(1.5, 1.6, p) * 3.4 -
        back * 5 +
        S(2.5, 3.1, p) * 3 +
        run;
      shape(a, 0, lerp(LA, LOOP, ring), good, off, ring, tt);
      shape(b, LA + fall * 0.15, LB, bad, tt * 0.35 * (p < 0.5 ? 1 : 0), 0, tt);
      b.position.set(fall * 1.1, -fall * 6, fall * 0.8);
      b.rotation.z = -fall * 0.9;
      b.visible = fall < 0.995;
      const [cx, cy, cz] = wave(LA, tt),
        inn = S(0.62, 0.86, p) * (1 - S(1.15, 1.36, p));
      sc.visible = inn > 0.01;
      sc.position.set(cx, cy - lerp(5, 1.05, inn), cz + 0.1);
      const open = lerp(0.42, 0.03, snip) + Math.sin(t * 3) * 0.03 * (1 - snip);
      blades[0].rotation.z = -open;
      blades[1].rotation.z = open;
      a.rotation.x = lerp(0, 0.22, ring);
      a.position.y = 0;
      a.scale.setScalar(lerp(1, 1.18, ring));
      this.tip = null;
    },
  };
}

// ---------- Social ----------
/** A plain modern phone: metal frame, glass front and back, two cameras. No maker's mark. */
function phoneBody() {
  const g = new T.Group(),
    metal = mat("#c3cede", { metalness: 0.85, roughness: 0.24 }),
    dark = mat("#08090c", { roughness: 0.12 }),
    back = mat("#dbe5f4", { roughness: 0.16, metalness: 0.1 });
  const slab = (w, h, radius, depth, bevel) => {
    const e = new T.ExtrudeGeometry(rr(w, h, radius), {
      depth,
      bevelEnabled: true,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 5,
      curveSegments: 16,
    });
    e.translate(0, 0, -depth / 2);
    return e;
  };
  g.add(mesh(slab(1.7, 3.48, 0.28, 0.1, 0.045), metal, [0, 0, -0.03]));
  g.add(mesh(card(1.74, 3.52, 0.3), dark, [0, 0, 0.066]));
  const glass = mesh(card(1.72, 3.5, 0.29), back, [0, 0, -0.127]);
  glass.rotation.y = Math.PI;
  g.add(glass);
  // Cameras, top left when the phone is turned round
  g.add(mesh(slab(1.42, 0.86, 0.22, 0.05, 0.02), back, [0, 1.2, -0.15]));
  for (const x of [0.42, -0.16]) {
    const ring = mesh(new T.CylinderGeometry(0.27, 0.27, 0.07, 40), metal, [x, 1.2, -0.2]),
      lens = mesh(new T.CylinderGeometry(0.225, 0.225, 0.08, 40), dark, [x, 1.2, -0.205]);
    ring.rotation.x = lens.rotation.x = Math.PI / 2;
    g.add(ring, lens);
  }
  const flash = mesh(
    new T.CylinderGeometry(0.065, 0.065, 0.07, 24),
    mat("#fff3cf", { roughness: 0.3 }),
    [-0.53, 1.36, -0.16],
  );
  flash.rotation.x = Math.PI / 2;
  g.add(flash);
  for (const [y, h] of [
    [0.95, 0.52],
    [0.35, 0.32],
  ])
    g.add(mesh(new RoundedBoxGeometry(0.03, h, 0.055, 3, 0.014), metal, [0.905, y, -0.03]));
  return g;
}

export function makeSocial({ shots, fonts }) {
  const g = new T.Group(),
    phone = new T.Group();
  g.add(phone);
  phone.add(phoneBody());
  const reel = shots(504, 1040, { z: 10.6, y: 0.35, turn: 0.95, beat: 0.1 }),
    sq = shots(600, 600, { z: 7, beat: 0.3, turn: 0.35 }),
    pin = shots(520, 780, { z: 8.6, beat: 0.96, turn: -0.8, y: 0.2 }),
    wide = shots(680, 510, { z: 6.6, beat: 0.55, turn: 0.7 });
  const c = canvas(504, 1040),
    x = c.getContext("2d"),
    st = tex(c);
  let key = "";
  const pill = (a, b, w, h, r, f) => {
    x.fillStyle = f;
    x.beginPath();
    x.roundRect(a, b, w, h, r);
    x.fill();
  };
  function screen(load) {
    const k = (load * 50) | 0;
    if (k === key) return;
    key = k;
    x.drawImage(reel, 0, 0);
    const gr = x.createLinearGradient(0, 700, 0, 1040);
    gr.addColorStop(0, "rgba(0,0,0,0)");
    gr.addColorStop(1, "rgba(0,0,0,.75)");
    x.fillStyle = gr;
    x.fillRect(0, 700, 504, 340);
    x.beginPath();
    x.arc(62, 920, 30, 0, 7);
    x.fillStyle = "#ffb703";
    x.fill();
    x.fillStyle = "#fff";
    x.font = `700 30px ${fonts.body}`;
    x.fillText("macaw.daily", 108, 918);
    x.font = `500 24px ${fonts.body}`;
    x.fillText("Morning flight", 108, 950);
    for (let i = 0; i < 3; i++) {
      x.beginPath();
      x.arc(452, 640 + i * 92, 30, 0, 7);
      x.fillStyle = "rgba(255,255,255,.9)";
      x.fill();
    }
    x.fillStyle = "#c62828";
    x.beginPath();
    x.arc(444, 634, 9, 0, 7);
    x.arc(460, 634, 9, 0, 7);
    x.fill();
    x.beginPath();
    x.moveTo(435, 638);
    x.lineTo(469, 638);
    x.lineTo(452, 657);
    x.fill();
    if (load > 0) {
      pill(40, 440, 424, 150, 34, "#fff");
      x.fillStyle = "#1c1c1f";
      x.font = `700 32px ${fonts.body}`;
      x.fillText(load < 1 ? "Saving the file" : "Saved", 74, 502);
      pill(74, 530, 356, 20, 10, "#dddce0");
      pill(74, 530, Math.max(20, 356 * load), 20, 10, "#c62828");
    }
    st.needsUpdate = true;
  }
  screen(0);
  const scr = mesh(
    card(1.64, 3.42, 0.25),
    dusty(new T.MeshBasicMaterial({ map: st, toneMapped: false })),
    [0, 0, 0.072],
  );
  phone.add(scr, mesh(new T.CircleGeometry(0.045, 24), mat("#050506", { roughness: 0.2 }), [0, 1.55, 0.076]));
  const lc = canvas(900, 190),
    l = lc.getContext("2d");
  l.fillStyle = "#fff";
  l.fillRect(0, 0, 900, 190);
  l.fillStyle = "#c62828";
  l.fillRect(0, 0, 26, 190);
  l.fillStyle = "#1c1c1f";
  l.font = `700 52px ${fonts.body}`;
  l.fillText("instagram.com/reel/…", 74, 114);
  const slip = mesh(card(2.5, 0.53, 0.1), mat("#fff", { map: tex(lc), side: T.DoubleSide }));
  g.add(slip);
  const out = [
    [reel, 0.98, 1.72, "reel.mp4", 1.72, 0.1, 0.5],
    [sq, 1.35, 1.35, "post.jpg", -1.75, 0.95, 0.35],
    [pin, 1.02, 1.5, "pin.jpg", -1.62, -0.82, 0.75],
    [wide, 1.5, 1.14, "threads.mp4", 1.62, -1.25, 0.95],
  ].map(([im, w, h, name, X, Y, Z], i) => {
    const o = new T.Group(),
      cc = canvas(560, Math.round((560 * (h + 0.32)) / w)),
      d = cc.getContext("2d");
    d.fillStyle = "#fff";
    d.fillRect(0, 0, 560, cc.height);
    const ih = (560 * h) / w - 24;
    d.save();
    d.beginPath();
    d.roundRect(24, 24, 512, ih, 20);
    d.clip();
    const k = Math.max(512 / im.width, ih / im.height);
    d.drawImage(
      im,
      24 + (512 - im.width * k) / 2,
      24 + (ih - im.height * k) / 2,
      im.width * k,
      im.height * k,
    );
    d.restore();
    d.fillStyle = "#1c1c1f";
    d.font = `700 52px ${fonts.body}`;
    d.fillText(name, 34, cc.height - 46);
    o.add(mesh(new RoundedBoxGeometry(w, h + 0.32, 0.05, 3, 0.024), mat("#fff")));
    o.add(mesh(card(w - 0.02, h + 0.3, 0.04), mat("#fff", { map: tex(cc), roughness: 0.6 }), [0, 0, 0.028]));
    o.to = [X, Y, Z];
    o.i = i;
    g.add(o);
    return o;
  });
  return {
    g,
    h: 3.9,
    update(p, t) {
      const fly = S(0.62, 1.08, p),
        load = S(1.08, 1.45, p);
      slip.visible = fly > 0.01 && fly < 0.98;
      slip.position.set(lerp(-4.2, 0.1, fly), lerp(1.6, 0.1, fly), lerp(2.6, 0.2, fly));
      slip.rotation.set(0.1, lerp(0.3, 0, fly), lerp(-0.2, 0, fly));
      slip.scale.setScalar(lerp(1, 0.55, S(0.7, 1, fly)));
      screen(load);
      phone.rotation.y = -S(1.5, 2, p) * 0.32;
      phone.position.x = -S(1.55, 2.1, p) * 0.35 + S(2.55, 3, p) * 0.35;
      out.forEach((o) => {
        const q = o.i ? S(2.58 + o.i * 0.09, 2.92 + o.i * 0.09, p) : S(1.68, 2.2, p);
        o.visible = q > 0.01;
        const [X, Y, Z] = o.to;
        o.position.set(
          lerp(phone.position.x, X, q),
          lerp(0, Y, q) + Math.sin(t * 1.2 + o.i * 2) * 0.05 * q,
          lerp(-0.12, Z, q),
        );
        o.rotation.set(0, (1 - q) * 0.3 - X * 0.1, q * (X > 0 ? -0.07 : 0.07));
        o.scale.setScalar(lerp(0.6, 1, q));
      });
      this.tip = null;
    },
  };
}
