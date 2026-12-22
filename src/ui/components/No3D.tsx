// Built with help from Claude (Anthropic).
// For devices that cannot draw 3D (no WebGL). Said once, kindly: what is different (no walking, hopping
// or flying), that no stars are lost, and a "Try 3D again" button. Settings keeps the button.
import { useState } from 'react';
import { recheck3D, useCan3D } from '../../scene/space/webgl';
import { useGameStore, type Screen } from '../../store/gameStore';
import { useSettings } from '../../store/settings';
import { Dialog } from './Dialog';

const NOTICE_SCREENS: readonly Screen[] = ['tutorial', 'system', 'home'];

/** "Try 3D again", with an honest answer if it still does not work. */
export function TryAgain3D({ className = '' }: { className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className={className}>
      <button type="button" onClick={() => setFailed(!recheck3D())} className="btn-secondary">
        Try 3D again
      </button>
      {failed && (
        <p role="status" className="mt-2 text-base text-ink-soft">
          3D still can't start here. Try another browser or computer.
        </p>
      )}
    </div>
  );
}

export function No3DNotice() {
  const can3D = useCan3D();
  const seen = useSettings((s) => s.no3DSeen);
  const setSeen = useSettings((s) => s.setNo3DSeen);
  const screen = useGameStore((s) => s.screen);
  if (can3D || seen || !NOTICE_SCREENS.includes(screen)) return null;
  return (
    <Dialog open onClose={() => setSeen(true)} title="Playing without 3D">
      <p>This device can't show the 3D world. You can still play every mission.</p>
      <p className="mt-2">You won't walk, hop or fly here. You lose no stars for that.</p>
      <div className="mt-5 flex flex-wrap items-start gap-3">
        <button type="button" onClick={() => setSeen(true)} className="btn-primary">
          Play without 3D
        </button>
        <TryAgain3D />
      </div>
    </Dialog>
  );
}
