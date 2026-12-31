import type { ReactNode, SVGProps } from "react";

/**
 * Hand-drawn icons in pen. Each one is a loose sketch of the thing you bring (a
 * page, a photo, a film, a folder) on white paper, with what the tool does drawn
 * in white on a red ink badge, so no two tools look alike. The colours come from
 * the theme: --pen, --paper, --badge and --badge-mark.
 */
export type DoodleProps = Omit<SVGProps<SVGSVGElement>, "children"> & {
  size?: number;
  strokeWidth?: number;
};

export type DoodleIcon = (props: DoodleProps) => ReactNode;

const PATCH_FILL = "var(--badge, #8e1b1f)";
const PAPER_FILL = "var(--paper, #ffffff)";
const MARK_STROKE = "var(--badge-mark, #ffffff)";

/** A steady per-icon tilt between -5 and 5 degrees, so the set never lines up like a font. */
function tiltFor(name: string): number {
  let hash = 0;
  for (const character of name) hash = (hash * 31 + character.charCodeAt(0)) % 997;
  return (hash % 11) - 5;
}

function doodle(name: string, art: ReactNode): DoodleIcon {
  const tilt = tiltFor(name);
  function Doodle({ size = 24, strokeWidth = 2, ...rest }: DoodleProps) {
    return (
      <svg
        viewBox="0 0 32 32"
        width={size}
        height={size}
        fill="none"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.95}
        strokeLinecap="round"
        strokeLinejoin="round"
        data-doodle={name}
        {...rest}
      >
        <g transform={`rotate(${tilt} 16 16)`}>
          {/* A faint second pass of every line, as when a sketch is gone over twice. */}
          <g opacity="0.3" transform="translate(0.8 -0.6) rotate(1.5 16 16)" strokeWidth={strokeWidth * 0.6}>
            {art}
          </g>
          {art}
        </g>
      </svg>
    );
  }
  Doodle.displayName = `Doodle(${name})`;
  return Doodle;
}

function Patch({ d }: { d: string }) {
  return <path d={d} fill={PATCH_FILL} stroke="none" />;
}

/** The round colour patch every sticker mark sits on. */
const STICKER = (
  <path
    d="M24.2 16.9c4-.2 7.1 2.9 7 6.9-.1 4-3.2 7.1-7.2 7-3.9 0-6.9-3.1-6.8-7 .1-3.8 3.1-6.8 7-6.9z"
    fill={PATCH_FILL}
    stroke="none"
  />
);

const PAGE_OUTLINE =
  "M6.5 3.6c3.4-.3 6.9-.3 10.3 0l4.7 4.8c.2 5.4.2 10.8-.1 16.1-4.9.3-9.9.3-14.8 0-.4-7-.4-13.9-.1-20.9z";
const PAGE = (
  <>
    <path d={PAGE_OUTLINE} />
    <path d="M16.8 3.7c-.1 1.7 0 3.2.2 4.8 1.5.1 3 0 4.5-.1" />
    <path d="M9.3 11.4c2.6-.2 5-.2 7.4 0M9.3 14.8c1.9-.1 3.6-.1 5.2 0" />
  </>
);

const PICTURE_OUTLINE =
  "M3.4 6.3c6.2-.4 12.5-.3 18.7 0 .3 4.4.3 8.9 0 13.3-6.2.3-12.4.3-18.7 0-.3-4.4-.3-8.9 0-13.3z";
const PICTURE = (
  <>
    <path d={PICTURE_OUTLINE} />
    <path d="M5.6 17.4c1.5-1.8 3-3.4 4.6-4.9 1.2 1.1 2.3 2.2 3.3 3.4.8-.8 1.6-1.5 2.5-2.2 1.3 1.1 2.6 2.3 3.8 3.6" />
    <path d="M17.1 8.8c1 0 1.8.8 1.8 1.7 0 1-.8 1.8-1.8 1.8-.9 0-1.7-.8-1.7-1.8 0-.9.8-1.7 1.7-1.7z" />
  </>
);

const FILM_OUTLINE =
  "M3.2 6.6c6.3-.4 12.7-.3 19 0 .3 4.3.3 8.7 0 13-6.3.3-12.7.3-19 0-.3-4.3-.3-8.7 0-13z";
const FILM = (
  <>
    <path d={FILM_OUTLINE} />
    <path d="M6.3 6.8v1.8M10.5 6.7v1.8M14.7 6.7v1.8M18.9 6.8v1.8M6.3 17.6v1.8M10.5 17.6v1.8M14.7 17.6v1.8M18.9 17.6v1.8" />
    <path d="M10.9 10.6c2 .8 3.6 1.6 5 2.5-1.4.9-3 1.7-5 2.6-.2-1.7-.2-3.4 0-5.1z" />
  </>
);

const FOLDER_OUTLINE =
  "M3.5 8c.1-1.5.2-2.6.6-3.5 2.2-.2 4.2-.2 6.2 0l1.9 2.3c3.3-.1 6.6-.1 9.8.1.3 4.5.3 9 0 13.4-6.1.3-12.3.3-18.4 0-.3-4.1-.3-8.2-.1-12.3z";
