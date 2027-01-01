// The place the macaw is photographed and filmed in. It is drawn once per picture, then only the pictures are kept.
import * as T from "three";

import { canvas, lerp, mesh, rnd, tex } from "./kit";

const plain = (color, o = {}) =>
  new T.MeshStandardMaterial({ color, roughness: 0.9, side: T.DoubleSide, ...o });

/** One long tropical leaf, folded along its rib and drooping at the end. */
function leaf(length, width) {
  const g = new T.PlaneGeometry(width, length, 6, 18);
  g.translate(0, length / 2, 0);
  const P = g.attributes.position;
  for (let i = 0; i < P.count; i++) {
    const f = P.getY(i) / length,
      side = P.getX(i) / (width / 2),
      half = Math.sin(Math.PI * Math.min(1, f * 0.94 + 0.06) ** 0.72) * (width / 2);
    P.setXYZ(
      i,
      side * half,
      P.getY(i) - f * f * length * 0.18,
      Math.abs(side) * half * 0.35 + f * f * length * 0.3,
    );
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Returns `shot(width, height, options)`, a picture of the macaw as a canvas.
 * x and y move the bird, `beat` sets its wings, `turn` its heading, and `z` is the camera's distance.
 */
export function makeSky(R, env, macaw) {
  const cv = R.domElement,
    s = new T.Scene();
  s.environment = env;
  s.environmentIntensity = 0.75;

  const c = canvas(16, 256),
    x = c.getContext("2d"),
    air = x.createLinearGradient(0, 0, 0, 256);
  air.addColorStop(0, "#1f9fc4");
  air.addColorStop(0.5, "#86d6df");
  air.addColorStop(0.78, "#ffe9b0");
  air.addColorStop(1, "#ffc77d");
  x.fillStyle = air;
  x.fillRect(0, 0, 16, 256);
  s.add(
    mesh(
      new T.PlaneGeometry(40, 9),
      new T.MeshBasicMaterial({ map: tex(c), toneMapped: false }),
      [0, 0.3, -6],
    ),
  );
  s.add(
    mesh(
      new T.CircleGeometry(0.75, 48),
      new T.MeshBasicMaterial({ color: "#fff6d8", toneMapped: false }),
      [1.9, 0.25, -5.9],
    ),
  );

  const cloud = new T.MeshStandardMaterial({
    color: "#ffffff",
    roughness: 1,
    emissive: "#bfe4ea",
    emissiveIntensity: 0.35,
  });
  for (const [cx, cy, size] of [
    [-3.1, 1.75, 1],
    [2.6, 2.1, 0.8],
    [-0.4, 2.5, 0.6],
    [6, 1.2, 1],
    [-6.4, 1, 0.9],
  ])
    for (let i = 0; i < 5; i++) {
      const puff = mesh(new T.SphereGeometry(0.42 * size * (1 - Math.abs(i - 2) * 0.2), 20, 14), cloud, [
        cx + (i - 2) * 0.42 * size,
        cy + (i % 2) * 0.1 * size,
        -5 + (i % 3) * 0.1,
      ]);
      puff.scale.y = 0.72;
      s.add(puff);
    }

  for (const [hx, hy, w, h, z, color] of [
    [-3.6, -2.6, 4.2, 1.7, -4.9, "#5fb0a0"],
    [3.4, -2.7, 4.6, 1.9, -4.6, "#3f9a86"],
    [-0.6, -3, 5, 1.6, -4.2, "#237a62"],
  ]) {
    const hill = mesh(new T.SphereGeometry(1, 40, 24), plain(color), [hx, hy, z]);
    hill.scale.set(w, h, 0.5);
    s.add(hill);
  }

  const greens = ["#0f7a4d", "#1a9a5c", "#0a5c3d", "#35b06a"].map((color) =>
    plain(color, { roughness: 0.5 }),
  );
  for (const [lx, ly, from, to, n, size] of [
    [-2.35, -1.75, -1.2, 0.9, 9, 1.05],
    [2.45, -1.8, -0.9, 1.2, 9, 1.1],
    [2.5, 1.85, 1.75, 3.1, 6, 0.95],
    [-2.6, 1.95, -3, -2.1, 4, 0.8],
  ])
    for (let i = 0; i < n; i++) {
      const l = mesh(leaf((1.15 + rnd() * 0.65) * size, (0.38 + rnd() * 0.16) * size), greens[i % 4], [
        lx,
        ly,
        -1.1 + rnd() * 0.8,
      ]);
      l.rotation.set(rnd() * 0.3 - 0.1, rnd() * 0.5 - 0.25, -lerp(from, to, i / (n - 1)));
      s.add(l);
    }

  const light = new T.DirectionalLight("#fff0cf", 2.6);
  light.position.set(-3, 4, 6);
  s.add(light);

  const bird = macaw?.make();
  if (bird) {
    bird.object.scale.setScalar(2.7);
    s.add(bird.object);
  }
  const lens = new T.PerspectiveCamera(26, 1, 0.1, 50);

  return (w, h, { x: bx = 0, y: by = 0, beat = 0.04, turn = 0.5, show = true, z = 7.2, drift = 0 } = {}) => {
    R.setPixelRatio(1);
    R.setSize(w, h, false);
    lens.aspect = w / h;
    lens.position.set(drift, 0, z);
    lens.updateProjectionMatrix();
    if (bird) {
      bird.object.visible = show;
      bird.object.position.set(bx, by, 0);
      bird.object.rotation.set(0, turn, -bx * 0.05);
      bird.pose(beat);
    }
    R.render(s, lens);
    const out = canvas(w, h);
    out.getContext("2d").drawImage(cv, 0, 0);
    return out;
  };
}

/** A copy of a picture with a canvas filter on it. */
export function filtered(source, filter) {
  const o = canvas(source.width, source.height),
    x = o.getContext("2d");
  x.filter = filter;
  x.drawImage(source, 0, 0);
  return o;
}
