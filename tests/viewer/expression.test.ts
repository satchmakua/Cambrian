import { describe, expect, it } from 'vitest';
import { faceOf, WINCE, type FaceState } from '../../src/viewer/expression';

const calm: FaceState = { action: 'wander', sleep: 0, eat: 0, chew: 0, stalk: 0, display: 0, bitten: 99, calling: 0 };
const face = (s: Partial<FaceState>) => faceOf({ ...calm, ...s });

describe('a face that shows what it is going through', () => {
  it('at ease, nothing: eyes open, the mouth shut, the ears as grown', () => {
    expect(face({})).toEqual({ shut: 0, wide: 0, narrow: 0, jaw: 0, earsBack: 0, earsUp: 0 });
  });

  it('in flight: eyes wide, ears flat back, the mouth open', () => {
    const f = face({ action: 'flee' });
    expect(f.wide).toBe(1);
    expect(f.earsBack).toBe(1);
    expect(f.earsUp).toBe(0);
    expect(f.jaw).toBeGreaterThan(0.4);
  });

  it('stalking, the stare with the mouth shut; running prey down, ears forward and the jaws agape', () => {
    const stalk = face({ action: 'hunt', stalk: 1 }), chase = face({ action: 'hunt', stalk: 0 });
    expect(stalk.narrow).toBeGreaterThan(chase.narrow);
    expect(stalk.jaw).toBeLessThan(0.1);
    expect(chase.jaw).toBeGreaterThan(1.2);
    expect(stalk.earsUp).toBe(1);
    expect(chase.earsUp).toBe(1);
  });

  it('just bitten, a wince that fades: eyes squeezed, ears back, a cry', () => {
    const now = face({ bitten: 0 }), later = face({ bitten: WINCE * 0.5 }), over = face({ bitten: WINCE * 1.1 });
    expect(now.narrow).toBeGreaterThan(later.narrow);
    expect(now.earsBack).toBe(1);
    expect(later.earsBack).toBeGreaterThan(0);
    expect(now.jaw).toBeGreaterThan(0.7);
    expect(over).toEqual(face({}));
    // (a fleeing animal bitten winces rather than staring wide)
    expect(face({ action: 'flee', bitten: 0 }).wide).toBe(0);
  });

  it('asleep, the eyes shut and every other part of the face at rest', () => {
    const f = face({ action: 'flee', sleep: 1 });
    expect(f.shut).toBe(1);
    expect(f.wide + f.narrow + f.jaw + f.earsUp).toBe(0);
  });

  it('calling, the jaw opens on the call and closes after; feeding, it chews', () => {
    expect(face({ calling: 0.5 }).jaw).toBeCloseTo(0.9, 6);
    expect(face({ calling: 1 }).jaw).toBeLessThan(1e-9);
    expect(face({ eat: 1, chew: 1 }).jaw).toBeCloseTo(0.75, 6);
    expect(face({ action: 'mate', display: 1 }).earsUp).toBeGreaterThan(0.5);
  });
});
