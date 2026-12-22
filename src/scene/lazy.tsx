// Built with help from Claude (Anthropic).
// The 3D views, downloaded only when they are needed. three.js is most of the game's size, so the
// first screen appears sooner, and a device with no WebGL never downloads it at all.
// The USB build puts everything in one file; there the "download" is instant.
import { useEffect, useState, type ComponentType } from 'react';
import type { HeroScene as Hero } from './HeroScene';
import { LiteHero, SceneFallback } from './shell';
import { hasWebGL, useCan3D } from './space/webgl';

type Loader<P> = () => Promise<ComponentType<P>>;
const loaders: Loader<never>[] = [];
/** After this many failed tries the player is told; it keeps trying after that. */
const TRIES_BEFORE_TELLING = 2;

/**
 * A 3D view that loads its own code. If the download fails (the internet dropped), it tries again
 * by itself. (React.lazy remembers a failed download for ever, so it is not used here.)
 */
export function lazyScene<P extends object>(load: Loader<P>, { quiet = false } = {}): ComponentType<P> {
  let ready: ComponentType<P> | null = null;
  const loadOnce: Loader<P> = async () => (ready ??= await load());
  loaders.push(loadOnce as Loader<never>);
  return function LazyScene(props: P) {
    const [Scene, setScene] = useState<ComponentType<P> | null>(() => ready);
    const [tries, setTries] = useState(0);
    useEffect(() => {
      if (Scene) return;
      let live = true;
      let timer: number | undefined;
      loadOnce().then(
        (loaded) => live && setScene(() => loaded),
        (error: unknown) => {
          console.warn('Luna: a 3D view did not download, trying again', error);
          if (live) timer = window.setTimeout(() => setTries((n) => n + 1), Math.min(8000, 1000 * 2 ** tries));
        },
      );
      return () => {
        live = false;
        window.clearTimeout(timer);
      };
    }, [Scene, tries]);
    if (Scene) return <Scene {...props} />;
    if (quiet) return null;
    return <SceneFallback text={tries < TRIES_BEFORE_TELLING ? 'Loading the 3D view…' : "The 3D view can't download. Check your internet. Trying again…"} />;
  };
}

/** Downloads the other 3D views in the background, so later screens open at once (and survive bad Wi-Fi). */
export async function preloadScenes(): Promise<void> {
  if (!hasWebGL()) return;
  for (const load of loaders) await load().catch(() => undefined);
}

export const TrailerScene = lazyScene(() => import('./Trailer').then((m) => m.TrailerScene), { quiet: true });
const HeroScene3D = lazyScene(() => import('./HeroScene').then((m) => m.HeroScene), { quiet: true });
const MoonMap3D = lazyScene(() => import('./MoonMap').then((m) => m.MoonMap));
const SolarSystem3D = lazyScene(() => import('./SolarSystem').then((m) => m.SolarSystem));
export const FlightScene = lazyScene(() => import('./flight/FlightScene').then((m) => m.FlightScene));
export const WalkScene = lazyScene(() => import('./walk/WalkScene').then((m) => m.WalkScene));
export const HopScene = lazyScene(() => import('./hop/HopScene').then((m) => m.HopScene));
export const LobbyScene = lazyScene(() => import('./LobbyScene').then((m) => m.LobbyScene));
/** Goes inside a <Canvas>, where only 3D things may be drawn, so it shows nothing while it loads. */
export const CrewInScene = lazyScene(() => import('../net/CrewInScene').then((m) => m.CrewInScene), { quiet: true });

type PropsOf<T> = T extends (props: infer P) => unknown ? P : never;

export function HeroScene({ body = 'moon' }: PropsOf<typeof Hero>) {
  return useCan3D() ? <HeroScene3D body={body} /> : <LiteHero body={body} />;
}

export function MoonMap(props: PropsOf<typeof import('./MoonMap').MoonMap>) {
  if (!useCan3D()) return <SceneFallback behindPanels text="This device can't show the 3D map. Use the mission list instead." />;
  return <MoonMap3D {...props} />;
}

export function SolarSystem(props: PropsOf<typeof import('./SolarSystem').SolarSystem>) {
  if (!useCan3D()) return <SceneFallback behindPanels text="This device can't show the 3D Solar System. Use the list instead." />;
  return <SolarSystem3D {...props} />;
}
