import { createRun, endWalkthrough, releaseSpotlight, SPOT_Z, step, triggerOvertake, type RunState } from '../engine';

/** Steps the run in small frames until `until` holds or `maxSec` of real time passes. */
function runUntil(s: RunState, until: (s: RunState) => boolean, maxSec = 60) {
  for (let t = 0; t < maxSec && !until(s) && !s.over; t += 1 / 60) step(s, 1 / 60);
}

describe('First-run walkthrough', () => {
  it('stops on the first coin, close enough to see, and stays stopped until released', () => {
    const s = createRun({ mode: 'inflation', durationSec: 45, seed: 2026, tutorial: true, walkthrough: true });
    runUntil(s, (r) => r.spotlight !== null);
    expect(s.spotlight).not.toBeNull();
    const target = s.entities.find((e) => e.id === s.spotlight!.id)!;
    expect(target.z).toBeLessThanOrEqual(SPOT_Z);
    expect(s.events.some((e) => e.kind === 'spotlight')).toBe(true);

    // Eases to a full stop, then time doesn't move.
    runUntil(s, (r) => r.timeScale === 0, 5);
    const t = s.time;
    for (let i = 0; i < 120; i++) step(s, 1 / 60);
    expect(s.time).toBe(t);

    releaseSpotlight(s);
    for (let i = 0; i < 60; i++) step(s, 1 / 60);
    expect(s.time).toBeGreaterThan(t);
  });

  it('explains each kind once', () => {
    const s = createRun({ mode: 'inflation', durationSec: 45, seed: 2026, tutorial: true, walkthrough: true });
    const seen: string[] = [];
    for (let t = 0; t < 120 && !s.over; t += 1 / 60) {
      step(s, 1 / 60);
      if (s.spotlight) {
        seen.push(s.spotlight.spot);
        releaseSpotlight(s);
      }
    }
    expect(seen.length).toBeGreaterThanOrEqual(3);
    expect(new Set(seen).size).toBe(seen.length);
    expect(seen[0]).toBe('coin');
  });

  it('Skip ends it for the rest of the run', () => {
    const s = createRun({ mode: 'inflation', durationSec: 45, seed: 2026, tutorial: true, walkthrough: true });
    runUntil(s, (r) => r.spotlight !== null);
    endWalkthrough(s);
    let stops = 0;
    for (let t = 0; t < 60 && !s.over; t += 1 / 60) {
      step(s, 1 / 60);
      if (s.spotlight) stops++;
    }
    expect(stops).toBe(0);
  });

  it('never stops a run without the walkthrough', () => {
    const s = createRun({ mode: 'inflation', durationSec: 30, seed: 7 });
    for (let t = 0; t < 40 && !s.over; t += 1 / 60) {
      step(s, 1 / 60);
      expect(s.spotlight).toBeNull();
    }
  });

  it('keeps Dash out of the tutorial', () => {
    const s = createRun({ mode: 'inflation', durationSec: 45, seed: 2026, tutorial: true });
    for (let i = 0; i < 300; i++) step(s, 1 / 60);
    triggerOvertake(s, 'fee');
    expect(s.overtake).toBeNull();
    for (let t = 0; t < 50 && !s.over; t += 1 / 60) step(s, 1 / 60);
    expect(s.entities.some((e) => e.byDash)).toBe(false);
  });
});