const FOLDER = (
  <>
    <path d={FOLDER_OUTLINE} />
    <path d="M3.7 9.7c6.1-.3 12.2-.3 18.4 0" />
  </>
);

const SOUND_OUTLINE =
  "M3.6 7.4c1.9-1.1 4-1.1 6.1-.9 4.3.2 8.5.1 12.6.3.5 4.1.4 8.3-.1 12.4-6.1.4-12.2.4-18.3 0-.6-3.9-.6-7.9-.3-11.8z";
const SOUND = (
  <>
    <path d={SOUND_OUTLINE} />
    <path d="M6.4 12.1v2.1M8.9 10v6.4M11.4 8.6v9.1M13.9 10.6v5.2M16.4 9.3v7.8M18.9 11.4v3.3" />
  </>
);

/** A page of plain text, for TXT to PDF. */
const TEXT_FILE = (
  <>
    <path d={PAGE_OUTLINE} />
    <path d="M16.8 3.7c-.1 1.7 0 3.2.2 4.8 1.5.1 3 0 4.5-.1" />
    <path d="M9.3 10.4c2.4-.2 4.8-.2 7.1 0M9.3 13.4c3-.2 5.9-.2 8.9 0M9.3 16.4c2.2-.1 4.4-.1 6.6 0M9.3 19.4c1.6-.1 3.2-.1 4.7 0" />
  </>
);

/** A page ruled into cells, for CSV to PDF. */
const SHEET = (
  <>
    <path d={PAGE_OUTLINE} />
    <path d="M8.6 10.6c3.7-.2 7.4-.2 11.1 0M8.6 14.2c3.7-.2 7.4-.2 11.1 0M8.6 17.8c3.7-.2 7.4-.2 11.1 0" />
    <path d="M12.4 7.4c-.2 3.9-.2 7.8 0 11.8M16.1 7.4c-.2 3.9-.2 7.8 0 11.8" />
  </>
);

/** A page with a zip pull running down it, for ZIP to PDF. */
const ZIP_FILE = (
  <>
    <path d={PAGE_OUTLINE} />
    <path d="M12.9 4c-.1 2.4-.1 4.8 0 7.2M11.6 5.2h2.6M11.6 7.4h2.6M11.6 9.6h2.6" />
    <path d="M11.8 11.4c.8-.1 1.6-.1 2.3 0 .1.9.1 1.7 0 2.6-.8.1-1.6.1-2.3 0-.1-.9-.1-1.7 0-2.6z" />
  </>
);

/** Two pages fanned out, for the tools that take several documents. */
const PAGES = (
  <>
    <path d="M4.2 6.2c3-.2 6-.2 9 0 .3 4.9.3 9.9 0 14.8-3 .2-6 .2-9 0-.3-4.9-.3-9.9 0-14.8z" />
    <path d="M9.6 3.4c3.2-.2 6.5-.2 9.7 0 .3 5.4.3 10.8 0 16.2" />
    <path d="M6.6 10.6c1.6-.1 3.1-.1 4.4 0M6.6 13.8c1.2-.1 2.3-.1 3.3 0" />
  </>
);

/** Instagram's camera glyph, sketched: rounded square, lens and flash dot. */
const INSTAGRAM = (
  <>
    <path d="M8.2 4.3c3.2-.3 6.4-.3 9.6 0 2.4.2 3.9 1.8 4.1 4.2.3 3.1.3 6.3 0 9.4-.2 2.4-1.7 3.9-4.1 4.1-3.2.3-6.4.3-9.6 0-2.4-.2-3.9-1.7-4.1-4.1-.3-3.1-.3-6.3 0-9.4.2-2.4 1.7-4 4.1-4.2z" />
    <path d="M13 8.8c2.5 0 4.4 2 4.4 4.4 0 2.5-1.9 4.4-4.4 4.4-2.4 0-4.4-1.9-4.4-4.4 0-2.4 2-4.4 4.4-4.4z" />
    <path d="M18.2 7.7h.1" />
  </>
);

/** YouTube's rounded screen with the play triangle, sketched. */
const YOUTUBE = (
  <>
    <path d="M4.3 8.4c.2-1.6 1.3-2.6 2.9-2.8 4.1-.4 8.4-.4 12.5 0 1.6.2 2.7 1.2 2.9 2.8.4 3.2.4 6.5 0 9.7-.2 1.6-1.3 2.6-2.9 2.8-4.1.4-8.4.4-12.5 0-1.6-.2-2.7-1.2-2.9-2.8-.4-3.2-.4-6.5 0-9.7z" />
    <path d="M11.2 10.1c2.3 1 4.4 2.1 6.4 3.2-2 1.1-4.1 2.2-6.4 3.2-.2-2.1-.2-4.3 0-6.4z" />
  </>
);

/** Threads' looped @, sketched as one line of string. */
const THREADS = (
  <>
    <path d="M20.6 9.2c-1-3.3-3.7-5.2-7.5-5.2-5.2 0-8.5 3.5-8.5 9.1 0 5.7 3.3 9.2 8.6 9.2 4 0 7.1-2.2 7.1-5.4 0-3-2.8-4.5-6.3-4.5-2.7 0-4.4 1.1-4.4 2.8 0 1.5 1.3 2.5 3 2.5 2.5 0 3.9-1.7 3.9-4.7 0-2.7-1.3-4.2-3.5-4.2-1.4 0-2.5.5-3.2 1.6" />
  </>
);

