// Built with help from Claude (Anthropic).
// First-time tutorial: 5 short steps before Mission 1 (the 3 gauges, every choice costs something,
// the timer, Why?, moving around). Without 3D there is no moving around, so that step is left out.
// Skippable, and it only runs once per commander. Long steps scroll; the buttons stay on screen.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { EVENTS, MISSIONS } from '../../data/content';
import { DIFFICULTY, STORM_SECONDS, GAUGE_IDS, GAUGE_LABEL } from '../../engine/balance';
import { createMissionState, previewChoice } from '../../engine/reducer';
import type { GaugeId } from '../../engine/types';
import { useCan3D } from '../../scene/space/webgl';
import { difficultyOf, useGameStore } from '../../store/gameStore';
import { GAUGE_TEXT } from '../components/Gauge';
import { TimerRing } from '../components/TimerRing';
import { gaugeText } from '../format';
import { CautionIcon, CostIcon, CriticalIcon, GAUGE_ICON, GainIcon, GoodIcon, WhyIcon } from '../icons/Icons';

const GAUGE_INFO: Record<GaugeId, string> = {
  power: 'Electricity from the solar panels and batteries.',
  life: 'Air, water and food for the crew.',
  crew: 'Health, mood and safety from radiation.',
};

/** The example card on step 2 is a real choice from Mission 1, with what it really does to the gauges. */
const EXAMPLE = EVENTS[0]?.choices[0];
const EXAMPLE_IMPACT = EXAMPLE && previewChoice(createMissionState(MISSIONS[0], 'mission', { rng: () => 0.5, startSol: 1 }), EXAMPLE, MISSIONS[0]);

