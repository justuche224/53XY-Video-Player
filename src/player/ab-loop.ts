export type AbLoopState =
  | { kind: 'off' }
  | { kind: 'a-set'; aSec: number }
  | { kind: 'active'; aSec: number; bSec: number };

export function advanceAbLoop(state: AbLoopState, currentSec: number): AbLoopState {
  switch (state.kind) {
    case 'off':
      return { kind: 'a-set', aSec: Math.max(0, currentSec) };
    case 'a-set':
      if (Math.abs(currentSec - state.aSec) < 0.5) return { kind: 'off' };
      return {
        kind: 'active',
        aSec: Math.min(state.aSec, currentSec),
        bSec: Math.max(state.aSec, currentSec),
      };
    case 'active':
      return { kind: 'off' };
  }
}

export function loopBackTarget(state: AbLoopState, positionSec: number): number | null {
  return state.kind === 'active' && positionSec >= state.bSec ? state.aSec : null;
}

export function abLoopFractions(
  state: AbLoopState,
  durationSec: number,
): { start: number; end: number | null } | null {
  if (state.kind === 'off' || !Number.isFinite(durationSec) || durationSec <= 0) return null;
  const fraction = (sec: number) => Math.min(1, Math.max(0, sec / durationSec));
  return {
    start: fraction(state.aSec),
    end: state.kind === 'active' ? fraction(state.bSec) : null,
  };
}
