"use client";

import { Check } from "lucide-react";
import type { ReactNode } from "react";

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="mb-6">
      <p className="mb-2 text-sm font-medium">{label}</p>
      {hint && <p className="mb-3 -mt-1 text-[13px] leading-relaxed text-muted">{hint}</p>}
      {children}
    </div>
  );
}

export function RadioRow<T extends string>({
  name,
  value,
  options,
  onChange,
}: {
  name: string;
  value: T;
  options: { value: T; label: string; hint?: string }[];
  onChange: (value: T) => void;
}) {
  return (
    // Side by side where there is room; an odd one out at the end takes the whole row.
    <div
      className={`grid gap-2 ${
        options.length === 3 ? "sm:grid-cols-3" : "sm:grid-cols-2 sm:[&>:last-child:nth-child(odd)]:col-span-2"
      }`}
    >
      {options.map((option) => {
        const active = value === option.value;
        return (
          <label
            key={option.value}
            className={`group flex cursor-pointer items-start gap-3 rounded-2xl p-3.5 transition-all duration-300 ${
              active
                ? "bg-accent/[0.1] shadow-[inset_0_0_0_1.5px_var(--accent)]"
                : "bg-ink/[0.035] shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.12)] hover:bg-accent/[0.07]"
            }`}
          >
            <input
              type="radio"
              name={name}
              checked={active}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {/* The dot is drawn, not native: a native radio cannot be tinted
                to match the glass without losing its focus ring. */}
            <span
              aria-hidden
              className={`mt-0.5 flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full transition-all duration-300 ${
                active
                  ? "bg-fill"
                  : "bg-ink/10 shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.23)]"
              }`}
            >
              <Check
                size={11}
                strokeWidth={3.5}
                className={`text-on-fill transition-opacity ${
                  active ? "opacity-100" : "opacity-0"
                }`}
              />
            </span>
            <span>
              <span className="text-sm font-medium">{option.label}</span>
              {option.hint && (
                <span className="mt-0.5 block text-[13px] leading-relaxed text-muted">{option.hint}</span>
              )}
            </span>
          </label>
        );
      })}
    </div>
  );
}

/** The look of every text box, shared by inputs, text areas and drop-downs. */
export const INPUT_CLASS =
  "w-full rounded-xl bg-[var(--surface)] px-4 py-3 text-[15px] text-foreground shadow-[inset_0_0_0_1.5px_rgb(var(--ink-rgb)/0.22)] outline-none transition-shadow placeholder:text-faint focus:shadow-[inset_0_0_0_2px_var(--accent)]";

export function TextInput({
  value,
  onChange,
  placeholder,
  type = "text",
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  ariaLabel: string;
}) {
  return (
    <input
      type={type}
      // Phones: a number pad for numbers; links and other text are never auto-capitalised or corrected.
      inputMode={type === "number" ? "numeric" : type === "url" ? "url" : undefined}
      autoCapitalize="off"
      autoCorrect="off"
      spellCheck={false}
      value={value}
      aria-label={ariaLabel}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      className={INPUT_CLASS}
    />
  );
}

/** A range whose value is part of the control, for the numeric settings. */
export function Slider({
  value,
  min,
  max,
  step = 1,
  suffix = "",
  ariaLabel,
  onChange,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  ariaLabel: string;
  onChange: (value: number) => void;
}) {
  const filled = ((value - min) / (max - min)) * 100;

  return (
    <div className="flex items-center gap-4 rounded-2xl bg-ink/[0.04] px-4 py-3 shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.12)]">
      <input
        type="range"
        aria-label={ariaLabel}
        value={value}
        min={min}
        max={max}
        step={step}
        onChange={(event) => onChange(Number(event.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full outline-none [&::-webkit-slider-thumb]:h-5 [&::-webkit-slider-thumb]:w-5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-white [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_rgb(0_0_0/0.12),0_2px_6px_rgb(0_0_0/0.35)] [&::-moz-range-thumb]:h-5 [&::-moz-range-thumb]:w-5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-white"
        style={{
          background: `linear-gradient(90deg, var(--accent) ${filled}%, rgb(var(--ink-rgb) / 0.12) ${filled}%)`,
        }}
      />
      <span className="w-20 shrink-0 text-right font-mono text-sm tabular-nums text-foreground/90">
        {value}
        {suffix}
      </span>
    </div>
  );
}

/** On/off switch for the boolean settings. */
export function Toggle({
  checked,
  label,
  hint,
  onChange,
}: {
  checked: boolean;
  label: string;
  hint?: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-ink/[0.04] px-4 py-3 shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.12)] transition-colors hover:bg-accent/[0.07]">
      <span>
        <span className="text-sm font-medium">{label}</span>
        {hint && <span className="mt-0.5 block text-[13px] leading-relaxed text-muted">{hint}</span>}
      </span>
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="sr-only"
      />
      <span
        aria-hidden
        className={`relative h-6 w-11 shrink-0 rounded-full transition-all duration-300 ${
          checked
            ? "bg-fill"
            : "bg-ink/15 shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.19)]"
        }`}
      >
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-[0_2px_6px_rgb(0_0_0/0.5)] transition-transform duration-300 ${
            checked ? "translate-x-[22px]" : "translate-x-0.5"
          }`}
        />
      </span>
    </label>
  );
}

export function SubmitButton({
  label,
  busy,
  busyLabel = "Processing…",
  disabled,
  onClick,
}: {
  label: string;
  busy: boolean;
  busyLabel?: string;
  disabled?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy || disabled}
      className="btn-liquid mt-2 flex w-full items-center justify-center gap-2.5 px-8 py-4 text-lg font-semibold"
    >
      {busy && (
        <span
          aria-hidden
          className="spin-slow h-4 w-4 rounded-full border-2 border-current/30 border-t-current"
        />
      )}
      {busy ? busyLabel : label}
    </button>
  );
}
