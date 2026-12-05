/**
 * A world sent to this player: the set-up read from the link the page was opened with, kept until it is
 * played or put aside. The main menu opens on the new-game page while one waits, and that page sets itself up
 * from it.
 *
 * The link's code sits in the address's fragment (`…#w=CAMW1:…`, see worldLink.ts), so it works the same in a
 * build as in development, and no server is ever sent it.
 */
import { create } from 'zustand';
import type { GameSetup } from './saves';
import { findWorldCode, readWorldCode } from './worldLink';

/** What the page holds of a world sent to it. */
export interface Invite {
  /** the world sent (null: none, or one that could not be read) */
  setup: GameSetup | null;
  /** why the link that was opened could not be read (null: it could, or there was none) */
  error: string | null;
  /** how many links have been taken in: the same world opened twice is still a new arrival */
  arrivals: number;
}

/** The world sent to this page, if any (a Zustand hook). */
export const useInvite = create<Invite>(() => ({ setup: null, error: null, arrivals: 0 }));

/**
 * Takes in the world in an address's fragment, or in anything pasted: the world itself where its code reads,
 * else the reason it does not.
 *
 * @param text - The fragment (`location.hash`), a link, or a bare code.
 * @returns True when the text held a world's code at all, readable or not.
 */
export function openInvite(text: string): boolean {
  const code = findWorldCode(text);
  if (code === null) return false;
  try {
    const setup = readWorldCode(code);
    useInvite.setState((s) => ({ setup, error: null, arrivals: s.arrivals + 1 }));
  } catch (e) {
    const error = e instanceof Error ? e.message : 'That world link could not be read.';
    useInvite.setState((s) => ({ setup: null, error, arrivals: s.arrivals + 1 }));
  }
  return true;
}

/**
 * Puts the sent world aside (it was played, or turned down), and takes its code off the page's address so a
 * reload does not bring it back.
 */
export function closeInvite(): void {
  useInvite.setState({ setup: null, error: null });
  if (typeof location === 'undefined' || typeof history === 'undefined') return;
  if (findWorldCode(location.hash) !== null) history.replaceState(history.state, '', location.pathname + location.search);
}
