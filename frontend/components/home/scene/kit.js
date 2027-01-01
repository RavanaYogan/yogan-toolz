// Small helpers shared by the homepage scene.
import * as T from "three";

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
/** Smooth 0 to 1 ramp while x goes from a to b. */
export const S = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Seeded, so the scene looks the same on every visit. */
export const rnd = (
  (seed) => () =>
    (seed = (seed * 16807) % 2147483647) / 2147483647
)(77);

export const dis = { uDis: { value: 0 }, uMid: { value: 0 }, uH: { value: 3.4 } };
/** Materials of the travelling file can turn to dust from the top down. */
export function dusty(m) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, dis);
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vDp;")
      .replace(
        "#include <project_vertex>",
        // After skinning, so a moving wing turns to dust where it is drawn.
        "vDp=(modelMatrix*vec4(transformed,1.)).xyz;\n#include <project_vertex>",
      );
    s.fragmentShader = s.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vDp;uniform float uDis,uMid,uH;float h3(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}",
      )
      .replace(
        "#include <clipping_planes_fragment>",
        "#include <clipping_planes_fragment>\nif(uDis>0.){float th=(vDp.y-uMid)/uH+.5;if(th+(h3(floor(vDp*15.))-.5)*.45>1.35-uDis*1.8)discard;}",
      );
  };
  return m;
}
export const mat = (color, o = {}) => dusty(new T.MeshStandardMaterial({ color, roughness: 0.55, ...o }));
export const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
export function tex(c) {
  const t = new T.CanvasTexture(c);
  t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
export const mesh = (g, m, p) => {
  const o = new T.Mesh(g, m);
  if (p) o.position.set(...p);
  return o;
};
export function rr(w, h, r) {
  const s = new T.Shape(),
    x = w / 2,
    y = h / 2;
  s.moveTo(-x + r, -y);
  s.lineTo(x - r, -y);
  s.quadraticCurveTo(x, -y, x, -y + r);
  s.lineTo(x, y - r);
  s.quadraticCurveTo(x, y, x - r, y);
  s.lineTo(-x + r, y);
  s.quadraticCurveTo(-x, y, -x, y - r);
  s.lineTo(-x, -y + r);
  s.quadraticCurveTo(-x, -y, -x + r, -y);
  return s;
}
/** A flat rounded picture with 0..1 UVs. */
export function card(w, h, r) {
  const g = new T.ShapeGeometry(rr(w, h, r), 8),
    p = g.attributes.position,
    u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5);
  return g;
}
export const poly = (pts) => {
  const s = new T.Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  return s;
};