/** Pinterest's circled P, sketched, with the tail running out of the circle. */
const PINTEREST = (
  <>
    <path d="M13.1 4.1c5-.1 8.9 4 8.9 9 0 5-4 9-9.1 9-4.9 0-8.9-4.1-8.8-9.1 0-4.9 4-8.8 9-8.9z" />
    <path d="M12.3 9.6c-.6 4.3-1.4 8.6-2.7 12.7" />
    <path d="M12.2 9.3c2.7-.5 5.1.7 5.1 3.1 0 2.5-2.2 3.9-4.9 3.4" />
  </>
);

const MARK = {
  compress: (
    <path d="M19.9 19.9c1 1 2 2 3.1 3.1M23.1 20.4c-.1.9-.1 1.7 0 2.6-.9.1-1.7.1-2.6 0M28.3 28.3c-1-1-2.1-2-3.1-3.1M25 27.7c.1-.9.1-1.7 0-2.6.9-.1 1.8-.1 2.6 0" />
  ),
  plus: <path d="M24.1 19.8c-.1 2.8 0 5.5.1 8.3M19.9 24.1c2.8-.2 5.5-.2 8.3 0" />,
  scissors: (
    <>
      <path d="M22.4 22.4c2 1.5 4 3 6 4.6M22.4 25.9c2-1.6 4-3.1 6-4.6" />
      <path d="M20.6 19.6c.9 0 1.6.7 1.6 1.6 0 .9-.7 1.6-1.6 1.6-.9 0-1.6-.7-1.6-1.6 0-.9.7-1.6 1.6-1.6zM20.6 25.6c.9 0 1.6.7 1.6 1.6 0 .9-.7 1.6-1.6 1.6-.9 0-1.6-.7-1.6-1.6 0-.9.7-1.6 1.6-1.6z" />
    </>
  ),
  trash: (
    <path d="M20.4 21.3c2.4-.2 4.8-.2 7.2 0M22 21.4c.2 2.2.3 4.4.6 6.6 1 .1 2 .1 3 0 .2-2.2.4-4.4.5-6.6M22.9 19.8c.7-.1 1.4-.1 2.1 0M23.4 23.4l.2 3M24.8 23.4l-.1 3" />
  ),
  arrowUp: (
    <path d="M24.1 27.1c-.1-2.4-.1-4.8 0-7.2M21.3 22.5c.9-.9 1.9-1.9 2.8-2.9.9 1 1.9 2 2.9 2.9M20.3 26.2c0 .8 0 1.6.1 2.3 2.5.2 5 .2 7.5 0 .1-.7.1-1.5.1-2.3" />
  ),
  shuffle: (
    <path d="M20.4 21.6c1.9-2.3 5-2.5 7.1-.2M27.7 19.4c.1.8.1 1.5 0 2.3-.8 0-1.5.1-2.3 0M27.6 26.4c-1.9 2.3-5 2.5-7.1.2M20.3 28.6c-.1-.8-.1-1.5 0-2.3.8 0 1.5-.1 2.3 0" />
  ),
  bandage: (
    <>
      <path d="M19.8 26.3c2.2-2.2 4.4-4.5 6.7-6.7.9-.9 2.3-.9 3.1 0 .9.9.9 2.2 0 3.1-2.2 2.3-4.4 4.5-6.7 6.7-.9.9-2.2.9-3.1 0-.9-.9-.9-2.2 0-3.1z" />
      <path d="M23.9 23.6h.1M25.2 24.9h.1M24.5 22.3l2.9 2.9" />
    </>
  ),
  search: (
    <path d="M23 19.6c1.9-.1 3.4 1.4 3.4 3.3 0 1.9-1.5 3.4-3.4 3.4-1.9 0-3.4-1.5-3.4-3.4 0-1.9 1.5-3.3 3.4-3.3zM25.5 25.4c.9.9 1.8 1.8 2.8 2.8" />
  ),
  rotate: (
    <path d="M27.8 23.1c-.4-2.3-2-3.9-4.3-3.9-2.4 0-4.2 1.9-4.2 4.3 0 2.5 1.9 4.4 4.4 4.3 1.6 0 2.9-.8 3.7-2.1M28.2 19.6c0 1.2-.1 2.3-.3 3.5-1.1-.1-2.2-.2-3.3-.4" />
  ),
  numbers: (
    <path d="M20.4 21.3c.5-.4 1-.8 1.6-1.3.1 2.6.1 5.1 0 7.7M20.6 27.8c1-.1 2-.1 3 0M24.9 21.3c.7-1.2 2.9-1.4 3.4.1.4 1.3-1 2.6-3.5 5.9 1.3-.1 2.6-.1 3.9 0" />
  ),
  drop: (
    <>
      <path d="M24.1 19.3c1.9 2.6 3.6 4.5 3.6 6.5 0 2-1.6 3.4-3.6 3.4-2 0-3.6-1.4-3.6-3.4 0-2 1.7-3.9 3.6-6.5z" />
      <path d="M22.5 26c.1.8.6 1.4 1.4 1.6" />
    </>
  ),
  crop: <path d="M21.3 19.4c-.1 2.4-.1 4.9 0 7.3 2.4.1 4.9.1 7.3 0M19.5 21.3c2.4-.1 4.9-.1 7.3 0 .1 2.4.1 4.9 0 7.3" />,
  unlocked: (
    <path d="M20.5 23.6c2.3-.2 4.6-.2 6.9 0 .2 1.7.2 3.4 0 5-2.3.2-4.6.2-6.9 0-.2-1.6-.2-3.3 0-5zM22.2 23.5c-.1-.8-.1-1.6 0-2.4.1-1.5 1.1-2.5 2.5-2.4 1.1 0 2 .7 2.3 1.8M24 25.5v1.1" />
  ),
  locked: (
    <path d="M20.5 23.6c2.3-.2 4.6-.2 6.9 0 .2 1.7.2 3.4 0 5-2.3.2-4.6.2-6.9 0-.2-1.6-.2-3.3 0-5zM22 23.5c-.1-.7-.1-1.4 0-2.1.1-1.4.9-2.3 2-2.3s1.9.9 2 2.3c.1.7.1 1.4 0 2.1M24 25.5v1.1" />
  ),
  page: (
    <path d="M20.9 19.5c1.5-.1 3-.1 4.4 0l2 2c.1 2.2.1 4.4 0 6.6-2.1.1-4.3.1-6.4 0-.2-2.9-.2-5.8 0-8.6zM22.6 23.6c1.2-.1 2.3-.1 3.4 0M22.6 25.8c.9-.1 1.7-.1 2.4 0" />
  ),
  photo: (
    <path d="M19.8 20.6c2.8-.2 5.6-.2 8.4 0 .2 2.2.2 4.4 0 6.6-2.8.2-5.6.2-8.4 0-.2-2.2-.2-4.4 0-6.6zM20.6 26.4c.9-.9 1.7-1.8 2.6-2.6.6.5 1.1 1.1 1.7 1.6.4-.3.8-.7 1.2-1 .5.5 1 1 1.5 1.6" />
  ),
  resize: (
    <path d="M20.4 27.6c2.4-2.5 4.9-5 7.4-7.4M23.7 20.1c1.4-.1 2.8-.1 4.2 0 .1 1.4.1 2.8 0 4.2M20.2 23.7c-.1 1.4-.1 2.8 0 4.2 1.4.1 2.8.1 4.2 0" />
  ),
  swap: (
    <path d="M20 22c2.5-.2 5.1-.2 7.6 0M25.4 19.8c.8.7 1.5 1.5 2.2 2.2-.7.7-1.5 1.5-2.2 2.2M28 26c-2.5.2-5.1.2-7.6 0M22.6 28.2c-.8-.7-1.5-1.5-2.2-2.2.7-.7 1.5-1.5 2.2-2.2" />
  ),
  flip: (
    <path d="M24 19.1v1.6M24 22.3v1.6M24 25.5v1.6M24 28.5v.6M22.2 21.4c0 1.8 0 3.6.1 5.4-1-.9-2-1.8-3.1-2.7 1-.9 2-1.8 3-2.7zM25.8 21.4c0 1.8 0 3.6-.1 5.4 1-.9 2-1.8 3.1-2.7-1-.9-2-1.8-3-2.7z" />
  ),
  sparkle: (
    <path d="M24.1 18.8c.5 2.9 1.5 4.6 4.9 5.2-3.4.6-4.4 2.3-4.9 5.2-.5-2.9-1.5-4.6-4.9-5.2 3.4-.6 4.4-2.3 4.9-5.2z" />
  ),
  checker: (
    <>
      <path d="M20 20c2.7-.1 5.3-.1 8 0 .1 2.7.1 5.3 0 8-2.7.1-5.3.1-8 0-.1-2.7-.1-5.3 0-8z" />
      <path d="M20.2 20.2h3.8v3.8h-3.8zM24 24h3.8v3.8H24z" fill={MARK_STROKE} stroke="none" />
    </>
  ),
  eraser: (
    <path d="M20.3 25.2c1.7-1.7 3.5-3.5 5.2-5.2.6-.6 1.5-.6 2.1 0l1 1c.6.6.6 1.5 0 2.1-1.7 1.7-3.5 3.5-5.2 5.2-.8 0-1.6 0-2.4 0l-.7-.7c-.6-.6-.6-1.6 0-2.4zM22.8 22.7c1.1 1.1 2.2 2.2 3.3 3.3M24 28.4c1.5-.1 3-.1 4.6 0" />
  ),
  wand: (
    <path d="M20.2 28.2c2.1-2.1 4.2-4.2 6.3-6.3M26.6 18.8c.2.5.3.9.5 1.3.4.2.9.3 1.3.5-.4.2-.9.3-1.3.5-.2.4-.3.9-.5 1.3-.2-.4-.3-.9-.5-1.3-.4-.2-.9-.3-1.3-.5.4-.2.9-.3 1.3-.5.2-.4.3-.8.5-1.3zM21.5 19.6v1.8M20.6 20.5h1.8M28.6 25.6v1.4M27.9 26.3h1.4" />
  ),
  compare: (
    <path d="M24 18.9c-.1 3.4-.1 6.8 0 10.2M21.8 21.8c-.7.7-1.5 1.5-2.2 2.2.7.7 1.5 1.5 2.2 2.2M26.2 21.8c.7.7 1.5 1.5 2.2 2.2-.7.7-1.5 1.5-2.2 2.2" />
  ),
  sweep: (
    <path d="M27.9 19.6c-1.9 1.9-3.5 3.6-4.9 5.3M20.1 28.5c.4-1.7 1.1-3.1 2.4-3.9 1-.6 2-.4 2.6.3.6.7.5 1.7-.3 2.5-1.1 1.1-2.8 1.3-4.7 1.1zM20.3 20.2h.1M22.3 19.4h.1M19.6 22.3h.1" />
  ),
  download: (
    <path d="M24.1 19.4c-.1 2.7-.1 5.3 0 8M20.9 24.8c1 1 2.1 2.1 3.1 3.1 1-1 2.1-2.1 3.1-3.1" />
  ),
  loop: (
    <path d="M20.4 24.1c0-2 1.6-3.6 3.6-3.6 .9 0 1.7 0 2.6.1M25.2 19c.5.5 1 1 1.5 1.5-.5.5-1 1-1.5 1.5M27.6 23.9c0 2-1.6 3.6-3.6 3.6-.9 0-1.7 0-2.6-.1M22.8 29c-.5-.5-1-1-1.5-1.5.5-.5 1-1 1.5-1.5" />
  ),
  note: (
    <path d="M22.4 27.3c0-2.3 0-4.6.1-6.9 1.8-.4 3.5-.8 5.3-1.2 0 2.1 0 4.3-.1 6.4M21.3 26c.7 0 1.3.6 1.3 1.3 0 .7-.6 1.3-1.3 1.3-.7 0-1.3-.6-1.3-1.3 0-.7.6-1.3 1.3-1.3zM26.6 24.3c.7 0 1.3.6 1.3 1.3 0 .7-.6 1.3-1.3 1.3-.7 0-1.3-.6-1.3-1.3 0-.7.6-1.3 1.3-1.3z" />
  ),
  rewind: (
    <path d="M23.6 20.6c0 2.3 0 4.5.1 6.8-1.4-1.1-2.7-2.3-4-3.4 1.3-1.1 2.6-2.3 3.9-3.4zM28.4 20.6c0 2.3 0 4.5.1 6.8-1.4-1.1-2.7-2.3-4-3.4 1.3-1.1 2.6-2.3 3.9-3.4z" />
  ),
  gauge: (
    <path d="M19.7 26.7c-.5-2.6.9-5.3 3.4-6.1 2.6-.9 5.4.5 6.1 3 .3 1 .2 2.1-.1 3.1M24 26c.7-1 1.4-2 2.2-3M24.1 26.5h.1" />
  ),
  split: (
    <path d="M24 18.9v1.6M24 22.3v1.6M24 25.5v1.6M24 28.6v.6M19.7 24.1c.5-1.3.9-2.4 1.2-3.1.4 1.2.7 2.2 1 3.1M28.3 24c-.4 1.3-.8 2.3-1.2 3.1-.4-1.1-.7-2.1-1-3.1" />
  ),
  volume: (
    <path d="M19.8 22.6c.8-.1 1.6-.1 2.4 0 .9-.9 1.9-1.8 2.9-2.6.2 2.7.2 5.4 0 8.1-1-.8-2-1.7-2.9-2.6-.8.1-1.6.1-2.4 0-.1-1-.1-1.9 0-2.9zM26.7 22.2c.8 1.1.8 2.6 0 3.7M28.4 20.5c1.6 2 1.6 5.1 0 7.1" />
  ),
  fade: (
    <path d="M19.7 28.2c2.2-.3 2.9-7.6 4.3-8.6 1.5 1 2.2 8.3 4.4 8.6M19.6 28.3c2.9.1 5.9.1 8.9 0" />
  ),
  mix: (
    <path d="M19.6 22.5c1.4-1.9 2.8-1.9 4.2 0 1.4 1.9 2.8 1.9 4.4 0M19.6 26.4c1.4-1.9 2.8-1.9 4.2 0 1.4 1.9 2.8 1.9 4.4 0" />
  ),
  eye: (
    <path d="M19.6 24c1.3-2.2 2.8-3.3 4.4-3.3 1.6 0 3.1 1.1 4.4 3.3-1.3 2.2-2.8 3.3-4.4 3.3-1.6 0-3.1-1.1-4.4-3.3zM24 22.8c.7 0 1.2.5 1.2 1.2 0 .7-.5 1.2-1.2 1.2-.7 0-1.2-.5-1.2-1.2 0-.7.5-1.2 1.2-1.2z" />
  ),
  slides: (
    <path d="M19.8 20.2c2.8-.1 5.6-.1 8.4 0 .1 1.9.1 3.8 0 5.7-2.8.1-5.6.1-8.4 0-.1-1.9-.1-3.8 0-5.7zM24 26v2.2M22.2 28.6c.6-.5 1.2-1.1 1.8-1.6.6.5 1.2 1.1 1.8 1.6M21.8 24.4v-1.2M23.6 24.4v-2.4M25.4 24.4v-1.8" />
  ),
  press: (
    <path d="M20 27.8c2.7-.1 5.3-.1 8 0M20.4 25.5c2.4-.1 4.8-.1 7.2 0M24 19.1c-.1 1.4-.1 2.8 0 4.2M22.3 21.6c.6.6 1.1 1.1 1.7 1.7.6-.6 1.1-1.1 1.7-1.7" />
  ),
  zipper: (
    <path d="M24 19.3c-.1 2.4-.1 4.7 0 7.1M22.7 20.4h2.6M22.7 22.4h2.6M22.7 24.4h2.6M22.9 26.3c.8-.1 1.6-.1 2.3 0 .1.9.1 1.7 0 2.6-.8.1-1.6.1-2.3 0-.1-.9-.1-1.7 0-2.6z" />
  ),
  pen: (
    <path d="M20.2 28c.3-1.2.6-2.3 1-3.4 2-2 4-4 6-5.9.5-.5 1.2-.5 1.6 0 .4.4.4 1.1 0 1.6-2 2-4 4-5.9 6-1.1.4-2.2.7-3.4 1zM25.9 20.7c.5.5 1.1 1.1 1.6 1.6" />
  ),
  tick: (
    <path d="M19.9 20.3c1.8-.1 3.5-.1 5.3 0 .1 1.8.1 3.5 0 5.3-1.8.1-3.5.1-5.3 0-.1-1.8-.1-3.5 0-5.3zM21.2 23c.5.5 1 1 1.4 1.5 1-1.4 2.2-2.8 3.4-4.1M26.9 22.2h1.5M26.9 25h1.5M20.2 28.2c2.7-.1 5.4-.1 8.1 0" />
  ),
  redact: (
    <>
      <path d="M19.8 20.4c2.8-.1 5.6-.1 8.4 0 .1.8.1 1.5 0 2.3-2.8.1-5.6.1-8.4 0-.1-.8-.1-1.5 0-2.3zM19.8 25.2c1.9-.1 3.8-.1 5.6 0 .1.8.1 1.5 0 2.3-1.9.1-3.8.1-5.6 0-.1-.8-.1-1.5 0-2.3z" fill={MARK_STROKE} />
      <path d="M26.7 26.4h1.6" />
    </>
  ),
  code: (
    <path d="M21.8 21c-.8 1-1.6 2-2.3 3 .7 1 1.5 2 2.3 3M26.2 21c.8 1 1.6 2 2.3 3-.7 1-1.5 2-2.3 3M24.8 20.2c-.5 2.6-1 5.1-1.6 7.6" />
  ),
  book: (
    <path d="M24 21.1c-1.3-.9-2.8-1.2-4.4-1.1.1 2.4.1 4.8 0 7.2 1.6-.1 3.1.2 4.4 1.1 1.3-.9 2.8-1.2 4.4-1.1-.1-2.4-.1-4.8 0-7.2-1.6-.1-3.1.2-4.4 1.1zM24 21.1c0 2.4 0 4.8 0 7.1" />
  ),
  link: (
    <path d="M23.1 21.4c.3-.3.7-.7 1-1 1-1 2.6-1 3.6 0s1 2.6 0 3.6c-.3.3-.7.7-1 1M24.9 26.6c-.3.3-.7.7-1 1-1 1-2.6 1-3.6 0s-1-2.6 0-3.6c.3-.3.7-.7 1-1M22.4 25.6c1.1-1.1 2.1-2.1 3.2-3.2" />
  ),
} as const;

