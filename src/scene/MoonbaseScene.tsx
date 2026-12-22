// Built with help from Claude (Anthropic).
// The 3D Moonbase diorama (SPEC Part 7), built only from simple shapes.
// Performance rules from Part 8: pixel ratio capped at 1.5, no shadows on phones and
// small screens, one directional + one ambient light, under 60 meshes.
import { Canvas } from '@react-three/fiber';
import { useState } from 'react';
import { gaugesOf } from '../engine/reducer';
import type { ModuleId, Parts } from '../engine/types';
import { usePrefersReducedMotion } from '../ui/hooks';
import { CameraRig, OVERVIEW_CAMERA } from './CameraRig';
import { Bolt } from './characters/Bolt';
import { COLORS } from './kit';
import { Lights } from './Lights';
import { Antenna } from './modules/Antenna';
import { Battery } from './modules/Battery';
import { Greenhouse } from './modules/Greenhouse';
import { Habitat } from './modules/Habitat';
import { OxygenGen } from './modules/OxygenGen';
import { Recycler } from './modules/Recycler';
import { Rover } from './modules/Rover';
import { Shelter } from './modules/Shelter';
import { SolarArray } from './modules/SolarArray';
import { Sky } from './space/Sky';
import { LiteBase, SceneBoundary } from './shell';
import { FpsWatch, MeshCounter } from './space/tools';
import { isLowPowerDevice, useCan3D, watchContextLoss } from './space/webgl';
import { FocusRing, Island } from './World';

export function MoonbaseScene({ focus, parts, overlay }: { focus: ModuleId | null; parts: Parts; overlay: boolean }) {
  const reduced = usePrefersReducedMotion();
  const [lowPower] = useState(isLowPowerDevice);
  const webgl = useCan3D();
  if (!webgl) return <LiteBase focus={focus} parts={parts} />;

  const gauges = gaugesOf(parts);
  return (
    <SceneBoundary>
      <Canvas
        dpr={[1, 1.5]}
        shadows={lowPower ? false : 'percentage'}
        camera={{ position: OVERVIEW_CAMERA, fov: 35, near: 0.5, far: 9000 }}
        gl={{ antialias: !lowPower, powerPreference: 'high-performance' }}
        onCreated={watchContextLoss}
        aria-hidden
      >
        <color attach="background" args={[COLORS.space]} />
        <Lights shadows={!lowPower} />
        <Sky stars={2400} />
        <CameraRig focus={focus} reduced={reduced} overlay={overlay}>
          <Island />
          <Habitat light={gauges.power / 100} />
          <SolarArray output={parts.solar / 100} />
          <Battery level={parts.battery / 100} />
          <Greenhouse growth={parts.food / 100} />
          <Recycler level={parts.water / 100} />
          <OxygenGen />
          <Shelter />
          <Antenna spin={!reduced} />
          <Rover />
          <Bolt />
          <FocusRing focus={focus} />
        </CameraRig>
        <FpsWatch />
        {import.meta.env.DEV && <MeshCounter />}
      </Canvas>
    </SceneBoundary>
  );
}