export function Tutorial() {
  const name = useGameStore((s) => s.progress?.name ?? 'Commander');
  const difficulty = useGameStore(difficultyOf);
  const firstTime = useGameStore((s) => (s.progress?.storyIndex ?? 0) === 0 && Object.keys(s.progress?.stars ?? {}).length === 0);
  const finish = useGameStore((s) => s.finishTutorial);
  const [step, setStep] = useState(0);
  const primary = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    primary.current?.focus({ preventScroll: true });
  }, [step]);

  const timer = DIFFICULTY[difficulty].timerSeconds;
  const can3D = useCan3D();

  const moving = {
    title: 'Walk, hop and fly',
    body: (
      <ul className="space-y-3">
        <li>
          <b className="font-display">Walk:</b> <kbd className="key">W</kbd> <kbd className="key">A</kbd> <kbd className="key">S</kbd> <kbd className="key">D</kbd> to move.
          Go to the amber light and press <kbd className="key">E</kbd>.
        </li>
        <li>
          <b className="font-display">Hop:</b> some missions are far away. Fly the hopper there with the same keys. Land softly on the pad.
        </li>
        <li>
          <b className="font-display">Fly:</b> steer the rocket with the same keys. Dodge the rocks!
        </li>
        <li>First, you fly to the Moon. Then Mission 1 starts.</li>
      </ul>
    ),
  };

  const steps: { title: string; body: ReactNode }[] = [
    {
      title: 'Your base has 3 gauges',
      body: (
        <>
          <ul className="space-y-3">
            {GAUGE_IDS.map((id) => {
              const Icon = GAUGE_ICON[id];
              return (
                <li key={id} className="flex items-center gap-3">
                  <Icon className={`shrink-0 text-3xl ${GAUGE_TEXT[id]}`} />
                  <span>
                    <b className="font-display">{GAUGE_LABEL[id]}:</b> {GAUGE_INFO[id]}
                  </span>
                </li>
              );
            })}
          </ul>
          <p className="mt-4">Keep them out of the red. A shape shows how each one is doing:</p>
          <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 font-bold">
            <span className="inline-flex items-center gap-1.5 text-ok">
              <GoodIcon /> Good
            </span>
            <span className="inline-flex items-center gap-1.5 text-warn">
              <CautionIcon /> Caution
            </span>
            <span className="inline-flex items-center gap-1.5 text-bad">
              <CriticalIcon /> Critical
            </span>
          </p>
        </>
      ),
    },
    {
      title: 'Every choice costs something',
      body: (
        <>
          <p>Every choice helps something and costs something. There is no free choice!</p>
          <p className="mt-2">Gauges are made of smaller parts. Health is one part of Crew.</p>
          {EXAMPLE && EXAMPLE_IMPACT && (
            <div className="mt-4 rounded-panel border border-line bg-white/[0.04] px-4 py-3">
              <p className="font-display text-xl font-bold">{EXAMPLE.label}</p>
              <p className="mt-2 flex items-center gap-1.5">
                <GainIcon className="text-ok" /> <span className="sr-only">Gain:</span>
                <span>
                  {EXAMPLE.benefit} {EXAMPLE_IMPACT.gain.length > 0 && <b>→ {gaugeText(EXAMPLE_IMPACT.gain)}</b>}
                </span>
              </p>
              <p className="flex items-center gap-1.5">
                <CostIcon className="text-bad" /> <span className="sr-only">Cost:</span>
                <span>
                  {EXAMPLE.cost} {EXAMPLE_IMPACT.cost.length > 0 && <b>→ {gaugeText(EXAMPLE_IMPACT.cost)}</b>}
                </span>
              </p>
            </div>
          )}
          <p className="mt-4">Green arrow up: what you gain. Red arrow down: what it costs.</p>
        </>
      ),
    },
    {
      title: timer ? 'Every card has a timer' : 'Take your time',
      body: (
        <>
          <div className="flex items-center gap-4">
            <TimerRing left={timer ?? 10} total={timer ?? 10} />
            <p>{timer ? `You have ${timer} seconds for each card. Storm cards give you ${STORM_SECONDS}.` : 'On Explorer there is no timer.'}</p>
          </div>
          <p className="mt-3">
            {timer
              ? 'If time runs out, the crew picks the safe default. Then you get 1 star at most.'
              : 'On harder levels, every card has a timer.'}
          </p>
        </>
      ),
    },
    {
      title: 'Your choices change the base',
      body: (
        <>
          <p>Every decision changes your base: the lights, the batteries, the plants and more.</p>
          <p className="mt-3 flex items-start gap-2">
            <WhyIcon className="mt-1 shrink-0 text-sun" />
            <span>
              After each choice, a <b>Why?</b> note shows the real NASA science behind it.
            </span>
          </p>
          <p className="mt-3 font-display font-bold">The crew is counting on you, Commander {name}!</p>
        </>
      ),
    },
    ...(can3D ? [moving] : []),
  ];
  const last = step === steps.length - 1;

  // Centred with auto margins, not a transform: the opening animation uses the transform.
  return (
    <>
      <section
        aria-labelledby="tutorial-title"
        className="hud mx-auto flex max-h-[calc(100dvh-5.5rem)] w-full max-w-xl flex-col lg:pointer-events-auto lg:absolute lg:inset-y-6 lg:left-6 lg:mx-0 lg:my-auto lg:h-fit lg:max-h-[calc(100%-3rem)] lg:w-[34rem]"
      >
        <div className="card-scroll min-h-0 flex-1 overflow-y-auto p-5 pb-3 sm:p-6 sm:pb-4">
        <p className="eyebrow">
          How to play · Step {step + 1} of {steps.length}
        </p>
        <h1 id="tutorial-title" className="mt-2 font-display text-3xl font-bold tracking-tight">
          {steps[step].title}
        </h1>
        <div className="mt-4">{steps[step].body}</div>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-3 border-t border-line p-4 sm:px-6">
          <button ref={primary} type="button" onClick={() => (last ? finish() : setStep(step + 1))} className="btn-primary">
            {last ? (firstTime ? 'Fly to the Moon' : 'Back to the map') : 'Next'}
          </button>
          {step > 0 && (
            <button type="button" onClick={() => setStep(step - 1)} className="btn-secondary">
              Back
            </button>
          )}
          {!last && (
            <button type="button" onClick={finish} className="btn-secondary sm:ml-auto">
              Skip tutorial
            </button>
          )}
        </div>
      </section>
    </>
  );
}
