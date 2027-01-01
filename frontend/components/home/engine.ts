import type { Mode, ModeId } from "@/lib/homeModes";

import type { Scene, StoryState } from "./scene";

const CHAPTERS = 7;
/** Which bars each digit of the clock lights. */
const SEGMENTS = ["abcdef", "bc", "abged", "abgcd", "fgbc", "afgcd", "afgedc", "abc", "abcdefg", "abcdfg"];
const clamp = (x: number) => Math.min(1, Math.max(0, x));

function ramp(from: number, to: number, x: number): number {
  const t = clamp((x - from) / (to - from));
  return t * t * (3 - 2 * t);
}

function mix(from: string, to: string, t: number): string {
  const channel = (hex: string, at: number) => parseInt(hex.slice(at, at + 2), 16);
  return `rgb(${[1, 3, 5].map((at) => Math.round(channel(from, at) * (1 - t) + channel(to, at) * t)).join(" ")})`;
}

/** The background for a place in the story: ink, paper while the file is worked on, dark for the recording and the end. */
function groundAt({ ink, paper, deep }: Mode, p: number): string {
  const turns: [number, string, string][] = [
    [0.42, ink, paper],
    [3.42, paper, deep],
    [4.42, deep, paper],
    [5.42, paper, deep],
  ];
  const turn = turns.findLast(([from]) => p >= from);
  return turn ? mix(turn[1], turn[2], ramp(turn[0], turn[0] + 0.16, p)) : ink;
}

/**
 * Turns scrolling into the story: fades the chapters, colours the page and runs the
 * 15-minute clock. It writes styles straight to the DOM, so scrolling never re-renders React.
 */
export class StoryEngine {
  readonly story: StoryState;
  private readonly part: <T extends HTMLElement>(name: string) => T;
  private readonly chapters: HTMLElement[];
  private readonly still = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly listeners = new AbortController();
  private readonly resized: ResizeObserver;
  private scene: Scene | null = null;
  private wipe: Animation | null = null;
  private unit = 1;
  private shownTime = -1;

  constructor(
    private readonly root: HTMLElement,
    private readonly modes: Record<string, Mode>,
    mode: ModeId,
  ) {
    this.part = (name) => root.querySelector(`[data-part="${name}"]`)!;
    this.chapters = [...root.querySelectorAll<HTMLElement>("[data-chapter]")];
    this.story = { mode, p: 0 };

    const { signal } = this.listeners;
    window.addEventListener("scroll", this.follow, { passive: true, signal });
    this.resized = new ResizeObserver(() => {
      this.placeThumb();
      this.follow();
    });
    this.resized.observe(this.part("stage"));
    this.resized.observe(this.part("pen"));
    this.paint();
    this.follow();
  }

  get reducedMotion(): boolean {
    return this.still.matches;
  }

  attach(scene: Scene): void {
    this.scene = scene;
    this.root.classList.add("is-3d");
  }

  /** Without WebGL the chapters become an ordinary page of text. */
  giveUp(): void {
    this.root.classList.add("is-flat");
    for (const chapter of this.chapters) chapter.removeAttribute("style");
  }

  /** Flood the screen with the new ink from the button that was pressed. */
  switchTo(mode: ModeId, from: HTMLElement): void {
    if (mode === this.story.mode) return;
    const { p } = this.story;
    this.wipe?.cancel();
    this.story.mode = mode;

    const inky = p < 0.5 || (p > 3.5 && p < 4.5) || (p > 5.5 && p < 6.6);
    if (inky && !this.still.matches && !this.root.classList.contains("is-flat")) {
      const button = from.getBoundingClientRect();
      const stage = this.part("stage").getBoundingClientRect();
      const at = `${button.left - stage.left + button.width / 2}px ${button.top - stage.top + button.height / 2}px`;
      const flood = this.part("wipe");
      flood.style.background = groundAt(this.modes[mode], p);
      const wipe = flood.animate([{ clipPath: `circle(0 at ${at})` }, { clipPath: `circle(150% at ${at})` }], {
        duration: 850,
        easing: "cubic-bezier(.5,0,.2,1)",
      });
      this.wipe = wipe;
      const settle = () => {
        if (this.wipe !== wipe) return;
        this.wipe = null;
        this.follow();
      };
      wipe.onfinish = settle;
      wipe.oncancel = settle;
    }
    this.paint();
    this.follow();
    this.scene?.update(true);
  }

  /** Slide the coloured pill under the chosen button. */
  placeThumb = (): void => {
    const pen = this.part("pen");
    const button = pen.querySelector<HTMLElement>('[aria-checked="true"]');
    const thumb = this.part("thumb");
    if (!button) return;
    thumb.style.width = `${button.offsetWidth}px`;
    thumb.style.transform = `translateX(${button.offsetLeft}px)`;
  };

  dispose(): void {
    this.listeners.abort();
    this.resized.disconnect();
    this.wipe?.cancel();
    this.scene?.dispose();
    for (const name of ["--hs-ink", "--hs-on", "--hs-link", "--hs-deep"]) document.documentElement.style.removeProperty(name);
  }

  /** The ink also colours the sections below and the footer, so it lives on the root element. */
  private paint(): void {
    const { ink, on, link, deep } = this.modes[this.story.mode];
    const { style } = document.documentElement;
    style.setProperty("--hs-ink", ink);
    style.setProperty("--hs-on", on);
    style.setProperty("--hs-link", link);
    style.setProperty("--hs-deep", deep);
  }

  private follow = (): void => {
    const box = this.root.getBoundingClientRect();
    const stageHeight = this.part("stage").offsetHeight;
    this.unit = Math.max(1, (box.height - stageHeight) / (CHAPTERS - 0.3));
    const p = Math.max(0, -box.top / this.unit);
    this.story.p = p;

    if (!this.root.classList.contains("is-flat")) {
      const travel = window.innerWidth > 820 ? 70 : 24;
      this.chapters.forEach((chapter, index) => {
        const away = p - index;
        const last = index === CHAPTERS - 1 && away > 0;
        const shown = last ? 1 : 1 - ramp(0.33, 0.44, Math.abs(away));
        chapter.style.opacity = String(shown);
        chapter.style.visibility = shown < 0.02 ? "hidden" : "visible";
        chapter.style.transform = this.still.matches ? "" : `translateY(${(-away * travel).toFixed(1)}px)`;
      });
      if (!this.wipe) this.part("ground").style.background = groundAt(this.modes[this.story.mode], p);
    }

    this.part("mini").classList.toggle("is-shown", p > 0.4 && box.bottom > stageHeight * 0.7);
    this.showTime(Math.round((1 - clamp((p - 5.75) / 0.85)) * 15 * 60));
    this.scene?.update(false);
  };

  /** Light the digital clock: minutes and seconds left. */
  private showTime(seconds: number): void {
    if (seconds === this.shownTime) return;
    this.shownTime = seconds;
    const clock = this.part("clock");
    const text = `${String(Math.floor(seconds / 60)).padStart(2, "0")}${String(seconds % 60).padStart(2, "0")}`;
    clock.querySelectorAll("[data-digit]").forEach((digit, index) => {
      const lit = SEGMENTS[Number(text[index])];
      digit.querySelectorAll("path").forEach((bar, at) => bar.classList.toggle("is-lit", lit.includes("abcdefg"[at])));
    });
    clock.setAttribute("aria-label", seconds ? `${Math.ceil(seconds / 60)} minutes left` : "No time left");
    this.part("minute").textContent = seconds ? "until it is deleted" : "Deleted";
  }
}
