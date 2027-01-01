// The homepage's 3D story. Loaded on demand from the browser only, so no other page carries three.js.
import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

import { makeImages, makePdf, makeSocial, makeVideos } from "./files";
import { fileIcons } from "./icons";
import { S, canvas, card, clamp, dis, lerp, mesh, poly, rnd, rr, tex } from "./kit";
import { loadMacaw, loadMagnifier, loadPen } from "./models";
import { makeSky } from "./sky";

/**
 * Draws the story behind the chapters. `story` is the live scroll position and mode,
 * kept up to date by the story engine, which calls `update` when either changes.
 */
export async function createScene({ stage, holderElement, story, modes, fonts, onBlocked }) {
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  const cv = document.createElement("canvas");
  holderElement.append(cv);
  const listeners = new AbortController(),
    on = (target, name, run, options) =>
      target.addEventListener(name, run, { ...options, signal: listeners.signal });

  const R = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true });
  R.toneMapping = T.NeutralToneMapping;
  R.shadowMap.enabled = true;
  R.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(),
    cam = new T.PerspectiveCamera(30, 1, 0.1, 60);
  cam.position.z = 12;
  const pm = new T.PMREMGenerator(R);
  const env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.62;
  const sun = new T.DirectionalLight("#fff6ea", 2.1);
  sun.position.set(-3.5, 5, 7);
  scene.add(sun);
  const rim = new T.DirectionalLight("#ffffff", 1.1);
  rim.position.set(5, 2, -3);
  scene.add(rim);

  // What the files are made from. The pictures arrive with the macaw.
  const scissors = import("./scissors").then(({ makeScissors }) => makeScissors()).catch(() => []);
  const ctx = { shots: null, macaw: null, scissors, fonts, still };

  // ---------- shared props ----------
  const inkMat = new T.MeshStandardMaterial({ color: "#c62828", roughness: 0.3 });
  const pen = new T.Group(),
    penModel = await loadPen(inkMat).catch(() => null);
  if (penModel) {
    // Turned so the three buttons face the viewer and the clip sits behind
    penModel.object.rotation.y = Math.PI * 0.86;
    pen.add(penModel.object);
  }
  pen.rotation.set(0.5, 0, -0.62);
  scene.add(pen);
  const loupe = new T.Group();
  scene.add(loupe);
  loadMagnifier(inkMat).then(
    (model) => {
      // Handle down to the right, as a right hand holds it
      model.rotation.z = Math.PI / 4;
      loupe.add(model);
    },
    () => {},
  );
  // The tick: one brush stroke, pointed at both ends. Its upper and lower edges are drawn apart and meet at the points.
  const TN = 96,
    TURN = 30,
    bend = (a, b, c, t) => [0, 1].map((k) => a[k] * (1 - t) ** 2 + 2 * b[k] * t * (1 - t) + c[k] * t * t),
    START = [-0.98, 0.1],
    END = [1.3, 1.5],
    edge = (c1, corner, c2) =>
      Array.from({ length: TN + 1 }, (_, i) =>
        i <= TURN ? bend(START, c1, corner, i / TURN) : bend(corner, c2, END, (i - TURN) / (TN - TURN)),
      ),
    upper = edge([-0.56, 0.02], [-0.27, -0.34], [0.26, 0.66]),
    lower = edge([-0.66, -0.34], [-0.25, -0.88], [0.46, 0.3]);
  /** Push an edge out by `grow`, to the left (1) or the right (-1) of the way the stroke runs. */
  function outset(line, grow, side) {
    const way = (i) => {
      const [a, b] = [line[i], line[i + 1]],
        d = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return [(b[0] - a[0]) / d, (b[1] - a[1]) / d];
    };
    return line.map(([x, y], i) => {
      const a = way(Math.max(0, i - 1)),
        b = way(Math.min(TN - 1, i));
      // The points stay points: they move out along the stroke, not across it.
      if (i === 0) return [x - b[0] * grow * 2.6, y - b[1] * grow * 2.6];
      if (i === TN) return [x + a[0] * grow * 2.6, y + a[1] * grow * 2.6];
      const nx = -(a[1] + b[1]) * side,
        ny = (a[0] + b[0]) * side,
        k = (2 * grow) / Math.max(1, nx * nx + ny * ny);
      return [x + nx * k, y + ny * k];
    });
  }
  const stroke = (grow) => {
      const g = new T.PlaneGeometry(1, 1, TN, 1),
        P = g.attributes.position,
        top = outset(upper, grow, 1),
        low = outset(lower, grow, -1);
      // Both edges must end on the same point, or the tip would be blunt.
      for (const i of [0, TN]) top[i] = low[i] = [0, 1].map((k) => (top[i][k] + low[i][k]) / 2);
      for (let i = 0; i <= TN; i++) {
        P.setXYZ(i, ...top[i], 0);
        P.setXYZ(i + TN + 1, ...low[i], 0);
      }
      return g;
    },
    /** Where the pen is when a share `t` of the tick is drawn. */
    strokeAt = (t) => {
      const i = Math.round(clamp(t) * TN);
      return [0, 1].map((k) => (upper[i][k] + lower[i][k]) / 2);
    },
    flatInk = (color) => new T.MeshBasicMaterial({ color, side: T.DoubleSide, toneMapped: false }),
    tickMat = flatInk("#c62828"),
    edgeMat = flatInk("#ffffff"),
    tick = new T.Group(),
    tickParts = [mesh(stroke(0.02), edgeMat), mesh(stroke(0), tickMat, [0, 0, 0.02])];
  tick.add(...tickParts);
  scene.add(tick);
  // The floor plate of the last chapter: a clock face with one mark per minute
  const plate = new T.Group(),
    plateMat = new T.MeshStandardMaterial({ roughness: 0.42, metalness: 0.15 }),
    rimMat = new T.MeshStandardMaterial({ roughness: 0.3, metalness: 0.2 }),
    sweepMat = flatInk("#ffffff");
  plate.add(
    mesh(new T.CylinderGeometry(2.3, 2.38, 0.16, 96), plateMat, [0, -0.08, 0]),
    mesh(new T.TorusGeometry(2.33, 0.045, 12, 120).rotateX(Math.PI / 2), rimMat),
  );
  // The time left, as a band that shrinks clockwise
  const SN = 120,
    sweep = mesh(
      new T.RingGeometry(1.42, 1.56, SN, 1, 0, Math.PI * 2).rotateX(-Math.PI / 2),
      sweepMat,
      [0, 0.008, 0],
    );
  sweep.rotation.y = Math.PI / 2;
  const pool = mesh(
    new T.CircleGeometry(1.36, 64).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: "#000", transparent: true, opacity: 0.22 }),
    [0, 0.006, 0],
  );
  const pegs = new T.InstancedMesh(
    new RoundedBoxGeometry(0.1, 0.09, 0.36, 2, 0.035),
    new T.MeshStandardMaterial({ roughness: 0.35 }),
    15,
  );
  plate.add(sweep, pool, pegs);
  scene.add(plate);
  // Dust
  const DN = 700,
    dust = new T.InstancedMesh(
      new T.PlaneGeometry(0.085, 0.11),
      new T.MeshStandardMaterial({ side: T.DoubleSide, roughness: 0.7 }),
      DN,
    );
  dust.frustumCulled = false;
  scene.add(dust);
  const dd = Array.from({ length: DN }, () => [
    rnd() - 0.5,
    rnd() - 0.5,
    (rnd() - 0.5) * 0.5,
    (rnd() - 0.3) * 3.4,
    rnd() * 2.6 - 0.5,
    (rnd() - 0.4) * 3,
    rnd() * 9,
  ]);
  /** How much bigger, and further from the middle, something looks at this depth than at the file's. */
  const nearer = (z) => 12 / (12 - z);
  // Small things in the air, different per mode: files where the story has them, otherwise plain shapes
  const bits = [];
  {
    const tri = new T.ExtrudeGeometry(
        poly([
          [-0.11, -0.13],
          [0.14, 0],
          [-0.11, 0.13],
        ]),
        { depth: 0.05, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 },
      ),
      icons = fileIcons(fonts.body),
      shapes = {
        videos: [tri, ["#ffffff", "#ffb703", "#9db2ff"]],
        social: [new T.TorusGeometry(0.13, 0.045, 12, 26), ["#ffffff", "#c62828", "#1c1c1f"]],
      };
    /** Files lying on top of each other cannot be read: pushes them apart and keeps them all small. */
    const spread = (places) => {
      for (const d of places) d[4] = (0.95 + (d[4] - 0.6) * 0.3) / nearer(d[2]);
      for (let round = 0; round < 20; round++)
        for (const a of places)
          for (const b of places) {
            const na = nearer(a[2]),
              nb = nearer(b[2]),
              x = a[0] * na - b[0] * nb,
              y = a[1] * na - b[1] * nb,
              far = Math.hypot(x, y);
            if (a === b || far > 0.68) continue;
            const push = (0.68 - far) / 2 / (far || 1);
            a[0] += (x * push) / na;
            a[1] += (y * push) / na;
            b[0] -= (x * push) / nb;
            b[1] -= (y * push) / nb;
          }
      // One that would cross the file goes behind it, same place and size on screen, so the file stays readable
      for (const d of places) {
        const near = nearer(d[2]);
        if (d[2] < -1 || Math.abs(d[0] * near) > 2.3 || Math.abs(d[1] * near) > 2.1) continue;
        d[2] = -1.2;
        for (const i of [0, 1, 4]) d[i] *= near / nearer(d[2]);
      }
    };
    const add = (k, geometry, material, places) => {
      const m = new T.InstancedMesh(geometry, material, places.length);
      m.frustumCulled = false;
      m.d = places;
      scene.add(m);
      bits.push([k, m]);
      return m;
    };
    for (const k of ["pdf", "images", "videos", "social"]) {
      const places = Array.from({ length: 30 }, () => {
        const a = rnd() * 6.28,
          r = 2 + rnd() * 2.4;
        return [Math.cos(a) * r, Math.sin(a) * r * 0.8, rnd() * 5 - 2.6, rnd() * 6, 0.6 + rnd() * 1.1];
      });
      if (icons[k]) {
        spread(places);
        icons[k].forEach(({ geometry, material }, j) =>
          add(k, geometry, material, places.filter((_, i) => i % icons[k].length === j)),
        );
      } else {
        const [geometry, colours] = shapes[k],
          m = add(k, geometry, new T.MeshStandardMaterial({ roughness: 0.35, side: T.DoubleSide }), places);
        places.forEach((_, i) => m.setColorAt(i, new T.Color(colours[i % colours.length])));
      }
    }
  }
  // Wide silk ribbons: behind the file in the hero, across the page while it is worked on
  const silk = (() => {
    const c = canvas(512, 256),
      x = c.getContext("2d");
    x.fillStyle = "#e9e9e9";
    x.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 16; i++) {
      const y = rnd() * 256 - 20,
        h = 34 + rnd() * 70,
        d = rnd() > 0.5,
        g = x.createLinearGradient(0, y, 0, y + h);
      const k = d ? "255,255,255" : "188,188,188";
      g.addColorStop(0, `rgba(${k},0)`);
      g.addColorStop(0.5, `rgba(${k},${0.16 + rnd() * 0.26})`);
      g.addColorStop(1, `rgba(${k},0)`);
      x.fillStyle = g;
      x.fillRect(0, y, 512, h);
    }
    // A woven hem, so the edge reads as a clean line
    x.fillStyle = "#cfcfcf";
    x.fillRect(0, 7, 512, 2);
    x.fillRect(0, 247, 512, 2);
    x.fillStyle = "#fff";
    x.fillRect(0, 0, 512, 7);
    x.fillRect(0, 249, 512, 7);
    return tex(c);
  })();
  const RN = 150,
    ribbons = [0, 1].map(() => {
      const g = new T.PlaneGeometry(1, 1, RN, 1),
        m = mesh(
          g,
          new T.MeshStandardMaterial({
            side: T.DoubleSide,
            roughness: 0.34,
            map: silk,
            emissiveMap: silk,
            emissiveIntensity: 0.6,
          }),
        );
      m.frustumCulled = false;
      scene.add(m);
      return m;
    });
  let head = 0,
    tail = 0,
    p5 = false;
  const ra = new T.Vector3(),
    rb = new T.Vector3(),
    tn = new T.Vector3(),
    sd = new T.Vector3(),
    up = new T.Vector3();
  // Both ends stay off screen all the time: a ribbon leaves by the same side in the hero and across the page,
  // so its end never crosses the picture while one path turns into the other.
  function ribPath(n, f, ph, hero, cx, cy, sc, show, o) {
    const far = Math.max(9.5, half * 1.6 + 1.5),
      jx = lerp(-far, far, f),
      jy =
        (n ? 7.2 - 9.2 * S(-0.12, 1, f) : -6.6 + 8.6 * S(-0.05, 0.95, f)) +
        Math.sin(f * 6 + ph) * (0.35 + f * 0.8),
      jz = -4 - n * 2 + Math.cos(f * 5 + ph) * 0.45;
    const right = half * 1.5 + 1.5 - cx,
      wave = Math.sin(f * 6.6 + ph * 0.6);
    const hx = cx + (n ? lerp(phone ? -right - 2 * cx : -1.2 * sc, right, f) : lerp(-4.6 * sc, right, f)),
      hy =
        (n ? lerp(phone ? cy + 0.3 : 6.8, cy - 3.4 * sc, f) : lerp(-7, cy + 4.8 * sc, f)) +
        sc * wave * (n ? 0.5 : 0.85),
      hz = -3.7 - n * 2 + Math.cos(f * 6 + ph * 0.5) * 0.45;
    return o.set(lerp(p5 ? -jx : jx, hx, hero), lerp(jy, hy, hero) - (1 - show) * 8, lerp(jz, hz, hero));
  }
  function flow(m, n, p, t, show, hero, cx, cy, sc) {
    const P = m.geometry.attributes.position,
      ph = p * (n ? -1.5 : 1.9) + t * 0.22 + n * 2.1;
    p5 = p > 4;
    const wide = lerp(n ? 0.75 : 1.15, (n ? 0.8 : 1.25) * sc, hero);
    for (let i = 0; i <= RN; i++) {
      const f = i / RN;
      ribPath(n, f, ph, hero, cx, cy, sc, show, ra);
      ribPath(n, f + 0.004, ph, hero, cx, cy, sc, show, rb);
      tn.subVectors(rb, ra).normalize();
      sd.set(-tn.y, tn.x, 0).normalize();
      up.crossVectors(tn, sd);
      const a = 0.75 * Math.sin(f * 5 + ph * 0.9 + n),
        w = wide * S(0, 0.1, head * 1.12 - f) * S(0, 0.1, f - tail * 1.12 + 0.1);
      sd.multiplyScalar(Math.cos(a) * w).addScaledVector(up, Math.sin(a) * w);
      P.setXYZ(i, ra.x + sd.x, ra.y + sd.y, ra.z + sd.z);
      P.setXYZ(i + RN + 1, ra.x - sd.x, ra.y - sd.y, ra.z - sd.z);
    }
    P.needsUpdate = true;
    m.geometry.computeVertexNormals();
  }
  // Soft shadow
  const shade = (() => {
    const c = canvas(256, 256),
      x = c.getContext("2d"),
      g = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgba(0,0,0,.5)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    x.fillStyle = g;
    x.fillRect(0, 0, 256, 256);
    const m = mesh(
      new T.PlaneGeometry(4.2, 0.9),
      new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false }),
    );
    scene.add(m);
    return m;
  })();
  // The screen that plays the recordings
  const screenG = new T.Group(),
    sm = new T.MeshBasicMaterial({ toneMapped: false });
  {
    const e = new T.ExtrudeGeometry(rr(4.75, 3.32, 0.18), {
      depth: 0.1,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.03,
      bevelSegments: 4,
    });
    e.translate(0, 0, -0.12);
    screenG.add(
      mesh(e, new T.MeshStandardMaterial({ color: "#e9eaee", metalness: 0.7, roughness: 0.3 })),
      mesh(card(4.55, 3.128, 0.1), sm, [0, 0, 0.015]),
    );
    scene.add(screenG);
  }
  const vids = {};
  for (const k of ["pdf", "images", "videos"]) {
    const v = document.createElement("video");
    Object.assign(v, {
      muted: true,
      loop: true,
      playsInline: true,
      preload: "none",
      src: `/home/demo-${k}.mp4`,
    });
    const poster = new T.TextureLoader().load(`/home/demo-${k}.jpg`, () => wake());
    poster.colorSpace = T.SRGBColorSpace;
    const t = new T.VideoTexture(v);
    t.colorSpace = T.SRGBColorSpace;
    vids[k] = { v, t, poster };
  }
  let paused = still.matches;

  // ---------- the four files ----------
  const makers = { pdf: makePdf, images: makeImages, videos: makeVideos, social: makeSocial },
    files = {},
    holder = new T.Group();
  scene.add(holder);
  function file(k) {
    if (!files[k]) {
      files[k] = makers[k](ctx);
      files[k].g.visible = false;
      holder.add(files[k].g);
      // Taking the pictures borrowed the canvas: put the story back before anyone sees it.
      size();
      R.render(scene, cam);
    }
    return files[k];
  }

  let W = 0,
    H = 0,
    half = 5,
    phone = false;
  function size() {
    W = stage.clientWidth;
    H = stage.clientHeight;
    R.setPixelRatio(Math.min(devicePixelRatio, W < 820 ? 1.75 : 2));
    R.setSize(W, H, false);
    cam.aspect = W / H;
    cam.updateProjectionMatrix();
    half = Math.tan(Math.PI / 12) * 12 * cam.aspect;
    // A phone on its side has no room above or below the words, so it gets the wide layout
    phone = W <= 820 && H > 520;
    measure();
    wake();
  }
  /**
   * On a phone the words are on top and the file goes in the space they leave, which depends on the screen,
   * the mode and the font. Per chapter: the middle of that space and its height, in the units of the scene.
   */
  let room = [];
  function measure() {
    if (!phone || !H) return;
    const unit = (2 * Math.tan(Math.PI / 12) * cam.position.z) / H;
    room = [...stage.querySelectorAll("[data-chapter]")].map((chapter, i) => {
      const words = [...chapter.children].filter((o) => !o.matches(".hs-hint") && o.offsetHeight),
        top = Math.max(...words.map((o) => o.offsetTop + o.offsetHeight)) + 16,
        // The hint stands at the bottom of the first screen, the small mode switch on the others
        bottom = H - (i ? 82 : 48),
        tall = Math.max(bottom - top, H * 0.2);
      return [(H / 2 - (bottom - tall / 2)) * unit, tall * unit];
    });
  }
  const roomAt = (p) => {
    const i = Math.min(5, Math.floor(p)),
      t = p >= 6 ? 1 : S(0.25, 0.75, p - i);
    return room[i].map((a, k) => lerp(a, room[i + 1][k], t));
  };
  // x as a share of half the width, y, scale, turn, tilt
  const POSE = [
    [0.44, 0.02, 1.08, -0.5, 0.08],
    [0.44, 0, 1.1, -0.28, 0.05],
    [0.43, 0, 1.16, 0.22, 0.02],
    [0.44, -0.05, 1.12, -0.3, 0.05],
    [0.46, 0, 0.9, 0.35, 0],
    [-0.46, 0.04, 0.95, 0.3, 0.03],
    [0.46, 0.5, 0.74, -0.3, 0.04],
  ];
  // While it is checked the file fills its side of the screen. The wide ones have less room to grow, above all on a phone.
  const CHECK = { pdf: [1.62, 1.5], images: [1.18, 1.08], videos: [1.42, 1.3], social: [1.14, 1] };
  // The magnifier, the tick and the pen that draws it stay in front of everything, the macaw's wings too.
  // `near` shrinks what stands there, so it looks the size and sits where it would at the file.
  const FRONT = 3.9,
    near = (z) => 1 - z / cam.position.z;
  const pose = (p) => {
    const i = Math.min(5, Math.floor(p)),
      // The last move waits until the tick is drawn.
      t = p >= 6 ? 1 : i === 5 ? S(0.34, 0.78, p - i) : S(0.25, 0.75, p - i);
    return POSE[i].map((a, k) => lerp(a, POSE[i + 1][k], t));
  };

  // ---------- input ----------
  let mx = 0,
    my = 0,
    signing = false;
  const ray = new T.Raycaster(),
    M = new T.Vector2();
  function signAt(e, first) {
    if (shown !== "pdf" || story.p < 2.95 || story.p > 3.45) return false;
    const r = stage.getBoundingClientRect();
    M.set(((e.clientX - r.left) / W) * 2 - 1, 1 - ((e.clientY - r.top) / H) * 2);
    ray.setFromCamera(M, cam);
    const f = files.pdf,
      h = ray.intersectObject(f.pages[0])[0];
    if (!h) return false;
    const y = (1 - h.uv.y) * f.ch;
    if (first && y < f.ch * 0.7) return false;
    f.own.push([h.uv.x * f.cw, y, first]);
    wake();
    return true;
  }
  on(stage, "pointerdown", (e) => {
    if (e.target.closest("a,button,input,form")) return;
    signing = signAt(e, true);
  });
  on(
    window,
    "pointermove",
    (e) => {
      mx = (e.clientX / innerWidth) * 2 - 1;
      my = (e.clientY / innerHeight) * 2 - 1;
      if (signing) signAt(e, false);
      wake();
    },
    { passive: true },
  );
  for (const n of ["pointerup", "pointercancel"])
    on(window, n, () => {
      signing = false;
    });

  // ---------- frame ----------
  let shown = story.mode,
    swap = 1,
    want = story.mode,
    sp = story.p,
    sx = 0,
    sy = 0,
    last = 0,
    clock = 0,
    raf = 0,
    seen = true,
    px = null;
  const Q = new T.Object3D(),
    V = new T.Vector3(),
    colA = new T.Color(),
    colB = new T.Color(),
    white = new T.Color("#fff");
  const ZERO = new T.Matrix4().makeScale(0, 0, 0);
  function frame(now) {
    raf = 0;
    if (!W || !H || !Number.isFinite(story.p)) return;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    const calm = still.matches;
    if (!calm) clock += dt;
    const k = (r) => (calm ? 1 : 1 - Math.exp(-r * dt));
    sp += ((calm ? Math.round(story.p * 4) / 4 : story.p) - sp) * k(9);
    sx += (mx - sx) * k(4);
    sy += (my - sy) * k(4);
    // Switching: the old file sinks away, the new one comes up
    if (want !== shown) {
      swap = calm ? 0 : swap - dt * 3.1;
      // The macaw may still be on its way
      if (swap <= 0 && want !== "pdf" && !ctx.shots) swap = 0;
      else if (swap <= 0) {
        file(shown).g.visible = false;
        shown = want;
        swap = calm ? 1 : 0;
        inkMat.color.set(modes[shown].ink);
        head = 0;
        tail = 0;
      }
    } else swap = Math.min(1, swap + dt * (swap < 1 ? 1.9 : 0));
    const f = file(shown),
      p = sp,
      t = calm ? 0 : clock,
      burst = 1 - swap,
      e = swap < 1 && want === shown ? 1 - (1 - swap) ** 3 * Math.cos(swap * 5) : swap * swap;
    const [fx, fy, posed, ry, rx] = pose(p),
      soc = shown === "social",
      big = lerp(1, CHECK[shown][phone ? 1 : 0], S(4.3, 4.75, p) * (1 - S(5.42, 5.76, p))),
      fs = posed * big;
    // File
    const away = soc ? 0 : S(3.5, 3.78, p) * (1 - S(4.25, 4.55, p)),
      cx = phone ? (shown === "images" ? -0.1 * S(2.4, 2.8, p) : 0) : fx * half,
      [midY, tall] = phone ? roomAt(p) : [fy, 0],
      // The plate under the file in the last chapter takes room too
      onPlate = S(5.5, 5.8, p),
      base = phone
        ? Math.min(1, half / 2.7, tall / (f.h * fs * 1.08 + onPlate * 1.5))
        : Math.min(1, half / 4.6);
    const cy = phone ? midY + onPlate * 0.7 * base : midY;
    f.g.visible = swap > 0.01 && away < 0.98;
    holder.position.set(cx, cy + (calm ? 0 : Math.sin(t * 0.9) * 0.05) - away * 1.2 - burst * 0.9, -away * 5);
    holder.scale.setScalar(
      Math.max(0.001, fs * base * (shown === "images" ? 1.06 : 1) * clamp(e, 0, 1.15) * (1 - away * 0.7)),
    );
    // Files lean with the mouse for depth. They never turn round.
    holder.rotation.set(
      rx + sy * 0.07,
      ry + sx * 0.13 + (calm ? 0 : Math.sin(t * 0.6) * 0.05),
      p < 0.5 ? 0.07 * (1 - S(0.2, 0.5, p)) : 0,
    );
    f.update(p, t, calm ? 0 : dt);
    const floor = cy - (f.h / 2) * base * fs - (phone ? 0.12 : 0.2);
    const gone = clamp((p - 5.75) / 0.85);
    dis.uDis.value = S(0.05, 1, gone);
    dis.uMid.value = holder.position.y;
    dis.uH.value = f.h * holder.scale.y * 1.15;
    shade.position.set(cx, floor + 0.02, -0.6);
    shade.scale.setScalar(base * big * (1 - away) * swap + 0.001);
    shade.material.opacity =
      0.42 * (1 - S(5.45, 5.6, p)) * (1 - S(0.3, 0.7, p) * (1 - S(1.1, 1.4, p)) * (shown === "pdf" ? 1 : 0));
    // Silk ribbons: unroll behind the file on arrival, run out and come back in the new colour on a switch
    const flowing = (1 - S(5.42, 5.62, p)) * (1 - S(3.4, 3.56, p) * (1 - S(4.44, 4.6, p))),
      hero = 1 - S(0.35, 0.9, p),
      md = modes[shown];
    if (want === shown) {
      head = calm ? 1 : Math.min(1, head + dt / 1.25);
      tail = 0;
    } else {
      tail = 1 - swap;
    }
    ribbons.forEach((m, n) => {
      m.visible = flowing > 0.01 && head > 0.01;
      if (!m.visible) return;
      flow(m, n, p, t, flowing, hero, cx, cy, base);
      colA.set(md.ink).lerp(white, n ? 0.78 : 0.55);
      colB.set(md.rib[n]);
      colA.lerp(colB, hero);
      m.material.emissive.copy(colA);
      m.material.emissiveIntensity = lerp(0.78, 0.6, hero);
      m.material.color.copy(colA).multiplyScalar(lerp(0.32, 0.55, hero));
    });
    inkMat.color.lerp(colB.set(md.ink), k(8));
    tickMat.color.set(md.ink);
    // White round the dark inks, dark round the yellow, which white would wash out
    edgeMat.color.set(md.on);
    // Pen
    const tickT = S(5.07, 5.3, p),
      tickSize = phone ? 1.2 * base : 1.12,
      tickX = cx + (phone ? 0.76 * base : 0.95),
      tickY = cy - (phone ? 0.9 * base : 0.75),
      vis = p < 0.75 || f.tip || (p > 4.95 && p < 5.55);
    let tx = cx + (phone ? 0.64 * base : 0.55),
      ty = cy - (phone ? 1.7 * base : 1.75),
      tz = phone ? 1.2 : 1.9,
      ps = phone ? base : 0.95;
    if (p < 0.75) {
      ty -= S(0.3, 0.7, p) * 6;
    } else if (f.tip) {
      holder.updateMatrixWorld();
      V.copy(f.tip);
      V.z += 0.05;
      f.pages[0].localToWorld(V);
      tx = V.x;
      ty = V.y;
      tz = V.z;
      ps *= 0.95;
    } else if (p > 4.5) {
      // In from below once the magnifier has left, out over the top when the tick is done
      const [u, v] = strokeAt(tickT);
      tz = FRONT + 0.04;
      tx = (tickX + u * tickSize) * near(tz);
      ty = (tickY + v * tickSize - (1 - S(4.99, 5.07, p)) * 6 + S(5.31, 5.48, p) * 7) * near(tz);
      ps *= near(tz) * 1.15;
    } else ty -= 6;
    px ||= { x: tx, y: ty - 5, z: tz };
    // While it draws the tick the pen must sit exactly on the end of the stroke, however fast the page scrolls
    const pk = p > 4.6 ? 1 : k(f.tip ? 22 : 11);
    px.x += (tx - px.x) * pk;
    px.y += (ty - px.y) * pk;
    px.z += (tz - px.z) * pk;
    pen.visible = vis || px.y > -5;
    pen.position.set(px.x, px.y, px.z);
    pen.scale.setScalar(ps);
    // The grip is the chosen ink, the buttons are the others
    if (penModel) {
      const others = Object.values(modes).filter((m) => m.id !== want);
      penModel.keys.forEach((key, i) => key.color.lerp(colB.set((others[i] ?? modes[want]).ink), k(10)));
      // The point carries the colour it is writing in
      if (f.tip) penModel.nibInk.color.set(f.nib);
      else penModel.nibInk.color.copy(inkMat.color);
    }
    pen.rotation.y = calm ? 0 : Math.sin(t) * 0.1;
    // Check
    tick.position.set(tickX * near(FRONT), tickY * near(FRONT), FRONT);
    tick.scale.setScalar(tickSize * near(FRONT));
    // It is wiped off from its start, in the direction it was drawn
    const drawn = Math.round(tickT * TN),
      wiped = Math.round(S(5.4, 5.54, p) * TN);
    tick.visible = drawn > wiped;
    for (const part of tickParts) part.geometry.setDrawRange(wiped * 6, (drawn - wiped) * 6);
    // The magnifier comes in from the left, looks the file over and is gone again before the pen arrives
    const lt = S(4.58, 4.88, p),
      out = 1 - S(4.48, 4.62, p) * (1 - S(4.86, 4.98, p)),
      reach = base * big * 0.72;
    loupe.visible = out < 0.99;
    loupe.scale.setScalar((phone ? 1.25 * base : 1.2) * near(FRONT));
    loupe.position.set(
      lerp(cx + Math.sin(lt * 9) * 0.6 * reach, -half - 2.6, out) * near(FRONT),
      (cy + lerp(1.25, -1.1, lt) * reach + out * 0.5) * near(FRONT),
      FRONT,
    );
    loupe.rotation.set(-0.15, 0.25, out * 0.5);
    // The plate rises under the file, then loses a mark every minute
    const pv = S(5.5, 5.74, p),
      left = 1 - gone;
    plate.visible = pv > 0.01;
    if (plate.visible) {
      // It comes up where the file is going, not where the file still is
      plate.position.set(phone ? 0 : POSE[6][0] * half, floor - (1 - pv) * 3, 0);
      plate.rotation.set(0.3 + sy * 0.03, sx * 0.05, 0);
      plate.scale.setScalar(base * (phone ? 1.02 : 1));
      colB.set(modes[shown].deep).lerp(white, 0.13);
      plateMat.color.copy(colB);
      rimMat.color.set(modes[shown].ink);
      sweepMat.color.set(modes[shown].rib[0]);
      sweep.geometry.setDrawRange(0, Math.ceil(left * SN) * 6);
      for (let i = 0; i < 15; i++) {
        const a = (i / 15) * Math.PI * 2,
          lit = clamp(left * 15 - (14 - i));
        Q.position.set(Math.sin(a) * 1.92, 0.03 + lit * 0.04, -Math.cos(a) * 1.92);
        Q.rotation.set(0, -a, 0);
        Q.scale.set(1, lerp(0.4, 1, lit), lerp(0.7, 1, lit));
        Q.updateMatrix();
        pegs.setMatrixAt(i, Q.matrix);
        colA.copy(colB).lerp(white, 0.12 + lit * 0.88);
        pegs.setColorAt(i, colA);
      }
      pegs.instanceMatrix.needsUpdate = pegs.instanceColor.needsUpdate = true;
    }
    // Dust
    dust.visible = gone > 0.03;
    if (dust.visible) {
      const w = (shown === "videos" ? 2.6 : shown === "images" ? 3.3 : 2.3) * holder.scale.x,
        h = f.h * holder.scale.y;
      for (let i = 0; i < DN; i++) {
        const d = dd[i],
          from = (0.5 - d[1]) * 0.62,
          q = clamp((gone - from * 0.9) / 0.42);
        if (q <= 0 || q >= 1) {
          dust.setMatrixAt(i, ZERO);
          continue;
        }
        Q.position.set(
          cx + d[0] * w + d[3] * 0.45 * q,
          Math.max(floor + 0.06, holder.position.y + d[1] * h + d[4] * 0.5 * q - 3.4 * q * q),
          d[2] + d[5] * 0.45 * q,
        );
        Q.rotation.set(d[6] + q * 7, d[6] * 2 + q * 5, q * 4);
        Q.scale.setScalar(1 - q * q);
        Q.updateMatrix();
        dust.setMatrixAt(i, Q.matrix);
      }
      dust.instanceMatrix.needsUpdate = true;
    }
    // Air
    const unit = (2 * half) / W; // one pixel
    for (const [n, m] of bits) {
      const v = (1 - S(0.25, 0.6, p)) * (n === shown ? swap : 0);
      m.visible = v > 0.01;
      if (!m.visible) continue;
      m.d.forEach((d, i) => {
        const icon = n === "pdf" || n === "images",
          out = 1 + burst * 1.6 + S(0.1, 0.6, p) * 0.8,
          q = phone ? 1.12 * base : 1,
          near = nearer(d[2]),
          floor = (cy - tall / 2) / near;
        Q.position.set(
          cx + d[0] * out * q + sx * d[2] * 0.12 + (icon ? Math.sin(t * 0.55 + d[3] * 2) * 0.16 : 0),
          cy + d[1] * out * q + Math.sin(t * 0.8 + d[3]) * (icon ? 0.18 : 0.12) - sy * d[2] * 0.1,
          d[2],
        );
        const nod = Math.sin(t * 0.5 + d[3]) * 0.22,
          sway = Math.sin(t * 0.4 + d[3] * 2) * 0.22;
        // The files keep their face to the viewer while they drift, the rest lies any way round
        if (icon)
          Q.rotation.set(
            nod - sy * 0.12,
            sway * 1.4 - 0.12 + sx * 0.16,
            0.34 * Math.sin(d[3] * 5) + Math.sin(t * 0.6 + d[3]) * 0.14,
          );
        else Q.rotation.set(d[3] + nod, d[3] * 2 + sway, d[3]);
        Q.scale.setScalar(
          d[4] *
            v *
            q *
            (phone
              ? (1 - S(cy + tall / 2 - 0.3, cy + tall / 2, Q.position.y)) * S(floor + 0.1, floor + 0.3, Q.position.y)
              : S(cx - 2.9, cx - 2.3, Q.position.x) *
                (1 - S(1.7, 2.1, Q.position.y)) *
                // The words in the bottom right corner stay free
                (1 -
                  S(half - 250 * unit, half - 205 * unit, Q.position.x * near) *
                    (1 - S(75 * unit, 110 * unit, Q.position.y * near + half / cam.aspect)))),
        );
        Q.updateMatrix();
        m.setMatrixAt(i, Q.matrix);
      });
      m.instanceMatrix.needsUpdate = true;
    }
    // Screen
    const sv = soc ? 0 : S(3.52, 3.85, p) * (1 - S(4.25, 4.52, p));
    screenG.visible = sv > 0.01;
    const vd = vids[shown],
      play = screenG.visible && !paused && seen && !document.hidden;
    if (vd) {
      if (play && vd.v.paused) {
        vd.v.preload = "auto";
        vd.v.play().catch(() => {
          paused = true;
          onBlocked();
        });
      }
      const m = vd.v.readyState > 1 ? vd.t : vd.poster;
      if (sm.map !== m) {
        sm.map = m;
        sm.needsUpdate = true;
      }
    }
    for (const n in vids) if ((n !== shown || !play) && !vids[n].v.paused) vids[n].v.pause();
    if (screenG.visible) {
      const q = phone ? Math.min((half * 1.86) / 4.8, tall / 3.5) : Math.min(1.2, half / 4.5);
      screenG.scale.setScalar(Math.max(0.001, sv * q));
      screenG.position.set(phone ? 0 : half * 0.42, (phone ? midY : 0) - (1 - sv) * 2, 0);
      screenG.rotation.set(
        0.04 + sy * 0.05,
        -0.3 * (phone ? 0.5 : 1) + sx * 0.12,
        0,
      );
    }
    R.render(scene, cam);
    const busy = Math.abs(story.p - sp) > 0.001 || swap < 1 || want !== shown || play;
    if (seen && !document.hidden && (!calm || busy)) wake();
  }
  function wake() {
    if (!raf) raf = requestAnimationFrame(frame);
  }

  const seenBy = new IntersectionObserver(([x]) => {
    seen = x.isIntersecting;
    if (seen) wake();
  });
  seenBy.observe(stage);
  const sizedBy = new ResizeObserver(size);
  sizedBy.observe(stage);
  on(document, "visibilitychange", wake);
  document.fonts.ready.then(measure);
  inkMat.color.set(modes[shown].ink);
  file(shown).g.visible = true;
  let gone3d = false;
  const idle = window.requestIdleCallback ?? ((run) => window.setTimeout(run, 200));
  loadMacaw()
    .catch(() => null)
    .then((macaw) => {
      if (gone3d) return;
      ctx.macaw = macaw;
      ctx.shots = makeSky(R, env, macaw);
      wake();
      // Build the other files while the visitor reads, so switching is instant
      const rest = Object.keys(modes).filter((k) => !files[k]);
      (function next() {
        const k = rest.shift();
        if (!k) return;
        idle(
          () => {
            if (gone3d) return;
            file(k);
            next();
          },
          { timeout: 900 },
        );
      })();
    });

  return {
    update(modeChanged) {
      if (modeChanged) {
        want = story.mode;
        // The new words are on the page by the next frame
        requestAnimationFrame(measure);
      }
      if (seen || modeChanged) wake();
    },
    setPaused(value) {
      paused = value;
      wake();
    },
    dispose() {
      gone3d = true;
      cancelAnimationFrame(raf);
      raf = -1;
      listeners.abort();
      seenBy.disconnect();
      sizedBy.disconnect();
      for (const { v } of Object.values(vids)) {
        v.pause();
        v.removeAttribute("src");
        v.load();
      }
      scene.traverse((o) => {
        o.geometry?.dispose();
        for (const m of [o.material].flat()) {
          if (!m) continue;
          for (const value of Object.values(m)) if (value?.isTexture) value.dispose();
          m.dispose();
        }
        o.dispose?.();
      });
      env.dispose();
      R.dispose();
      R.forceContextLoss();
      cv.remove();
    },
  };
}
