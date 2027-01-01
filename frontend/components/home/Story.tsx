"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent, RefObject } from "react";

import { toolForLink } from "@/lib/homeMatch";
import { CHECKED, GONE, HOME_MODES } from "@/lib/homeModes";
import type { ModeId } from "@/lib/homeModes";
import { PUBLIC_TOOLS } from "@/lib/tools";

import { StoryEngine } from "./engine";
import type { Scene } from "./scene";
import "./home.css";

type Choose = (mode: ModeId, from: HTMLElement) => void;

/** One choice out of the modes. It is drawn twice: as the pen on the first screen and as the small bar later on. */
function ModeSwitch({
  mode,
  choose,
  part,
  className,
  labelledBy,
}: {
  mode: ModeId;
  choose: Choose;
  part: "pen" | "mini";
  className: string;
  labelledBy: string;
}) {
  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const next = (index + step + HOME_MODES.length) % HOME_MODES.length;
    const button = event.currentTarget.parentElement!.querySelectorAll<HTMLButtonElement>("button")[next];
    choose(HOME_MODES[next].id, button);
    button.focus();
  }

  return (
    <div className={className} data-part={part} role="radiogroup" aria-labelledby={labelledBy}>
      {part === "pen" && <i data-part="thumb" aria-hidden />}
      {HOME_MODES.map(({ id, name, ink }, index) => (
        <button
          key={id}
          type="button"
          role="radio"
          aria-checked={id === mode}
          tabIndex={id === mode ? 0 : -1}
          style={{ "--c": ink } as React.CSSProperties}
          onClick={(event) => choose(id, event.currentTarget)}
          onKeyDown={(event) => onKeyDown(event, index)}
        >
          <span>{name}</span>
        </button>
      ))}
    </div>
  );
}

/** The seven bars of a digital clock digit, in the order a to g: top, right, right, bottom, left, left, middle. */
const BARS = [
  "M12 4h32l6 6-6 6H12l-6-6z",
  "M52 12l6 6v24l-6 6-6-6V18z",
  "M52 52l6 6v24l-6 6-6-6V58z",
  "M12 84h32l6 6-6 6H12l-6-6z",
  "M4 52l6 6v24l-6 6-6-6V58z",
  "M4 12l6 6v24l-6 6-6-6V18z",
  "M12 44h32l6 6-6 6H12l-6-6z",
];

function Digit() {
  return (
    <svg viewBox="-3 0 64 100" data-digit>
      {BARS.map((bar) => (
        <path key={bar} d={bar} />
      ))}
    </svg>
  );
}

/** Time left before the file is deleted. The story engine lights the bars while the page scrolls. */
function Clock() {
  return (
    <div className="hs-clock">
      <div className="hs-digits" data-part="clock" role="img" aria-label="15 minutes left">
        <Digit />
        <Digit />
        <i aria-hidden />
        <Digit />
        <Digit />
      </div>
      <p data-part="minute">until it is deleted</p>
    </div>
  );
}

/** Paste a link, get the tool that saves it. Nothing is fetched here. */
function LinkFinder() {
  const [found, setFound] = useState<string | null | undefined>();
  const tool = PUBLIC_TOOLS.find((entry) => entry.slug === found);

  return (
    <>
      <form
        className="hs-linkbox"
        onSubmit={(event) => {
          event.preventDefault();
          setFound(toolForLink(String(new FormData(event.currentTarget).get("link"))));
        }}
      >
        <input name="link" inputMode="url" aria-label="Link to a post" placeholder="Paste a Reel, pin or Threads link" />
        <button className="hs-btn hs-light">Find</button>
      </form>
      <p className="hs-found" role="status">
        {tool && (
          <>
            That one goes in
            <Link href={`/${tool.slug}`} className="hs-btn hs-light">
              {tool.title}
            </Link>
          </>
        )}
        {found !== undefined && !tool && "That link is not one we can save. Try a Reel, a post, a pin or a Threads video."}
      </p>
    </>
  );
}

