import type { Mode, ModeId } from "@/lib/homeModes";

/** Where the reader is: `p` is the chapter number plus how far through it they have scrolled. */
export type StoryState = { mode: ModeId; p: number };

export type Scene = {
  update(modeChanged: boolean): void;
  setPaused(paused: boolean): void;
  dispose(): void;
};

export function createScene(options: {
  stage: HTMLElement;
  holderElement: HTMLElement;
  story: StoryState;
  modes: Partial<Record<ModeId, Mode>>;
  /** CSS font stacks, for the words drawn on the file itself. */
  fonts: { head: string; body: string };
  /** The browser refused to play a recording on its own. */
  onBlocked: () => void;
}): Promise<Scene>;
