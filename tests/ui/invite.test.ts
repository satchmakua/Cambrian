/**
 * A world sent to this page (ui/invite.ts): what is taken in from an address's fragment or from pasted text,
 * what is said of a link that will not read, and how the sent world is put aside.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeInvite, openInvite, useInvite } from '../../src/ui/invite';
import { presetById } from '../../src/sim/planetDesign';
import { worldCode, worldLink } from '../../src/ui/worldLink';
import type { GameSetup } from '../../src/ui/saves';

const VALLEY: GameSetup = { worldSeed: 48213, ecosystem: 'sparse', capacity: 330 };

beforeEach(() => {
  useInvite.setState({ setup: null, error: null, arrivals: 0 });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('a world taken in from a link', () => {
  it('an address’s fragment that holds a world gives that world', () => {
    const hash = new URL(worldLink(VALLEY, 'https://example.org/cambrian/')).hash;
    expect(openInvite(hash)).toBe(true);
    expect(useInvite.getState()).toMatchObject({ setup: VALLEY, error: null, arrivals: 1 });
  });

  it('a bare code, or a message with the link in it, gives the same world', () => {
    expect(openInvite(worldCode(VALLEY))).toBe(true);
    expect(useInvite.getState().setup).toEqual(VALLEY);
    expect(openInvite(`look at this one: ${worldLink(VALLEY, 'https://example.org/')} (year 3!)`)).toBe(true);
    expect(useInvite.getState().setup).toEqual(VALLEY);
    expect(useInvite.getState().arrivals).toBe(2);
  });

  it('a planet with its scenario comes through whole', () => {
    const planet: GameSetup = { worldSeed: 7, ecosystem: 'standard', capacity: 600, scenario: 'across', planet: { ...presetById('archipelago')!.design } };
    expect(openInvite(`#w=${worldCode(planet)}`)).toBe(true);
    expect(useInvite.getState().setup).toEqual(planet);
  });

  it('text with no world in it is left alone: nothing arrives', () => {
    for (const text of ['', '#', '#top', '#w=', 'https://example.org/?seed=7', 'CAM2:abc']) {
      expect(openInvite(text)).toBe(false);
    }
    expect(useInvite.getState()).toEqual({ setup: null, error: null, arrivals: 0 });
  });

  it('a link that will not read arrives all the same, with the reason in plain words and no world', () => {
    expect(openInvite('#w=CAMW1:not-a-world')).toBe(true);
    const s = useInvite.getState();
    expect(s.setup).toBeNull();
    expect(s.arrivals).toBe(1);
    expect(s.error).toMatch(/damaged/);
  });

  it('a world from a later version of the game says so', () => {
    expect(openInvite('#w=CAMW9:eyJzIjo3fQ')).toBe(true);
    expect(useInvite.getState().setup).toBeNull();
    expect(useInvite.getState().error).toMatch(/another version/);
  });

  it('the same world opened twice arrives twice, and a good link after a bad one clears what was said', () => {
    openInvite('#w=CAMW1:not-a-world');
    openInvite(worldCode(VALLEY));
    openInvite(worldCode(VALLEY));
    expect(useInvite.getState()).toMatchObject({ setup: VALLEY, error: null, arrivals: 3 });
  });
});

describe('a sent world put aside', () => {
  it('the world and what was said of it are let go; how many have arrived is kept', () => {
    openInvite(worldCode(VALLEY));
    closeInvite();
    expect(useInvite.getState()).toEqual({ setup: null, error: null, arrivals: 1 });
    openInvite('#w=CAMW1:not-a-world');
    closeInvite();
    expect(useInvite.getState()).toEqual({ setup: null, error: null, arrivals: 2 });
  });

  it('its code is taken off the page’s address, and the page’s path and query are kept', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('location', { hash: `#w=${worldCode(VALLEY)}`, pathname: '/cambrian/', search: '?lang=en' });
    vi.stubGlobal('history', { state: { kept: true }, replaceState });
    openInvite(location.hash);
    closeInvite();
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(replaceState).toHaveBeenCalledWith({ kept: true }, '', '/cambrian/?lang=en');
  });

  it('an address with no world in its fragment is not touched', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('location', { hash: '#top', pathname: '/', search: '' });
    vi.stubGlobal('history', { state: null, replaceState });
    openInvite(worldCode(VALLEY));
    closeInvite();
    expect(replaceState).not.toHaveBeenCalled();
    expect(useInvite.getState().setup).toBeNull();
  });
});