function useStory(root: RefObject<HTMLElement | null>, onBlocked: () => void) {
  const engine = useRef<StoryEngine | null>(null);
  const scene = useRef<Scene | null>(null);

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const modes = Object.fromEntries(HOME_MODES.map((entry) => [entry.id, entry]));
    const current = new StoryEngine(element, modes, HOME_MODES[0].id);
    engine.current = current;
    let left = false;

    async function draw(at: HTMLElement) {
      const font = (selector: string) => getComputedStyle(at.querySelector(selector)!).fontFamily;
      const fonts = { head: font("h1"), body: font("p") };
      try {
        // three.js is loaded here, after the words are on screen, and on no other page.
        const [{ createScene }] = await Promise.all([
          import("./scene"),
          document.fonts.load(`800 40px ${fonts.head}`).catch(() => []),
        ]);
        if (left) return;
        const made = await createScene({
          stage: at.querySelector<HTMLElement>('[data-part="stage"]')!,
          holderElement: at.querySelector<HTMLElement>('[data-part="canvas"]')!,
          story: current.story,
          modes,
          fonts,
          onBlocked,
        });
        if (left) return made.dispose();
        scene.current = made;
        current.attach(made);
        if (current.reducedMotion) onBlocked();
      } catch (error) {
        console.warn("The 3D story could not start, so the page shows its text.", error);
        if (!left) current.giveUp();
      }
    }
    void draw(element);

    return () => {
      left = true;
      current.dispose();
      engine.current = null;
      scene.current = null;
    };
  }, [root, onBlocked]);

  return { engine, scene };
}

/** The homepage story: one file, followed from the first messy version until it is checked and deleted. */
export default function Story() {
  const root = useRef<HTMLElement>(null);
  const [mode, setMode] = useState<ModeId>(HOME_MODES[0].id);
  const [paused, setPaused] = useState(false);
  const onBlocked = useMemo(() => () => setPaused(true), []);
  const { engine, scene } = useStory(root, onBlocked);

  const current = HOME_MODES.find((entry) => entry.id === mode) ?? HOME_MODES[0];
  const [hero, ...work] = current.chapters;
  const app = work.pop()!;

  useLayoutEffect(() => engine.current?.placeThumb(), [engine, mode]);

  function choose(next: ModeId, from: HTMLElement) {
    engine.current?.switchTo(next, from);
    setMode(next);
  }

  function togglePlay() {
    scene.current?.setPaused(!paused);
    setPaused(!paused);
  }

  return (
    <section ref={root} className="hs-story" aria-label="What happens to your file">
      <div className="hs-stage" data-part="stage">
        <div className="hs-layer hs-ground" data-part="ground" />
        <div className="hs-layer hs-wipe" data-part="wipe" />
        <div className="hs-layer hs-canvas" data-part="canvas" aria-hidden />

        <div className="hs-chapter" data-chapter="0">
          <p className="hs-ask" id="hs-ask">
            Choose your mode
          </p>
          <ModeSwitch mode={mode} choose={choose} part="pen" className="hs-pen" labelledBy="hs-ask" />
          <h1>
            {hero.title}
            <span>{current.kicker}</span>
          </h1>
          <p>{hero.text}</p>
          <Link href={current.hub.href} className="hs-btn hs-light">
            {current.hub.label}
          </Link>
          <p className="hs-hint">Scroll to follow the file.</p>
        </div>

        {work.map(({ title, text, link }, index) => (
          <div key={index} className="hs-chapter hs-on-paper" data-chapter={index + 1}>
            <h2>{title}</h2>
            <p>{text}</p>
            {link && (
              <Link href={link.href} className="hs-btn">
                {link.label}
              </Link>
            )}
          </div>
        ))}

        <div className="hs-chapter" data-chapter="4">
          <h2>{app.title}</h2>
          <p>{app.text}</p>
          {mode === "social" ? (
            <LinkFinder />
          ) : (
            <button type="button" className="hs-btn hs-light hs-play" onClick={togglePlay}>
              {paused ? "Play demo" : "Pause demo"}
            </button>
          )}
        </div>

        <div className="hs-chapter hs-on-paper hs-right" data-chapter="5">
          <h2>{CHECKED.title}</h2>
          <p>{CHECKED.text}</p>
        </div>

        <div className="hs-chapter" data-chapter="6">
          <h2>{GONE.title}</h2>
          <p>{GONE.text}</p>
          <Clock />
        </div>
      </div>
      <ModeSwitch mode={mode} choose={choose} part="mini" className="hs-mini" labelledBy="hs-ask" />
    </section>
  );
}
