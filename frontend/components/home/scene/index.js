// The homepage's 3D story. Loaded on demand from the browser only, so no other page carries three.js.
import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

import { makeImages, makePdf, makeSocial, makeVideos } from "./files";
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
  const ctx = { shots: null, macaw: null, fonts, still };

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
  const tickCurve = new T.CatmullRomCurve3(
    [
      [-0.85, 0.05],
      [-0.6, -0.18],
      [-0.28, -0.55],
      [0.1, 0.1],
      [0.55, 0.75],
      [1.05, 1.25],
    ].map(([a, b]) => new T.Vector3(a, b, 0)),
    false,
    "catmullrom",
    0.25,
  );
  // A flat brush stroke with a white edge, like a sticker: thin start, heavy corner, tapered end
  const TN = 90,
    stroke = (grow) => {
      const g = new T.PlaneGeometry(1, 1, TN, 1),
        P = g.attributes.position,
        at = new T.Vector3(),
        way = new T.Vector3();
      for (let i = 0; i <= TN; i++) {
        const u = i / TN;
        tickCurve.getPoint(u, at);
        tickCurve.getTangent(u, way);
        const round = Math.sqrt(1 - clamp(Math.max(1 - u / 0.06, (u - 0.95) / 0.05)) ** 2),
          w =
            (0.08 + 0.13 * S(0, 0.34, u) * (1 - 0.6 * S(0.45, 1, u))) * round + grow * Math.min(1, round * 2);
        P.setXYZ(i, at.x - way.y * w, at.y + way.x * w, 0);
        P.setXYZ(i + TN + 1, at.x + way.y * w, at.y - way.x * w, 0);
      }
      return g;
    },
    flatInk = (color) => new T.MeshBasicMaterial({ color, side: T.DoubleSide, toneMapped: false }),
    tickMat = flatInk("#c62828"),
    tick = new T.Group(),
    tickParts = [mesh(stroke(0.065), flatInk("#ffffff")), mesh(stroke(0), tickMat, [0, 0, 0.02])];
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
  // Small things in the air, different per mode
  const bits = {};
  {
    const tri = new T.ExtrudeGeometry(
        poly([
          [-0.11, -0.13],
          [0.14, 0],
          [-0.11, 0.13],
        ]),
        { depth: 0.05, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 3 },
      ),
      defs = {
        pdf: [new T.PlaneGeometry(0.26, 0.36), ["#ffffff", "#ffd9d6", "#ffffff"]],
        images: [
          new RoundedBoxGeometry(0.19, 0.19, 0.19, 2, 0.03),
          ["#ffb703", "#f39a77", "#1f8a8a", "#ffffff", "#c62828"],
        ],
        videos: [tri, ["#ffffff", "#ffb703", "#9db2ff"]],
        social: [new T.TorusGeometry(0.13, 0.045, 12, 26), ["#ffffff", "#c62828", "#1c1c1f"]],
      };
    for (const [k, [geo, cols]] of Object.entries(defs)) {
      const m = new T.InstancedMesh(
        geo,
        new T.MeshStandardMaterial({
          roughness: 0.35,
          side: T.DoubleSide,
          emissive: k === "pdf" ? "#777" : "#000",
        }),
        30,
      );
      m.frustumCulled = false;
      m.d = Array.from({ length: 30 }, (_, i) => {
        const a = rnd() * 6.28,
          r = 2 + rnd() * 2.4;
        m.setColorAt(i, new T.Color(cols[i % cols.length]));
        return [Math.cos(a) * r, Math.sin(a) * r * 0.8, rnd() * 5 - 2.6, rnd() * 6, 0.6 + rnd() * 1.1];
      });
      scene.add(m);
      bits[k] = m;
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
    phone = W <= 820;
    wake();
  }
  // x as a share of half the width, y, scale, turn, tilt
  const POSE = [
    [0.47, 0.02, 1, -0.5, 0.08],
    [0.46, 0, 1, -0.28, 0.05],
    [0.45, 0, 1.03, 0.22, 0.02],
    [0.46, -0.05, 1, -0.3, 0.05],
    [0.46, 0, 0.9, 0.35, 0],
    [-0.44, 0, 0.95, 0.3, 0.03],
    [0.46, 0.5, 0.74, -0.3, 0.04],
  ];
  const pose = (p) => {
    const i = Math.min(5, Math.floor(p)),
      t = p >= 6 ? 1 : S(0.25, 0.75, p - i);
    return POSE[i].map((a, k) => lerp(a, POSE[i + 1][k], t));
  };

  // ---------- input ----------
  let mx = 0,
    my = 0,
    turn = 0,
    vel = 0,
    drag = null,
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
    if (!signing) drag = e.clientX;
  });
  on(
    window,
    "pointermove",
    (e) => {
      mx = (e.clientX / innerWidth) * 2 - 1;
      my = (e.clientY / innerHeight) * 2 - 1;
      if (signing) signAt(e, false);
      else if (drag !== null) {
        vel = (e.clientX - drag) * 0.009;
        turn += vel;
        drag = e.clientX;
      }
      wake();
    },
    { passive: true },
  );
  for (const n of ["pointerup", "pointercancel"])
    on(window, n, () => {
      drag = null;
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
    px = null,
    lastP = story.p;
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
    if (drag === null) {
      turn += vel;
      vel *= Math.exp(-4 * dt);
      if (Math.abs(story.p - lastP) > 0.0005) turn *= Math.exp(-3 * dt);
    }
    lastP = story.p;
    // Switching: the old file spins away, the new one spins in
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
    const [fx, fy, fs, ry, rx] = pose(p),
      soc = shown === "social";
    // File
    const away = soc ? 0 : S(3.5, 3.78, p) * (1 - S(4.25, 4.55, p)),
      cx = phone ? (shown === "images" ? -0.1 * S(2.4, 2.8, p) : 0) : fx * half,
      base = phone ? Math.min(0.66, half / 2.7) : Math.min(1, half / 4.6);
    const cy = phone ? lerp(shown === "pdf" ? -1.55 : -1.35, -1.05, S(0.3, 0.7, p)) : fy;
    f.g.visible = swap > 0.01 && away < 0.98;
    holder.position.set(cx, cy + (calm ? 0 : Math.sin(t * 0.9) * 0.05) - away * 1.2, -away * 5);
    holder.scale.setScalar(
      Math.max(0.001, fs * base * (shown === "images" ? 1.06 : 1) * clamp(e, 0, 1.15) * (1 - away * 0.7)),
    );
    const spin = (want === shown ? 1 : -1) * burst * Math.PI * 1.3;
    holder.rotation.set(
      rx + sy * 0.07,
      ry + sx * 0.13 + turn + spin + (calm ? 0 : Math.sin(t * 0.6) * 0.05) + away * 1.5,
      (p < 0.5 ? 0.07 * (1 - S(0.2, 0.5, p)) : 0) + burst * 0.4,
    );
    f.update(p, t, calm ? 0 : dt);
    const floor = cy - (f.h / 2) * base * fs - (phone ? 0.12 : 0.2);
    const gone = clamp((p - 5.75) / 0.85);
    dis.uDis.value = S(0.05, 1, gone);
    dis.uMid.value = holder.position.y;
    dis.uH.value = f.h * holder.scale.y * 1.15;
    shade.position.set(cx, floor + 0.02, -0.6);
    shade.scale.setScalar(base * (1 - away) * swap + 0.001);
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
    const wantInk = p > 4.55 && p < 5.6 ? md.tick : md.ink;
    inkMat.color.lerp(colB.set(wantInk), k(8));
    tickMat.color.set(md.tick);
    // Pen
    const tickT = S(5.02, 5.3, p),
      vis = p < 0.75 || f.tip || (p > 4.85 && p < 5.55);
    let tx = cx + (phone ? 0.35 : 0.55),
      ty = cy - (phone ? 1.05 : 1.75),
      tz = 1.9,
      ps = phone ? 0.55 : 0.95;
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
      tickCurve.getPoint(Math.max(0.001, tickT), V);
      const q = phone ? 0.62 : 1;
      tx = tick.position.x + V.x * q;
      ty = tick.position.y + V.y * q - (1 - S(4.9, 5.05, p)) * 4 + S(5.32, 5.5, p) * 5;
      tz = 2.25;
    } else ty -= 6;
    px ||= { x: tx, y: ty - 5, z: tz };
    const pk = k(f.tip ? 22 : 11);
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
    }
    pen.rotation.y = (calm ? 0 : Math.sin(t) * 0.1) + burst * 5;
    // Check
    tick.position.set(cx + (phone ? 0.5 : 0.95), cy + (phone ? -0.55 : -0.85), 2.2);
    tick.scale.setScalar(phone ? 0.62 : 1);
    tick.visible = tickT > 0.005 && p < 5.56;
    for (const part of tickParts) part.geometry.setDrawRange(0, Math.floor(tickT * TN) * 6);
    const lt = S(4.62, 5.02, p),
      lv = S(4.52, 4.64, p) * (1 - S(5.02, 5.14, p));
    loupe.visible = lv > 0.01;
    loupe.scale.setScalar(Math.max(0.001, lv * (phone ? 0.62 : 1)));
    loupe.position.set(cx + Math.sin(lt * 9) * 0.75 * base, cy + lerp(1.15, -1.1, lt) * base, 1.9);
    loupe.rotation.set(-0.15, 0.25, 0);
    // The plate rises under the file, then loses a mark every minute
    const pv = S(5.5, 5.74, p),
      left = 1 - gone;
    plate.visible = pv > 0.01;
    if (plate.visible) {
      plate.position.set(cx, floor - (1 - pv) * 3, 0);
      plate.rotation.set(0.3 + sy * 0.03, (1 - pv) * 1.4 + turn * 0.5, 0);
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
    for (const [n, m] of Object.entries(bits)) {
      const v = (1 - S(0.25, 0.6, p)) * (n === shown ? swap : 0);
      m.visible = v > 0.01;
      if (!m.visible) continue;
      m.d.forEach((d, i) => {
        const out = 1 + burst * 1.6 + S(0.1, 0.6, p) * 0.8,
          q = phone ? 0.62 : 1;
        Q.position.set(
          cx + d[0] * out * q + sx * d[2] * 0.12,
          cy + d[1] * out * q + Math.sin(t * 0.8 + d[3]) * 0.12 - sy * d[2] * 0.1,
          d[2],
        );
        Q.rotation.set(d[3] + t * 0.35, d[3] * 2 + t * 0.28 + burst * 4, d[3]);
        Q.scale.setScalar(
          d[4] *
            v *
            q *
            (phone
              ? 1 - S(cy + 0.9, cy + 1.3, Q.position.y)
              : S(cx - 2.9, cx - 2.3, Q.position.x) * (1 - S(1.7, 2.1, Q.position.y))),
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
      const q = phone ? Math.min(0.72, (half * 1.86) / 4.8) : Math.min(1.2, half / 4.5);
      screenG.scale.setScalar(Math.max(0.001, sv * q));
      screenG.position.set(phone ? 0 : half * 0.42, (phone ? -0.75 : 0) - (1 - sv) * 2, 0);
      screenG.rotation.set(
        0.04 + sy * 0.05,
        -0.3 * (phone ? 0.5 : 1) + sx * 0.12 + turn * 0.4 + (1 - sv) * 1.8,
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
        vel = 0;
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
