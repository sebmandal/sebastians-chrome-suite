"use client";

import { Canvas, useFrame, useLoader } from "@react-three/fiber";
import {
  MathUtils,
  TextureLoader,
  SRGBColorSpace,
  type Mesh,
  type MeshBasicMaterial,
  type PlaneGeometry,
} from "three";
import { Suspense, useMemo, useRef, useEffect } from "react";
import { asset } from "../app/content";
import { meadow } from "./meadow";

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

function Hills({ paused }: { paused: boolean }) {
  const wind = useRef({ value: 0 });
  const { hill, distant, grass, material } = useMemo(
    () => meadow(wind.current),
    [],
  );
  useFrame((_, delta) => {
    if (!paused) wind.current.value += Math.min(delta, 0.08) * 1.5;
  });
  return (
    <>
      <mesh geometry={hill}>
        <shaderMaterial {...material} />
      </mesh>
      <mesh geometry={distant}>
        <shaderMaterial {...material} defines={{ FAR: 1 }} />
      </mesh>
      <mesh geometry={grass}>
        <shaderMaterial {...material} defines={{ GRASS: 1 }} />
      </mesh>
    </>
  );
}

type CloudMesh = Mesh<PlaneGeometry, MeshBasicMaterial>;
const shapes = [0, 1, 2, 3].map((index) =>
  asset("bliss/cloud-" + index + ".webp"),
);

type WorldProps = { paused: boolean; onReady: (ready: boolean) => void };
function Sky({ paused, onReady }: WorldProps) {
  const clouds = useRef<Array<CloudMesh | null>>([]);
  const maps = useLoader(TextureLoader, shapes);
  useEffect(() => {
    onReady(true);
    return () => onReady(false);
  }, [onReady]);
  const elapsed = useRef(0);
  const position = useRef(0);
  useFrame(({ camera, size }, delta) => {
    if (!paused) {
      elapsed.current += Math.min(delta, 0.08);
      position.current = MathUtils.clamp(window.scrollY / size.height, 0, 2);
    }
    const time = elapsed.current,
      scroll = position.current,
      aspect = size.width / size.height;
    camera.position.set(6 * scroll, 5.9 + 0.8 * scroll, 2 * scroll);
    camera.rotation.x =
      0.158 + 0.11 * Math.sin(Math.min(scroll, 1.65) * 1.9) + 0.054 * scroll;
    banks.forEach(([u, v, size, distance], index) => {
      const mesh = clouds.current[index];
      if (!mesh) return;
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
    });
  });
  return banks.map(([, , , , shape], index) => (
    <mesh
      key={index}
      ref={(node: CloudMesh | null) => {
        clouds.current[index] = node;
      }}
    >
      <planeGeometry />
      <meshBasicMaterial
        map={maps[shape]}
        map-colorSpace={SRGBColorSpace}
        transparent
        depthWrite={false}
      />
    </mesh>
  ));
}

export default function World({ paused, onReady }: WorldProps) {
  return (
    <Canvas
      camera={{ fov: 50, near: 0.1, far: 320 }}
      dpr={[0.6, 1.5]}
      frameloop={paused ? "demand" : "always"}
      fallback={null}
    >
      <Suspense fallback={null}>
        <Hills paused={paused} />
        <Sky paused={paused} onReady={onReady} />
      </Suspense>
    </Canvas>
  );
}