function withSticker(base: ReactNode, mark: ReactNode): ReactNode {
  return (
    <>
      <g fill={PAPER_FILL} transform="translate(0.6 0.4) scale(0.9)">{base}</g>
      {/* The badge is drawn larger than the object's corner, so what the tool does reads first. */}
      <g transform="translate(23 23) scale(1.22) translate(-24.2 -23.9)">
        {STICKER}
        <g stroke={MARK_STROKE}>{mark}</g>
      </g>
    </>
  );
}

function centred(outline: string, art: ReactNode): ReactNode {
  return (
    <g transform="translate(3.2 3.6)">
      <g transform="translate(1.6 1.8)">
        <Patch d={outline} />
      </g>
      <g fill={PAPER_FILL}>{art}</g>
    </g>
  );
}

/** One doodle per tool slug. */
export const DOODLES: Record<string, DoodleIcon> = {
  "merge-pdf": doodle("merge-pdf", withSticker(PAGES, MARK.plus)),
  "split-pdf": doodle("split-pdf", withSticker(PAGE, MARK.scissors)),
  "remove-pages": doodle("remove-pages", withSticker(PAGE, MARK.trash)),
  "extract-pages": doodle("extract-pages", withSticker(PAGE, MARK.arrowUp)),
  "organize-pdf": doodle("organize-pdf", withSticker(PAGES, MARK.shuffle)),
  "compress-pdf": doodle("compress-pdf", withSticker(PAGE, MARK.compress)),
  "repair-pdf": doodle("repair-pdf", withSticker(PAGE, MARK.bandage)),
  "ocr-pdf": doodle("ocr-pdf", withSticker(PAGE, MARK.search)),
  "resize-image": doodle("resize-image", withSticker(PICTURE, MARK.resize)),
  "compress-image": doodle("compress-image", withSticker(PICTURE, MARK.compress)),
  "convert-image": doodle("convert-image", withSticker(PICTURE, MARK.swap)),
  "crop-image": doodle("crop-image", withSticker(PICTURE, MARK.crop)),
  "rotate-flip-image": doodle("rotate-flip-image", withSticker(PICTURE, MARK.flip)),
  "upscale-image": doodle("upscale-image", withSticker(PICTURE, MARK.sparkle)),
  "remove-background": doodle("remove-background", withSticker(PICTURE, MARK.checker)),
  "remove-watermark": doodle("remove-watermark", withSticker(PICTURE, MARK.eraser)),
  "auto-enhance": doodle("auto-enhance", withSticker(PICTURE, MARK.wand)),
  "compare-images": doodle("compare-images", withSticker(PICTURE, MARK.compare)),
  "denoise-image": doodle("denoise-image", withSticker(PICTURE, MARK.sweep)),
  "jpg-to-pdf": doodle("jpg-to-pdf", withSticker(PICTURE, MARK.page)),
  "pdf-to-jpg": doodle("pdf-to-jpg", withSticker(PAGE, MARK.photo)),
  "rotate-pdf": doodle("rotate-pdf", withSticker(PAGE, MARK.rotate)),
  "page-numbers": doodle("page-numbers", withSticker(PAGE, MARK.numbers)),
  "watermark-pdf": doodle("watermark-pdf", withSticker(PAGE, MARK.drop)),
  "crop-pdf": doodle("crop-pdf", withSticker(PAGE, MARK.crop)),
  "unlock-pdf": doodle("unlock-pdf", withSticker(PAGE, MARK.unlocked)),
  "protect-pdf": doodle("protect-pdf", withSticker(PAGE, MARK.locked)),
  "youtube-download": doodle("youtube-download", withSticker(YOUTUBE, MARK.download)),
  "youtube-mp3": doodle("youtube-mp3", withSticker(YOUTUBE, MARK.note)),
  "pinterest-download": doodle("pinterest-download", withSticker(PINTEREST, MARK.download)),
  "instagram-reels-download": doodle("instagram-reels-download", withSticker(INSTAGRAM, MARK.download)),
  "instagram-post-download": doodle("instagram-post-download", withSticker(INSTAGRAM, MARK.photo)),
  "instagram-story-download": doodle("instagram-story-download", withSticker(INSTAGRAM, MARK.eye)),
  "threads-download": doodle("threads-download", withSticker(THREADS, MARK.download)),
  "video-to-gif": doodle("video-to-gif", withSticker(FILM, MARK.loop)),
  "trim-video": doodle("trim-video", withSticker(FILM, MARK.scissors)),
  "compress-video": doodle("compress-video", withSticker(FILM, MARK.compress)),
  "convert-video": doodle("convert-video", withSticker(FILM, MARK.swap)),
  "extract-audio": doodle("extract-audio", withSticker(FILM, MARK.note)),
  "merge-video": doodle("merge-video", withSticker(FILM, MARK.plus)),
  "rotate-video": doodle("rotate-video", withSticker(FILM, MARK.rotate)),
  "crop-video": doodle("crop-video", withSticker(FILM, MARK.crop)),
  "reverse-video": doodle("reverse-video", withSticker(FILM, MARK.rewind)),
  "speed-video": doodle("speed-video", withSticker(FILM, MARK.gauge)),
  "cut-audio": doodle("cut-audio", withSticker(SOUND, MARK.scissors)),
  "split-audio": doodle("split-audio", withSticker(SOUND, MARK.split)),
  "merge-audio": doodle("merge-audio", withSticker(SOUND, MARK.plus)),
  "audio-volume": doodle("audio-volume", withSticker(SOUND, MARK.volume)),
  "fade-audio": doodle("fade-audio", withSticker(SOUND, MARK.fade)),
  "audio-speed": doodle("audio-speed", withSticker(SOUND, MARK.gauge)),
  "images-to-video": doodle("images-to-video", withSticker(PICTURE, MARK.note)),
  "replace-video-audio": doodle("replace-video-audio", withSticker(FILM, MARK.volume)),
  "add-audio-to-video": doodle("add-audio-to-video", withSticker(FILM, MARK.mix)),
  "folder-to-zip": doodle("folder-to-zip", withSticker(FOLDER, MARK.zipper)),
  "files-to-zip": doodle("files-to-zip", withSticker(PAGES, MARK.zipper)),
  "txt-to-pdf": doodle("txt-to-pdf", withSticker(TEXT_FILE, MARK.page)),
  "csv-to-pdf": doodle("csv-to-pdf", withSticker(SHEET, MARK.page)),
  "zip-to-pdf": doodle("zip-to-pdf", withSticker(ZIP_FILE, MARK.page)),
  "pdf-to-ppt": doodle("pdf-to-ppt", withSticker(PAGE, MARK.slides)),
  "flatten-pdf": doodle("flatten-pdf", withSticker(PAGE, MARK.press)),
  "pdf-reader": doodle("pdf-reader", withSticker(PAGE, MARK.eye)),
  "sign-pdf": doodle("sign-pdf", withSticker(PAGE, MARK.pen)),
  "pdf-form-filler": doodle("pdf-form-filler", withSticker(PAGE, MARK.tick)),
  "redact-pdf": doodle("redact-pdf", withSticker(PAGE, MARK.redact)),
  "share-pdf": doodle("share-pdf", withSticker(PAGE, MARK.link)),
  "html-to-pdf": doodle("html-to-pdf", withSticker(TEXT_FILE, MARK.code)),
  "epub-to-pdf": doodle("epub-to-pdf", withSticker(PAGES, MARK.book)),
};

