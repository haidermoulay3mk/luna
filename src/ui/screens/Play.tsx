// Built with help from Claude (Anthropic).
// The mission screen (LUNA_BUILD A2.5). The 3D base fills the window. From 1024 px a mission-
// control grid sits over it: left rail (the three gauges, and a folded "Details" frame with the nine
// parts behind them, BOLT and space weather), the event card docked bottom centre, and a right rail
// (objective and timer ring). The goal track with the Mars Cargo runs along the top and the
// chapter's mission track sits bottom left. Under 1024 px: the compact mobile layout.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ORDERS, chapterForMission, missionNumber } from '../../data/content';
import { trackView } from '../../engine/campaign';
import { useCan3D } from '../../scene/space/webgl';
import { CrewInScene, WalkScene } from '../../scene/lazy';
import { missionSite, outpostOfMission } from '../../scene/walk/objective';
import { useWalk } from '../../store/walk';
import { ControlsHint, InteractPrompt, ObjectivePanel, TouchPad } from '../components/WalkHud';
import { useMyBand } from '../../net/myBand';
import { usePrefersReducedMotion } from '../hooks';
import { GAUGE_IDS, SPARE_PARTS } from '../../engine/balance';
import { gaugesOf } from '../../engine/reducer';
import { FACTOR_LABEL, type Factor } from '../../engine/ripple';
import type { GaugeId } from '../../engine/types';
import { LiteBase } from '../../scene/shell';
import { useCardTimer } from '../../store/cardTimer';
import { sceneFocus, useGameStore } from '../../store/gameStore';
import { HelpDialog, SettingsDialog } from '../components/Dialog';
import { EventCard } from '../components/EventCard';
import { GoalStrip } from '../components/GoalStrip';
import { Frame, GaugeTile, Timeline } from '../components/deck';
import { RippleView } from '../components/RippleView';
import { SpaceWeatherChip } from '../components/SpaceWeatherChip';
import { Objectives, PartsList, StatusPanel } from '../components/StatusPanel';
import { TimerRing } from '../components/TimerRing';
import { WhyPopup } from '../components/WhyPanel';
import { dayWord } from '../format';
import { useIsDesktop, useKeyboardControls } from '../hooks';
import { HelpIcon, LunaMark, MapIcon, SettingsIcon } from '../icons/Icons';

export function Play() {
  useKeyboardControls();
  const desktop = useIsDesktop();

  return (
    <div className="relative h-dvh overflow-hidden bg-space-950">
      <div className="absolute inset-0">
        <PlayScene />
        <p className="sr-only">
          3D view of the base on the surface: a hub with a dome, tunnels to the greenhouse, oxygen plant, water recycler, battery
          bank, radiation shelter and rover garage, a solar field, an antenna, landing pads, the rocket, BOLT the robot and your astronaut.
        </p>
      </div>
      {desktop ? <DeckLayout /> : <CompactLayout />}
      <WhyPopup />
    </div>
  );
}

/**
 * The 3D world: walk the astronaut to the mission site (WASD), then the card opens there. If 3D cannot
 * run at all, the 2D drawing of the base is shown and the walk is skipped.
 */
function PlayScene() {
  const can3D = useCan3D();
  const reduced = usePrefersReducedMotion();
  const world = useGameStore((s) => s.world);
  const mission = useGameStore((s) => s.mission);
  const step = useGameStore((s) => s.step);
  const parts = useGameStore((s) => s.state.parts);
  const progress = useGameStore((s) => s.progress);
  const reachObjective = useGameStore((s) => s.reachObjective);
  const focus = useGameStore(sceneFocus);
  const band = useMyBand();
  const site = useMemo(() => missionSite(mission), [mission]);
  const walking = step === 'walk';
  useEffect(() => {
    if (!can3D && walking) reachObjective();
  }, [can3D, walking, reachObjective]);
  const interactables = useMemo(
    () => (walking ? [{ id: 'mission', x: site.x, z: site.z, radius: site.radius, label: `Start mission: ${mission.title}` }] : []),
    [walking, site, mission.title],
  );
  if (!can3D) return <LiteBase focus={focus} parts={parts} />;
  // Camps on Olympus Mons whose missions are done (chapter 6 = the last three Mars missions).
  const marsIndex = progress ? trackView(progress, 'mars').storyIndex : 0;
  const camps = Math.max(0, Math.min(3, marsIndex - (ORDERS.mars.length - 3)));
  return (
    <WalkScene
      world={world}
      parts={parts}
      frozen={!walking}
      interactables={interactables}
      onInteract={reachObjective}
      objective={walking ? { x: site.x, z: site.z, label: site.name } : null}
      reduced={reduced}
      band={band}
      campsReached={camps}
      crew={<CrewInScene />}
      parkedAt={outpostOfMission(mission).pad}
    />
  );
}

