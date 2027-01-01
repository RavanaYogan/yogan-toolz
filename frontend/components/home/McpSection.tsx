"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { ReactNode } from "react";

import Ribbons from "@/components/Ribbons";

import "./mcp.css";

const GUIDE = "https://github.com/RavanaYogan/yogan-toolz-mcp#readme";
const PACKAGE = "https://pypi.org/project/yogan-toolz-mcp/";

const INSTALL = {
  windows: "winget install astral-sh.uv",
  other: "curl -LsSf https://astral.sh/uv/install.sh | sh",
};
const CHECK = "uvx yogan-toolz-mcp --version";
const SETTINGS = `{
  "mcpServers": {
    "yogan-toolz": {
      "command": "uvx",
      "args": ["yogan-toolz-mcp"]
    }
  }
}`;
const ASK = "Merge my two PDFs, turn boat.mp4 into a GIF and shrink mug.jpg.";
const WORK = [
  ["merge_pdfs", "pack.pdf, 5 pages"],
  ["video_to_gif", "boat.gif, 89 frames"],
  ["compress_image", "65% smaller"],
];
const MORE = [
  "Convert report.pdf to JPG images, one per page.",
  "Remove the background from logo.png.",
  "Cut the first 30 seconds out of this song and fade it out.",
];

/** A piece of text and when it is written, in milliseconds from the start. */
type Line = { text: string; at: number; rate: number };

/** Writes the whole screen down in order, so every line starts when the one before it is finished. */
function makeScript(install: string) {
  let clock = 250;
  const line = (text: string, rate: number, rest: number): Line => {
    const at = clock;
    clock += text.length * rate + rest;
    return { text, at, rate };
  };
  return {
    install: line(install, 26, 450),
    check: line(CHECK, 26, 500),
    version: line("yogan-toolz-mcp 0.2.0", 0, 450),
    settings: SETTINGS.split("\n").map((text) => line(text, 13, 60)),
    ask: line(ASK, 24, 450),
    work: WORK.map(([tool]) => line(tool, 0, 750)),
    done: line("Done. All three files are in your folder.", 0, 500),
    more: MORE.map((text) => line(text, 12, 120)),
    written: clock,
    // A phone shows one half at a time: time to read the second before it goes back to the commands
    end: clock + 2600,
  };
}

const SCRIPTS = { windows: makeScript(INSTALL.windows), other: makeScript(INSTALL.other) };

const never = () => () => {};
const onWindows = () => /Windows/.test(navigator.userAgent);

/** Text that is being written. What is still to come keeps its place, so nothing moves. */
function Written({ line, now }: { line: Line; now: number }) {
  if (now >= line.at + line.text.length * line.rate) return <>{line.text}</>;
  const shown = Math.max(0, Math.floor((now - line.at) / line.rate));
  return (
    <>
      {line.text.slice(0, shown)}
      {now >= line.at && <i className="mcp-caret" />}
      <span className="mcp-later">{line.text.slice(shown)}</span>
    </>
  );
}

/** One thing to copy: what it is, the button, and the text itself. */
function Snippet({
  label,
  name,
  text,
  extra,
  small = false,
  children,
}: {
  label?: ReactNode;
  /** What the button copies, for screen readers. */
  name: string;
  text: string;
  extra?: ReactNode;
  small?: boolean;
  children: ReactNode;
}) {
  const code = useRef<HTMLPreElement>(null);
  const [note, setNote] = useState("");

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(""), 1800);
    return () => clearTimeout(timer);
  }, [note]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setNote("Copied");
    } catch {
      // No clipboard here: leave it selected, ready for the keyboard.
      if (code.current) getSelection()?.selectAllChildren(code.current);
      setNote("Selected");
    }
  }

  const Icon = note ? Check : Copy;
  return (
    <div className={small ? "mcp-snippet mcp-small" : "mcp-snippet"}>
      {label && <p className="mcp-label">{label}</p>}
      {extra}
      <pre ref={code}>{children}</pre>
      <button type="button" className="mcp-copy" onClick={copy}>
        <Icon size={14} aria-hidden />
        <span className={small ? "sr-only" : "mcp-word"}>{note || "Copy"}</span>
        <span className="sr-only"> {name}</span>
      </button>
      <span className="sr-only" role="status">
        {note && `${note} ${name}`}
      </span>
    </div>
  );
}

