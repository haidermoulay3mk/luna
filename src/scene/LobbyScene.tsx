// Built with help from Claude (Anthropic).
// The party lobby in 3D: the crew side by side in front of the base, each with a name tag.
import { Html } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useMemo, useRef, useState } from 'react';
import { Vector3, type Group } from 'three';
import type { Parts } from '../engine/types';
import { ROLES } from '../net/crew';
import type { Member } from '../net/party';
import { SceneBoundary } from './shell';
import { SUN_DIRECTION, Sky } from './space/Sky';
import { DPR, isLowPowerDevice, watchContextLoss } from './space/webgl';
import { Astronaut, type Pose } from './walk/Astronaut';
import { BaseModel } from './walk/BaseModel';
import { Terrain } from './walk/Ground';

/** Where each crew member stands in the line-up: you in the middle, friends either side. */
const SLOTS = [0, -1.7, 1.7, -3.4];
const LINE_Z = 18;
/** The lobby base is shown healthy (a backdrop, not a game value). */
const LOBBY_PARTS: Parts = { solar: 80, battery: 80, oxygen: 80, water: 80, food: 80, health: 80, morale: 80, radiation: 10 };

export function LobbyScene({ lineup, showTags }: { lineup: Member[]; showTags: boolean }) {
  const [lowPower] = useState(isLowPowerDevice);
  const thrust = useRef(0);
  return (
    <SceneBoundary>
      <Canvas
        dpr={DPR}
        shadows={lowPower ? false : 'percentage'}
        camera={{ fov: 38, near: 0.1, far: 6000, position: [0.8, 2.2, LINE_Z + 8.5] }}
        onCreated={watchContextLoss}
        aria-hidden
      >
        <color attach="background" args={['#020308']} />
        <LobbyCamera />
        <directionalLight
          position={[SUN_DIRECTION.x * 60, SUN_DIRECTION.y * 60 + 10, LINE_Z + SUN_DIRECTION.z * 60]}
          intensity={3}
          color="#fff6ea"
          castShadow={!lowPower}
          shadow-mapSize={[1024, 1024]}
          shadow-camera-left={-14}
          shadow-camera-right={14}
          shadow-camera-top={14}
          shadow-camera-bottom={-14}
        />
        <hemisphereLight args={['#8ea4d8', '#5a5856', 0.35]} />
        <Sky stars={2400} />
        <Terrain world="moon" />
        <BaseModel world="moon" parts={LOBBY_PARTS} rocketThrust={thrust} reduced />
        {lineup.map((m, i) => (
          <LineupAstronaut key={m.id} member={m} x={SLOTS[i] ?? i * 1.7} showTag={showTags} delay={i * 0.7} />
        ))}
      </Canvas>
    </SceneBoundary>
  );
}

/** A slow drift so the line-up feels alive (still with reduced motion). */
function LobbyCamera() {
  const camera = useThree((s) => s.camera);
  const look = useMemo(() => new Vector3(-0.6, 1.2, LINE_Z), []);
  const still = useMemo(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches, []);
  useFrame(({ clock }) => {
    if (!still) camera.position.x = 0.8 + Math.sin(clock.elapsedTime * 0.12) * 0.6;
    camera.lookAt(look);
  });
  return null;
}

function LineupAstronaut({ member, x, showTag, delay }: { member: Member; x: number; showTag: boolean; delay: number }) {
  const pose = useRef<Pose>({ speed: 0, air: false });
  const group = useRef<Group>(null);
  useFrame(({ clock }) => {
    // Each one turns a little now and then, at its own time.
    if (group.current) group.current.rotation.y = Math.sin(clock.elapsedTime * 0.4 + delay) * 0.12;
  });
  const role = ROLES[member.role] ?? ROLES[0];
  return (
    <group ref={group} position={[x, 0, LINE_Z]}>
      <Astronaut pose={pose} band={role.band} />
      {showTag && (
        <Html position={[0, 2.35, 0]} center zIndexRange={[4, 0]} style={{ pointerEvents: 'none' }}>
          <div className="flex min-w-[8rem] flex-col items-center gap-0.5 text-center">
            <span className="whitespace-nowrap font-display text-base font-bold text-white">{member.name}</span>
            <span className="whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.12em]" style={{ color: role.band }}>
              {role.name}
            </span>
            <span
              className={`whitespace-nowrap border px-1.5 font-mono text-[11px] font-bold uppercase tracking-[0.14em] ${member.ready || member.host ? 'border-ok text-ok' : 'border-line-strong text-ink-soft'}`}
            >
              {member.host ? '★ Host' : member.ready ? '● Ready' : '○ Not ready'}
            </span>
          </div>
        </Html>
      )}
    </group>
  );
}
