// Built with help from Claude (Anthropic).
// Small helpers that go inside a <Canvas>: the slow-computer watch and the dev mesh counter.
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';
import type { Mesh } from 'three';
import { MESH_BUDGET } from '../kit';

declare global {
  interface Window {
    /** Dev builds only: how many meshes the scene has (checked against MESH_BUDGET). */
    __lunaMeshes?: number;
  }
}

/**
 * If the 3D runs under 30 frames per second for 3 seconds, draw fewer pixels (pixel ratio 1, then
 * 0.75) instead of leaving 3D: Luna is a 3D game (Boss, 15 Nov). The first 4 seconds are ignored
 * (shaders and textures load then). Goes inside a <Canvas>.
 */
export function FpsWatch() {
  const setDpr = useThree((s) => s.setDpr);
  const state = useRef({ t: 0, slow: 0, step: 0 });
  useFrame((_, dt) => {
    const s = state.current;
    s.t += dt;
    if (s.t < 4 || s.step >= 2) return;
    s.slow = dt > 1 / 30 ? s.slow + dt : 0;
    if (s.slow >= 3) {
      s.step += 1;
      s.slow = 0;
      setDpr(s.step === 1 ? 1 : 0.75);
    }
  });
  return null;
}

/** Dev only: counts meshes once the scene is built and warns if we pass the budget. */
export function MeshCounter() {
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const id = window.setTimeout(() => {
      let count = 0;
      scene.traverse((object) => {
        if ((object as Mesh).isMesh) count++;
      });
      window.__lunaMeshes = count;
      if (count >= MESH_BUDGET) console.warn(`Luna scene has ${count} meshes; the budget is under ${MESH_BUDGET}.`);
    }, 500);
    return () => window.clearTimeout(id);
  });
  return null;
}
