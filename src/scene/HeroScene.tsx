// Built with help from Claude (Anthropic).
// The title screen's hero (LUNA_BUILD A2.5): one huge real planet on the right, about 60% of the
// screen height, cropped by the screen edge and lit from the left. Lite mode: the same NASA map
// drawn as a shaded circle in CSS, over the CSS stars.
import { Canvas, useThree } from '@react-three/fiber';
import { Suspense, useState } from 'react';
import { usePrefersReducedMotion } from '../ui/hooks';
import { SceneBoundary } from './shell';
import { Planet, type Body } from './space/Planet';
import { Sky } from './space/Sky';
import { FpsWatch } from './space/tools';
import { DPR, isLowPowerDevice, watchContextLoss } from './space/webgl';

const FOV = 30;
const DISTANCE = 6.2;

export function HeroScene({ body = 'moon' }: { body?: Body }) {
  const [lowPower] = useState(isLowPowerDevice);
  return (
    <div aria-hidden className="absolute inset-0">
    <SceneBoundary>
      <Canvas dpr={DPR} camera={{ fov: FOV, position: [0, 0, DISTANCE], near: 0.1, far: 9000 }} gl={{ antialias: !lowPower }} onCreated={watchContextLoss} aria-hidden>
        <color attach="background" args={['#05070D']} />
        <Sky earth={false} sun={false} stars={lowPower ? 1500 : 2800} />
        {/* Lit from the left: a bright day side and a dark night side. */}
        <directionalLight position={[-6, 1.6, 3.2]} intensity={2.8} color="#fff6ea" />
        <ambientLight intensity={0.04} />
        <Suspense fallback={null}>
          <HeroPlanet body={body} lowPower={lowPower} />
        </Suspense>
        <FpsWatch />
      </Canvas>
    </SceneBoundary>
    </div>
  );
}

/** Places the planet so it fills about 60% of the height, cropped by the right edge (top right on phones). */
function HeroPlanet({ body, lowPower }: { body: Body; lowPower: boolean }) {
  const size = useThree((s) => s.size);
  const reduced = usePrefersReducedMotion();
  const halfH = DISTANCE * Math.tan((FOV / 2) * (Math.PI / 180));
  const aspect = size.width / Math.max(1, size.height);
  const halfW = halfH * aspect;
  const portrait = aspect < 1;
  const radius = portrait ? halfW * 0.85 : halfH * 0.6;
  const x = portrait ? halfW * 0.45 : halfW - radius * 0.55;
  const y = portrait ? halfH - radius * 0.7 : halfH * 0.08;
  return (
    <group position={[x, y, 0]}>
      <Planet body={body} radius={radius} segments={lowPower ? 48 : 64} reduced={reduced} />
    </group>
  );
}