/** A speech bubble with a heart in it, for the social tools. */
const BUBBLE_OUTLINE =
  "M3.4 4.4c6.1-.4 12.3-.4 18.4 0 .4 4.4.4 8.9 0 13.3-3.6.3-7.3.3-10.9.2l-5 4.1.6-4.2c-1 0-2.1-.1-3.1-.1-.4-4.4-.4-8.9 0-13.3z";
const BUBBLE = (
  <>
    <path d={BUBBLE_OUTLINE} />
    <path d="M12.6 8.9c1-1.7 4.1-1.5 4.2.8.1 2.2-2.5 3.9-4.2 5.2-1.8-1.3-4.3-3.1-4.2-5.2.1-2.3 3.2-2.5 4.2-.8z" />
  </>
);

/** The hubs: the bare object, bigger, printed over a red ink offset. */
export const HUB_DOODLES = {
  pdf: doodle("pdf", centred(PAGE_OUTLINE, PAGE)),
  image: doodle("image", centred(PICTURE_OUTLINE, PICTURE)),
  video: doodle("video", centred(FILM_OUTLINE, FILM)),
  audio: doodle("audio", centred(SOUND_OUTLINE, SOUND)),
  files: doodle("files", centred(FOLDER_OUTLINE, FOLDER)),
  social: doodle("social", centred(BUBBLE_OUTLINE, BUBBLE)),
} as const;