/** While walking: the objective on top, the "E" prompt, the controls line and the touch pad. */
function WalkPanel() {
  const mission = useGameStore((s) => s.mission);
  const reachObjective = useGameStore((s) => s.reachObjective);
  const site = useMemo(() => missionSite(mission), [mission]);
  const use = () => {
    if (useWalk.getState().near) reachObjective();
  };
  return (
    <div className="flex w-full max-w-[640px] flex-col gap-2">
      <ObjectivePanel
        title={mission.title}
        line={site.line}
        x={site.x}
        z={site.z}
        className="pointer-events-auto"
      />
      <InteractPrompt onUse={use} />
      <ControlsHint className="pointer-events-auto self-center" />
      <TouchPad onUse={use} />
    </div>
  );
}

/** The card, or the walk panel while the astronaut is on the way to the mission site. */
function CardOrWalk({ className }: { className: string }) {
  const step = useGameStore((s) => s.step);
  const ripple = useGameStore((s) => s.rippleOpen && s.ripple !== null);
  if (step === 'walk') return <WalkPanel />;
  // The Ripple plays where the card is, then the result card opens. Side by side they covered the gauges.
  return (
    <>
      <RippleView />
      <EventCard className={`${className} ${ripple ? 'hidden' : ''}`} />
    </>
  );
}

/** Under 1024 px: status strip on top, card at the bottom (the earlier layout, restyled). */
function CompactLayout() {
  return (
    <div className="pointer-events-none relative z-10 flex h-full flex-col gap-2 p-2">
      <TopBar />
      <GoalStrip className="pointer-events-auto hidden md:flex" />
      <StatusPanel className="pointer-events-auto" />
      <div className="flex min-h-0 flex-1 flex-col items-center justify-end">
        <CardOrWalk className="pointer-events-auto max-h-full" />
      </div>
    </div>
  );
}

/** From 1024 px: the mission-control grid, 280 px | 1fr | 300 px. */
function DeckLayout() {
  return (
    <div className="pointer-events-none relative z-10 grid h-full grid-rows-[auto_auto_minmax(0,1fr)] gap-2 p-3">
      <TopBar />
      <GoalStrip className="pointer-events-auto" />
      <div className="grid min-h-0 grid-cols-[minmax(220px,260px)_minmax(0,1fr)_minmax(230px,280px)] gap-3">
        <div className="pointer-events-auto flex min-h-0 flex-col gap-3 overflow-y-auto pb-1 pr-1">
          <GaugeRail />
          <SystemsFrame />
          <div className="flex-1" />
          <MissionTrack />
        </div>
        <div className="flex min-h-0 flex-col items-center justify-end">
          <CardOrWalk className="pointer-events-auto max-h-full max-w-[640px]" />
        </div>
        <div className="pointer-events-auto flex min-h-0 flex-col gap-3 overflow-y-auto pb-1 pl-1">
          <Frame label="Objective" bodyClassName="px-3 pb-3">
            <Objectives />
          </Frame>
          <TimerFrame />
        </div>
      </div>
    </div>
  );
}

/** Left rail: Power, Life Support and Crew as GaugeTiles (tap one to see its parts). */
function GaugeRail() {
  const parts = useGameStore((s) => s.state.parts);
  const outcome = useGameStore((s) => s.outcome);
  const [open, setOpen] = useState<GaugeId | null>(null);
  const gauges = gaugesOf(parts);
  return (
    <Frame label="Base status" bodyClassName="divide-y divide-line">
      {GAUGE_IDS.map((id) => (
        <div key={id}>
          <GaugeTile
            id={id}
            value={gauges[id]}
            delta={outcome ? Math.round(outcome.after[id]) - Math.round(outcome.before[id]) : null}
            expanded={open === id}
            onClick={() => setOpen(open === id ? null : id)}
          />
          {open === id && <PartsList id={id} parts={parts} className="mx-3 mb-3 mt-0" />}
        </div>
      ))}
    </Frame>
  );
}

const SYSTEMS: Factor[] = ['solar', 'battery', 'oxygen', 'water', 'food', 'health', 'morale', 'radiation', 'spareParts'];

