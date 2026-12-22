// Built with help from Claude (Anthropic).
import { ROLES } from './crew';
import { useParty } from './party';

/** My arm-stripe colour: my crew role's colour (Power Engineer amber when playing solo). */
export function useMyBand(): string {
  const role = useParty((s) => s.members.find((m) => m.id === s.myId)?.role ?? 0);
  return ROLES[role]?.band ?? ROLES[0].band;
}