export const UploadDoodle = doodle(
  "upload",
  <>
    <path
      d="M9.5 24.6c-3.4.2-6-1.9-6-4.9 0-2.7 2.2-4.8 4.9-4.8.6-3.7 3.6-6.4 7.3-6.4 3.4 0 6.2 2.2 7.1 5.3 3.2-.2 5.8 2.2 5.8 5.3 0 3.1-2.5 5.4-5.7 5.5"
      fill={PATCH_FILL}
      stroke="none"
      transform="translate(1.4 1.6)"
    />
    <path d="M9.5 24.6c-3.4.2-6-1.9-6-4.9 0-2.7 2.2-4.8 4.9-4.8.6-3.7 3.6-6.4 7.3-6.4 3.4 0 6.2 2.2 7.1 5.3 3.2-.2 5.8 2.2 5.8 5.3 0 3.1-2.5 5.4-5.7 5.5" />
    <path d="M16 27.8c-.1-3.9-.1-7.8 0-11.7M12.6 19.4c1.1-1.1 2.3-2.2 3.4-3.3 1.1 1.1 2.3 2.2 3.4 3.3" />
  </>,
);

export const DoneDoodle = doodle(
  "done",
  <>
    <path
      d="M16 4.6c6.4-.2 11.6 4.9 11.5 11.4-.1 6.4-5.2 11.5-11.6 11.4C9.6 27.3 4.5 22.2 4.6 15.8 4.7 9.6 9.8 4.7 16 4.6z"
      fill={PATCH_FILL}
      stroke="none"
      transform="translate(1.5 1.5)"
    />
    <path d="M16 4.6c6.4-.2 11.6 4.9 11.5 11.4-.1 6.4-5.2 11.5-11.6 11.4C9.6 27.3 4.5 22.2 4.6 15.8 4.7 9.6 9.8 4.7 16 4.6z" />
    <path d="M10.2 16.4c1.8 1.6 3.3 3.2 4.6 5 2.4-4.2 4.9-7.4 7.8-10.2" />
  </>,
);

export const SignInDoodle = doodle(
  "sign-in",
  <>
    <Patch d="M18.4 5.2c2.6-.2 5.3-.2 7.9 0 .3 7.2.3 14.4 0 21.6-2.6.2-5.3.2-7.9 0-.2-7.2-.2-14.4 0-21.6z" />
    <path d="M17.2 4.4c2.9-.2 5.9-.2 8.8 0 .3 7.7.3 15.4 0 23.1-2.9.2-5.9.2-8.8 0" />
    <path d="M4.6 16.1c4.2-.2 8.4-.2 12.6 0M13.4 12.1c1.3 1.3 2.6 2.7 3.9 4-1.3 1.3-2.6 2.6-3.9 4" />
  </>,
);
