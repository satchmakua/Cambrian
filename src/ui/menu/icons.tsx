/**
 * The game's small icons: simple shapes drawn inline (no files to fetch), sized by the text around them.
 * Most take the text's colour; the go and quit marks keep their own green and red.
 */
import type { ReactElement } from 'react';

/** The icons there are. */
export type IconName =
  | 'go'
  | 'egg'
  | 'drawer'
  | 'book'
  | 'gear'
  | 'mouse'
  | 'quit'
  | 'close'
  | 'save'
  | 'exit'
  | 'menu'
  | 'frame'
  | 'play'
  | 'pause'
  | 'hourglass'
  | 'sound'
  | 'mute'
  | 'film'
  | 'voice'
  | 'moods'
  | 'globe'
  | 'plus'
  | 'cloud'
  | 'bolt'
  | 'again'
  | 'star'
  | 'starred'
  | 'back'
  | 'fold'
  | 'unfold'
  | 'lift'
  | 'prev'
  | 'next'
  | 'lens'
  | 'copy'
  | 'sun'
  | 'moon'
  | 'rain'
  | 'snow'
  | 'share'
  | 'link'
  | 'picture'
  | 'record';

const INK = '#0f2a44';

const PATHS: Record<IconName, ReactElement> = {
  // a play mark, in green
  go: <path d="M6.5 3.5v17L20.5 12z" fill="#7fdc4f" stroke="#173a12" strokeWidth="1.4" strokeLinejoin="round" />,
  // an egg: a new creature
  egg: (
    <>
      <path d="M12 2.8c-3.7 0-6.6 5.6-6.6 10.1a6.6 6.6 0 0 0 13.2 0c0-4.5-2.9-10.1-6.6-10.1z" fill="currentColor" opacity="0.92" />
      <path d="M9.2 11.6l1.6 1.4 1.4-1.6 1.5 1.5 1.3-1.2" fill="none" stroke={INK} strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" opacity="0.7" />
    </>
  ),
  // a drawer of saves
  drawer: (
    <>
      <path d="M3.5 9.5h17v9.8a1.2 1.2 0 0 1-1.2 1.2H4.7a1.2 1.2 0 0 1-1.2-1.2z" fill="currentColor" opacity="0.92" />
      <path d="M5 4h14l1.5 4H3.5z" fill="currentColor" opacity="0.6" />
      <path d="M9.5 13.5h5" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
    </>
  ),
  // a book: the codex
  book: (
    <>
      <path d="M4.5 4.2c2.8-.9 5.3-.6 7.5 1v14.6c-2.2-1.5-4.7-1.8-7.5-1z" fill="currentColor" opacity="0.92" />
      <path d="M19.5 4.2c-2.8-.9-5.3-.6-7.5 1v14.6c2.2-1.5 4.7-1.8 7.5-1z" fill="currentColor" opacity="0.7" />
    </>
  ),
  // a gear
  gear: (
    <>
      <circle cx="12" cy="12" r="6.6" fill="none" stroke="currentColor" strokeWidth="3.6" strokeDasharray="2.6 2.58" />
      <circle cx="12" cy="12" r="5.2" fill="currentColor" />
      <circle cx="12" cy="12" r="2" fill={INK} opacity="0.8" />
    </>
  ),
  // a mouse: the controls
  mouse: (
    <>
      <rect x="6.5" y="2.8" width="11" height="18.4" rx="5.5" fill="currentColor" opacity="0.92" />
      <path d="M12 3.2v6.2M6.8 9.4h10.4" stroke={INK} strokeWidth="1.3" opacity="0.7" />
    </>
  ),
  // a red button
  quit: (
    <>
      <circle cx="12" cy="12" r="9" fill="#e5523d" stroke="#4a0f08" strokeWidth="1.2" />
      <path d="M12 6.8v5" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <path d="M8.6 9a4.6 4.6 0 1 0 6.8 0" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  // a cross: close, back
  close: <path d="M7 7l10 10M17 7L7 17" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />,
  // a tray with an arrow into it: save
  save: (
    <>
      <path d="M4 14.5v4.3c0 .7.5 1.2 1.2 1.2h13.6c.7 0 1.2-.5 1.2-1.2v-4.3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M12 3.5v10M7.8 9.6L12 13.8l4.2-4.2" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  // a doorway with an arrow out of it: leave the game for the menu
  exit: (
    <>
      <path d="M12.5 4.2H6.2a1.2 1.2 0 0 0-1.2 1.2v13.2a1.2 1.2 0 0 0 1.2 1.2h6.3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" opacity="0.7" />
      <path d="M10 12h10.2M16.4 8l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  // three bars: the game menu
  menu: <path d="M5 7h14M5 12h14M5 17h14" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />,
  // four corners: the view alone, every panel put away
  frame: <path d="M4.5 9V5.5a1 1 0 0 1 1-1H9M15 4.5h3.5a1 1 0 0 1 1 1V9M19.5 15v3.5a1 1 0 0 1-1 1H15M9 19.5H5.5a1 1 0 0 1-1-1V15" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />,
  // time runs
  play: <path d="M7.5 4.8v14.4L19.5 12z" fill="currentColor" stroke="currentColor" strokeWidth="1.2" strokeLinejoin="round" />,
  // time stopped
  pause: (
    <>
      <rect x="6.2" y="5" width="4.2" height="14" rx="1.2" fill="currentColor" />
      <rect x="13.6" y="5" width="4.2" height="14" rx="1.2" fill="currentColor" />
    </>
  ),
  // an hourglass: time passed at a stroke
  hourglass: (
    <>
      <path d="M6.5 3.8h11M6.5 20.2h11" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M8 4c0 4.2 3.6 5.4 3.6 8S8 15.8 8 20M16 4c0 4.2-3.6 5.4-3.6 8S16 15.8 16 20" fill="none" stroke="currentColor" strokeWidth="1.8" />
      <path d="M9.4 18.8c.6-1.9 1.6-2.7 2.6-2.7s2 .8 2.6 2.7zM10 7.2h4c-.5 1-1.2 1.6-2 2.2-.8-.6-1.5-1.2-2-2.2z" fill="currentColor" />
    </>
  ),
  // a speaker, sounding
  sound: (
    <>
      <path d="M3.8 9.4h3.4l4.6-4v13.2l-4.6-4H3.8z" fill="currentColor" />
      <path d="M15 9.2a4 4 0 0 1 0 5.6M17.6 6.6a7.6 7.6 0 0 1 0 10.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  // a speaker, silent
  mute: (
    <>
      <path d="M3.8 9.4h3.4l4.6-4v13.2l-4.6-4H3.8z" fill="currentColor" />
      <path d="M15.2 9.6l4.8 4.8M20 9.6l-4.8 4.8" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  // a film camera: the documentary
  film: (
    <>
      <circle cx="7.2" cy="6.4" r="2.5" fill="currentColor" opacity="0.75" />
      <circle cx="12.6" cy="6.4" r="2.5" fill="currentColor" opacity="0.75" />
      <rect x="3.5" y="9.2" width="12.2" height="9.6" rx="1.6" fill="currentColor" />
      <path d="M15.7 12.6l4.8-2.8v8.4l-4.8-2.8z" fill="currentColor" />
    </>
  ),
  // a microphone: the narrator's voice
  voice: (
    <>
      <rect x="9" y="3.4" width="6" height="10.6" rx="3" fill="currentColor" />
      <path d="M6.2 11.2a5.8 5.8 0 0 0 11.6 0M12 17v3.4M8.8 20.4h6.4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  // a speech bubble: the creatures' moods
  moods: (
    <>
      <path d="M5.2 5.2h13.6a2 2 0 0 1 2 2v7.2a2 2 0 0 1-2 2h-7.2l-4.4 3.6v-3.6h-2a2 2 0 0 1-2-2V7.2a2 2 0 0 1 2-2z" fill="currentColor" />
      <circle cx="8.6" cy="10.8" r="1.2" fill={INK} opacity="0.75" />
      <circle cx="12" cy="10.8" r="1.2" fill={INK} opacity="0.75" />
      <circle cx="15.4" cy="10.8" r="1.2" fill={INK} opacity="0.75" />
    </>
  ),
  // a globe: where each species lives
  globe: (
    <>
      <circle cx="12" cy="12" r="8.4" fill="none" stroke="currentColor" strokeWidth="2" />
      <path d="M3.8 12h16.4M12 3.6c-3.1 2.8-3.1 14 0 16.8M12 3.6c3.1 2.8 3.1 14 0 16.8" fill="none" stroke="currentColor" strokeWidth="1.6" />
    </>
  ),
  // a plus: more, let in
  plus: <path d="M12 5v14M5 12h14" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />,
  // a cloud: the climate
  cloud: <path d="M7.4 18.6h10a3.8 3.8 0 0 0 .5-7.6 5.6 5.6 0 0 0-10.6-1.3 4.5 4.5 0 0 0 .1 8.9z" fill="currentColor" />,
  // a bolt: god mode
  bolt: <path d="M13.6 2.8L5.4 13.4h5.8l-1.6 7.8 8.8-11.2h-5.9z" fill="currentColor" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" />,
  // an arrow coming round: another one
  again: (
    <>
      <path d="M18.4 9.2A7 7 0 1 0 19 13.6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M19.6 4.4v5.4h-5.4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  // a star's outline: adopt a line
  star: <path d="M12 3.6l2.5 5.3 5.8.7-4.3 4 1.1 5.8L12 16.6l-5.1 2.8 1.1-5.8-4.3-4 5.8-.7z" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round" />,
  // a star, filled: a line adopted
  starred: <path d="M12 3.6l2.5 5.3 5.8.7-4.3 4 1.1 5.8L12 16.6l-5.1 2.8 1.1-5.8-4.3-4 5.8-.7z" fill="currentColor" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />,
  // an arrow back
  back: <path d="M19 12H6.5M11.5 6.5L6 12l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />,
  // a chevron down: fold a panel away
  fold: <path d="M7 9.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />,
  // a chevron right: open it again
  unfold: <path d="M9.5 7l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />,
  // a chevron up: put a list away again
  lift: <path d="M7 14.5l5-5 5 5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />,
  // the one before
  prev: <path d="M14.5 6.5L9 12l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />,
  // the one after
  next: <path d="M9.5 6.5L15 12l-5.5 5.5" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />,
  // a lens: the Studio
  lens: (
    <>
      <circle cx="10.4" cy="10.4" r="5.6" fill="none" stroke="currentColor" strokeWidth="2.4" />
      <path d="M14.6 14.6l5 5" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
    </>
  ),
  // two sheets: copy
  copy: (
    <>
      <rect x="8.4" y="8.4" width="11" height="11.6" rx="1.8" fill="none" stroke="currentColor" strokeWidth="2.2" />
      <path d="M15.6 5.6V5a1.4 1.4 0 0 0-1.4-1.4H6A1.4 1.4 0 0 0 4.6 5v8.6A1.4 1.4 0 0 0 6 15h.6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </>
  ),
  // the sun and its rays: day, or a warmer age
  sun: (
    <>
      <circle cx="12" cy="12" r="3.7" fill="currentColor" />
      <path d="M12 3.4V6M12 18v2.6M3.4 12H6M18 12h2.6M5.9 5.9l1.9 1.9M16.2 16.2l1.9 1.9M5.9 18.1l1.9-1.9M16.2 7.8l1.9-1.9" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
    </>
  ),
  // a crescent: night
  moon: <path d="M19.6 14.6A8.2 8.2 0 1 1 9.4 4.4a7.6 7.6 0 0 0 10.2 10.2z" fill="currentColor" />,
  // a cloud letting rain fall
  rain: (
    <>
      <path d="M7.8 13.8h8.6a3.2 3.2 0 0 0 .4-6.4 4.8 4.8 0 0 0-9.1-1.1 3.8 3.8 0 0 0 .1 7.5z" fill="currentColor" />
      <path d="M8.8 16.6l-1.1 2.8M12.6 16.6l-1.1 2.8M16.4 16.6l-1.1 2.8" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />
    </>
  ),
  // a snowflake: snow, or a colder age
  snow: (
    <path
      d="M12 3.4L12 20.6M4.6 7.7L19.4 16.3M4.6 16.3L19.4 7.7M9.9 5.1L12 7.2L14.1 5.1M5 10.4L7.8 9.6L7.1 6.8M7.1 17.2L7.8 14.4L5 13.6M14.1 18.9L12 16.8L9.9 18.9M19 13.6L16.2 14.4L16.9 17.2M16.9 6.8L16.2 9.6L19 10.4"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  ),
  // a tray with an arrow out of it: send this out
  share: (
    <>
      <path d="M4 14.5v4.3c0 .7.5 1.2 1.2 1.2h13.6c.7 0 1.2-.5 1.2-1.2v-4.3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M12 14.2V4.2M7.8 8.4L12 4.2l4.2 4.2" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </>
  ),
  // two links of a chain: a link to a world
  link: (
    <>
      <path d="M10.4 13.6a3.5 3.5 0 0 0 5 0l3-3a3.5 3.5 0 0 0-5-5l-1 1" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
      <path d="M13.6 10.4a3.5 3.5 0 0 0-5 0l-3 3a3.5 3.5 0 0 0 5 5l1-1" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
    </>
  ),
  // a view in its frame, hills under a sun: a still
  picture: (
    <>
      <rect x="3.6" y="5.2" width="16.8" height="13.6" rx="1.8" fill="none" stroke="currentColor" strokeWidth="2.1" />
      <circle cx="8.6" cy="9.8" r="1.5" fill="currentColor" />
      <path d="M5.2 17l4.2-4 2.6 2.4 3-3.4 4 5z" fill="currentColor" />
    </>
  ),
  // a red lamp: recording
  record: <circle cx="12" cy="12" r="6.4" fill="#e5523d" stroke="#4a0f08" strokeWidth="1.2" />,
};

/**
 * One icon, drawn at the size of the text it sits in.
 *
 * @param props - `name`: which icon.
 * @returns The icon, hidden from screen readers (the button's text names it).
 */
export function Icon({ name }: { name: IconName }): ReactElement {
  return (
    <svg className={`icon icon-${name}`} viewBox="2 2 20 20" width="1em" height="1em" aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}