/** The MCP server on an iPad: the set-up is written line by line on the left, what it is for on the right. */
export default function McpSection() {
  const windows = useSyncExternalStore(never, onWindows, () => true);
  const [picked, setPicked] = useState<keyof typeof INSTALL | null>(null);
  const system = picked ?? (windows ? "windows" : "other");
  const script = SCRIPTS[system];

  // Everything is there from the start, so the page reads the same without the animation.
  const [now, setNow] = useState(Infinity);
  /** Which showing of the animation this is, 0 when it stands still. */
  const [run, setRun] = useState(0);
  const writing = now < script.written;
  /** On a phone: the half on the screen. It follows the writing until the visitor touches the iPad. */
  const [kept, setKept] = useState<"setup" | "chat" | null>(null);
  const view = kept ?? (now >= script.ask.at - 250 && now < script.end ? "chat" : "setup");
  const ipad = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = ipad.current;
    if (!element || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setNow(0);
        if (!entry.isIntersecting) return;
        setRun(1);
        observer.disconnect();
      },
      { rootMargin: "0px 0px -38% 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!run) return;
    const start = performance.now();
    const timer = setInterval(() => {
      const time = performance.now() - start;
      if (time < script.end) return setNow(time);
      setNow(Infinity);
      setRun(0);
    }, 33);
    return () => clearInterval(timer);
  }, [run, script]);

  function toggle() {
    setNow(writing ? Infinity : 0);
    setRun(writing ? 0 : run + 1);
    setKept(null);
  }

  return (
    <section className="band mcp" aria-labelledby="mcp">
      <Ribbons />
      <div className="wrap">
        <div className="mcp-head">
          <h2 id="mcp">Use the YOGAN-Toolz MCP in your AI app</h2>
          <p>
            Ask in plain words and the tools do the work. MCP is how an AI app uses outside tools. This one has
            50 of them, and they run on your own computer, so your files are never uploaded.
          </p>
        </div>

        <div className="mcp-ipad" ref={ipad}>
          <div className="mcp-screen" data-view={view} onPointerDown={() => setKept(view)}>
            <div className="mcp-tabs" role="group" aria-label="On the iPad">
              <button type="button" aria-pressed={view === "setup"} onClick={() => setKept("setup")}>
                Set it up
              </button>
              <button type="button" aria-pressed={view === "chat"} onClick={() => setKept("chat")}>
                Your AI app
              </button>
            </div>
            <div className="mcp-pane mcp-setup">
              <p className="mcp-bar">Set it up</p>
              <Snippet
                label={
                  <>
                    1. Install uv<span className="mcp-wide">, the program that runs it</span>
                  </>
                }
                name="the install command"
                text={script.install.text}
                extra={
                  <div className="mcp-systems" role="group" aria-label="Your computer">
                    {(["windows", "other"] as const).map((key) => (
                      <button key={key} type="button" aria-pressed={system === key} onClick={() => setPicked(key)}>
                        {key === "windows" ? "Windows" : "Mac, Linux"}
                      </button>
                    ))}
                  </div>
                }
              >
                <b>$ </b>
                <Written line={script.install} now={now} />
              </Snippet>
              <Snippet label="2. Open a new terminal and check it" name="the check command" text={CHECK}>
                <b>$ </b>
                <Written line={script.check} now={now} />
                {"\n"}
                <em>
                  <Written line={script.version} now={now} />
                </em>
              </Snippet>
              <Snippet label="3. Add this to your AI app’s MCP settings" name="the settings" text={SETTINGS}>
                {script.settings.map((line) => (
                  <span key={line.at}>
                    <Written line={line} now={now} />
                    {"\n"}
                  </span>
                ))}
              </Snippet>
            </div>

            <div className="mcp-pane mcp-chat">
              <p className="mcp-bar">Your AI app</p>
              <p className={now < script.ask.at ? "mcp-ask mcp-later" : "mcp-ask"}>
                <Written line={script.ask} now={now} />
              </p>
              <ul className="mcp-work">
                {script.work.map((line, index) => (
                  <li key={line.text} data-state={now < line.at ? "later" : now < line.at + 600 ? "busy" : "done"}>
                    <i aria-hidden>
                      <Check size={11} strokeWidth={3.5} />
                    </i>
                    <code>{line.text}</code>
                    <span>{WORK[index][1]}</span>
                  </li>
                ))}
              </ul>
              <p>
                <Written line={script.done} now={now} />
              </p>
              <div className={now < script.more[0].at ? "mcp-more mcp-later" : "mcp-more"}>
                <p className="mcp-label">More to ask</p>
                {script.more.map((line) => (
                  <Snippet key={line.text} small name={`“${line.text}”`} text={line.text}>
                    <Written line={line} now={now} />
                  </Snippet>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="mcp-links">
          <a href={GUIDE} className="hs-btn hs-light">
            Set-up guide
          </a>
          <a href={PACKAGE} className="hs-btn hs-light">
            Package on PyPI
          </a>
          <button type="button" className="hs-btn mcp-again" onClick={toggle}>
            {writing ? "Show it all" : "Play again"}
          </button>
        </div>
      </div>
    </section>
  );
}