/** "Details": the nine parts behind the gauges, BOLT and space weather. Folded away until the player opens it. */
function SystemsFrame() {
  const state = useGameStore((s) => s.state);
  const world = useGameStore((s) => s.world);
  const [open, setOpen] = useState(false);
  const value = (f: Factor) => (f === 'spareParts' ? state.spareParts : Math.round(state.parts[f as keyof typeof state.parts]));
  const share = (f: Factor) => (f === 'spareParts' ? state.spareParts / SPARE_PARTS.max : value(f) / 100);
  return (
    <section aria-label="Details" className="hud plain">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center justify-between px-3 py-2 text-left hover:bg-space-800"
      >
        <span className="hud-label">Details</span>
        <span aria-hidden className="font-mono text-sm font-bold text-ink-soft">
          {open ? '−' : '+'}
        </span>
      </button>
      {open && (
        <div className="border-t border-line p-2">
          <ul className="grid grid-cols-2 gap-1.5">
            {SYSTEMS.map((f) => (
              <li key={f} className="rounded-btn border border-line bg-space-950/40 px-2 py-1">
                <p className="flex items-baseline justify-between gap-1">
                  <span className="truncate text-sm text-ink-soft">{FACTOR_LABEL[f]}</span>
                  <span className="hud-value text-base">{value(f)}</span>
                </p>
                <span aria-hidden className="mt-0.5 block h-0.5 bg-white/10">
                  <span className={`block h-full ${f === 'radiation' ? 'bg-white/50' : 'bg-white/80'}`} style={{ width: `${Math.max(0, Math.min(1, share(f))) * 100}%` }} />
                </span>
              </li>
            ))}
            <li className="flex items-baseline justify-between gap-1 rounded-btn border border-line bg-space-950/40 px-2 py-1">
              <span className="text-sm text-ink-soft">BOLT</span>
              <span className="hud-value text-base">{state.bolt}%</span>
            </li>
          </ul>
          <p className="mt-2 text-sm text-ink-soft">Radiation: lower is better.</p>
          {world === 'moon' && <p className="mt-1 text-sm text-ink-soft">Mars cargo: each gauge at 60 or more loads 1 crate after a mission.</p>}
          <SpaceWeatherChip className="mt-2 w-full" />
        </div>
      )}
    </section>
  );
}

/** Bottom left: this chapter's three missions (1 · 2 · 3). */
function MissionTrack() {
  const mission = useGameStore((s) => s.mission);
  const chapter = chapterForMission(mission.id);
  if (!chapter) return null;
  const at = chapter.missions.indexOf(mission.id);
  return (
    <Frame label={`Chapter ${chapter.id} · ${chapter.title}`} bodyClassName="px-3 py-2">
      <Timeline
        label={`Chapter ${chapter.id} missions`}
        stops={chapter.missions.map((id, i) => ({ label: `Mission ${missionNumber(id)}`, state: i < at ? 'done' : i === at ? 'current' : 'next' }))}
      />
    </Frame>
  );
}

function TimerFrame() {
  const left = useCardTimer((s) => s.left);
  const total = useCardTimer((s) => s.total);
  const phase = useGameStore((s) => s.state.phase);
  if (left === null || total === null || phase !== 'choosing') return null;
  return (
    <Frame label="Time to decide" bodyClassName="flex items-center gap-3 p-3">
      <TimerRing left={left} total={total} className="h-20 w-20" />
      <p className="text-base text-ink-soft">{total <= 10 ? 'Storm card: 10 seconds.' : 'If time runs out, the crew picks the safe default.'}</p>
    </Frame>
  );
}

function TopBar() {
  const mission = useGameStore((s) => s.mission);
  const sol = useGameStore((s) => s.state.sol);
  const goHome = useGameStore((s) => s.goHome);
  const [dialog, setDialog] = useState<'settings' | 'help' | null>(null);
  return (
    <header className="pointer-events-auto flex items-center gap-2">
      <div className="hud flex min-w-0 items-center gap-3 px-3 py-2">
        <LunaMark className="hidden shrink-0 text-xl text-sun sm:block" />
        <span className="hidden font-title text-base uppercase tracking-[0.12em] sm:inline">Luna</span>
        <span aria-hidden className="hidden h-5 w-px bg-line-strong sm:block" />
        <span className="min-w-0 truncate font-display font-bold">
          <span className="font-mono text-sm text-ink-faint">Mission {missionNumber(mission.id)} · </span>
          {mission.title}
        </span>
      </div>
      {/* One clock only: days on the Moon, sols on Mars. */}
      <Chip label={dayWord(mission.world)}>{sol}</Chip>
      <div className="lg:hidden">
        <SpaceWeatherChip className="hidden md:flex" />
      </div>
      <div className="ml-auto flex items-center gap-2">
        <IconButton label="Back to the map" onClick={goHome}>
          <MapIcon />
        </IconButton>
        <IconButton label="Settings" onClick={() => setDialog('settings')}>
          <SettingsIcon />
        </IconButton>
        <IconButton label="How to play" onClick={() => setDialog('help')}>
          <HelpIcon />
        </IconButton>
      </div>
      <SettingsDialog open={dialog === 'settings'} onClose={() => setDialog(null)} />
      <HelpDialog open={dialog === 'help'} onClose={() => setDialog(null)} />
    </header>
  );
}

function Chip({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="hud plain hidden flex-col items-center px-3 py-1.5 sm:flex">
      <span className="hud-label">{label}</span>
      <span className="hud-value text-lg">{children}</span>
    </div>
  );
}

export function IconButton({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="hud-btn">
      {children}
    </button>
  );
}
