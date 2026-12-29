import {
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  WebGLRenderer,
} from "three";
import { addMeadow } from "./meadow.js";

const canvas = document.querySelector("#world");
const motion = document.querySelector("#motion");
const preference = matchMedia("(prefers-reduced-motion: reduce)");
const features = [...document.querySelectorAll("main section")];
let paused = preference.matches;

async function movingSky(scene) {
  const plane = new PlaneGeometry(1, 1);
  const loader = new TextureLoader();
  const shapes = await Promise.all(
    Array.from({ length: 4 }, async (_, index) => {
      const map = await loader.loadAsync(
        new URL(`cloud-${index}.webp`, import.meta.url).href,
      );
      map.colorSpace = SRGBColorSpace;
      return map;
    }),
  );
  // Horizontal and vertical positions are fractions of the initial view.
  const banks = [
    [-0.015, 0.17, 0.49, 55, 1],
    [0.99, 0.22, 0.49, 62, 0],
    [0.13, 0.49, 0.33, 73, 2],
    [0.86, 0.54, 0.26, 69, 3],
    [0.24, 0.57, 0.22, 100, 0],
    [0.65, 0.59, 0.16, 95, 2],
    [0.09, 0.6, 0.2, 90, 3],
    [0.94, 0.62, 0.34, 87, 1],
    [0.38, 0.625, 0.17, 124, 3],
    [0.56, 0.63, 0.14, 135, 0],
    [0.78, 0.085, 0.15, 96, 3],
    [0.16, 0.3, 0.13, 130, 2],
    [1.22, 0.44, 0.6, 74, 1],
    [-0.27, 0.46, 0.52, 64, 0],
  ];
  const clouds = banks.map(([u, v, size, distance, shape]) => {
    const material = new MeshBasicMaterial({
      map: shapes[shape],
      transparent: true,
      depthWrite: false,
    });
    const mesh = new Mesh(plane, material);
    scene.add(mesh);
    return { mesh, u, v, size, distance };
  });

  return (aspect, time, scroll) => {
    for (const { mesh, u, v, size, distance } of clouds) {
      const view = 2 * distance * Math.tan(MathUtils.degToRad(25));
      const width = view * size * MathUtils.clamp(aspect, 0.82, 2.4);
      const drift = ((time * 0.003 + scroll * 0.115) * 60) / distance;
      const x = MathUtils.euclideanModulo(u + 0.45 + drift, 1.9) - 0.95;
      // Keep the moving clouds off the type, especially on portrait screens.
      const narrow = 1 - MathUtils.smoothstep(aspect, 0.6, 1.35);
      const center = 1 - MathUtils.smoothstep(Math.abs(x), 0.25, 0.49);
      const high = 1 - MathUtils.smoothstep(v, 0.33, 0.54);
      const lift = high * (0.14 * narrow + 0.1 * center);
      const fade = 1 - high * Math.max(center * 0.95, narrow * 0.58);
      mesh.material.opacity = Math.min(0.98, 1.42 - distance * 0.0068) * fade;
      mesh.scale.set(width, width * 0.4375, 1);
      mesh.position.set(
        x * view * aspect + scroll * 6,
        (0.5 - v + lift) * view + 0.158 * distance,
        -distance,
      );
    }
  };
}

async function start() {
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context) return;
  const renderer = new WebGLRenderer({ canvas, context, alpha: true });
  const camera = new PerspectiveCamera(50, 1, 0.1, 320);
  const scene = new Scene();
  const wind = { value: 0 };
  const clouds = await movingSky(scene);
  addMeadow(scene, wind);

  let frame,
    previous = 0,
    time = 0,
    travel = 0,
    lastScroll = 0;
  function updateScroll() {
    lastScroll = performance.now();
    const height = innerHeight;
    if (!paused) travel = MathUtils.clamp(scrollY / height, 0, 2);
    for (const section of features) {
      const top = section.getBoundingClientRect().top / height;
      section.style.setProperty(
        "--approach",
        paused ? 0 : MathUtils.clamp(top, -1, 1),
      );
    }
  }
  function render(now) {
    frame = 0;
    if (!paused && !document.hidden) {
      frame = requestAnimationFrame(render);
      // Match the display while scrolling. Wind needs fewer frames at rest.
      if (now - lastScroll > 180 && now - previous < 32) return;
      time += Math.min(0.08, (now - previous) / 1000);
    }
    previous = now;
    wind.value = time * 1.5;
    camera.position.set(6 * travel, 5.9 + 0.8 * travel, 2 * travel);
    camera.rotation.x =
      0.158 + 0.11 * Math.sin(Math.min(travel, 1.65) * 1.9) + 0.054 * travel;
    clouds(camera.aspect, time, travel);
    renderer.render(scene, camera);
  }

  function resize() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, 1.6, Math.sqrt(3200000 / (w * h))),
    );
    renderer.setSize(w, h, false);
    updateScroll();
    if (!frame) frame = requestAnimationFrame(render);
  }
  function setPaused(value) {
    paused = value;
    updateScroll();
    motion.setAttribute(
      "aria-label",
      paused ? "Play animation" : "Pause animation",
    );
    motion
      .querySelector("path")
      .setAttribute("d", paused ? "M7 4v16l12-8Z" : "M8 5v14M16 5v14");
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(render);
  }
  resize();
  setPaused(paused);
  canvas.classList.add("ready");
  motion.hidden = false;
  motion.addEventListener("click", () => setPaused(!paused));
  preference.addEventListener("change", () => setPaused(preference.matches));
  addEventListener("resize", resize);
  addEventListener("scroll", updateScroll, { passive: true });
  canvas.addEventListener("webglcontextlost", () => {
    canvas.classList.remove("ready");
    cancelAnimationFrame(frame);
    frame = 0;
    motion.hidden = true;
  });
  canvas.addEventListener("webglcontextrestored", () => {
    resize();
    canvas.classList.add("ready");
    motion.hidden = false;
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
    } else resize();
  });
}
start().catch((error) => console.warn("Using the still landscape.", error));
