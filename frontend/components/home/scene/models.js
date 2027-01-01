// The downloaded 3D models: a rigged macaw, a pen and a magnifying glass.
// They were cleaned up and shrunk first; their makers are credited on the Terms page.
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone } from "three/addons/utils/SkeletonUtils.js";

import { dusty } from "./kit";

const loader = new GLTFLoader();
const load = (name) => loader.loadAsync(`/home/models/${name}.glb`);

/** The materials of a model by name, so each part can be recoloured. */
function parts(root) {
  const found = {};
  root.traverse((o) => {
    if (o.isMesh) found[o.material.name] = o.material;
  });
  return found;
}

/** How far the writing point sticks out of the nose of the pen. */
const NIB = 0.15;

/** The model is a pen with its points in. This is the one that is out: a steel cone with an ink ball, tip at the origin. */
function makeNib() {
  const nib = new T.Group(),
    steel = new T.MeshStandardMaterial({ color: "#c4c8d0", metalness: 0.9, roughness: 0.25 }),
    ink = new T.MeshStandardMaterial({ roughness: 0.3 });
  const part = (geometry, material, y) => {
    const o = new T.Mesh(geometry, material);
    o.position.y = y;
    nib.add(o);
  };
  part(new T.CylinderGeometry(0.03, 0.03, 0.09, 24), steel, NIB - 0.02);
  part(new T.CylinderGeometry(0.03, 0.013, 0.067, 24), steel, 0.0515);
  part(new T.SphereGeometry(0.016, 20, 14), ink, 0.016);
  return { nib, ink };
}

/** Tip at the origin, standing up along y, clip in front. The three buttons show the modes the grip does not. */
export async function loadPen(ink) {
  const { scene } = await load("pen");
  const { body, key1, key2, key3 } = parts(scene);
  body.color.set("#fafafa");
  body.roughness = 0.22;
  scene.traverse((o) => {
    if (o.material?.name === "grip") {
      o.material.dispose();
      o.material = ink;
    }
  });
  // The middle of the nose is a little off the model's own axis.
  scene.position.set(-0.009, NIB, -0.0035);
  const { nib, ink: nibInk } = makeNib();
  const object = new T.Group();
  object.add(scene, nib);
  return { object, keys: [key2, key3, key1], nibInk };
}

/** Lens in the middle facing the viewer, handle straight down. */
export async function loadMagnifier(ink) {
  const { scene } = await load("magnifier");
  const { glass, silver, rubber } = parts(scene);
  glass.opacity = 0.2;
  glass.roughness = 0.02;
  glass.depthWrite = false;
  silver.color.set("#d4d7de");
  silver.roughness = 0.24;
  scene.traverse((o) => {
    if (o.material === rubber) o.material = ink;
  });
  return scene;
}

/**
 * The macaw. `make()` gives a separate bird: an object with its body at the origin, facing
 * the viewer, and `pose(beat)`, which sets the wings. One whole beat is 1, wings up at 0.
 */
export async function loadMacaw() {
  const { scene, animations } = await load("macaw");
  const source = scene.getObjectByProperty("isSkinnedMesh", true).material;
  const feathers = dusty(
    new T.MeshStandardMaterial({
      map: source.map,
      roughness: 0.58,
      side: T.DoubleSide,
      envMapIntensity: 1.25,
    }),
  );
  source.dispose();

  return {
    make() {
      const bird = clone(scene);
      bird.traverse((o) => {
        if (!o.isMesh) return;
        o.material = feathers;
        // The box three.js would test is the one from before the wings move.
        o.frustumCulled = false;
      });
      bird.position.y = -0.46;
      const object = new T.Group();
      object.add(bird);
      const mixer = new T.AnimationMixer(bird);
      mixer.clipAction(animations[0]).play();
      return { object, pose: (beat) => mixer.setTime(((beat % 1) + 1) % 1) };
    },
  };
}
