"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";

import ToolShell from "@/components/ToolShell";
import { Field, RadioRow, SubmitButton, TextInput } from "@/components/ui";
import { listPeople, removePerson, setPersonRole } from "@/lib/api";
import type { PeopleList, Person, Role } from "@/lib/api";

const ROLES: { value: Role; label: string; hint: string }[] = [
  {
    value: "user",
    label: "Normal user",
    hint: "Every tool except YouTube download and Instagram Story download.",
  },
  { value: "admin", label: "Admin", hint: "Every tool, and this page." },
];

function reason(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

export default function ManagePeoplePage() {
  return (
    <ToolShell
      title="Manage people"
      description="Choose who is a normal user and who is an admin. Changes work from their next click."
      adminOnly
    >
      <People />
    </ToolShell>
  );
}

/** Mounted only for admins: AuthGate shows everyone else a notice instead. */
function People() {
  const [list, setList] = useState<PeopleList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("user");
  /** The address being changed, or "new" while adding, so only that control spins. */
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    listPeople()
      .then(setList)
      .catch((failure) => setError(reason(failure)));
  }, []);

  async function run(key: string, change: () => Promise<PeopleList>): Promise<boolean> {
    setBusy(key);
    setError(null);
    try {
      setList(await change());
      return true;
    } catch (failure) {
      setError(reason(failure));
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function add() {
    if (await run("new", () => setPersonRole(email, role))) setEmail("");
  }

  return (
    <>
      {error && (
        <p role="alert" className="mb-6 rounded-2xl bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300">
          {error}
        </p>
      )}

      <div className="glass mb-8 p-6">
        <Field label="Email address" hint="The exact address they sign in with, by Google, GitHub or email.">
          <TextInput type="email" value={email} onChange={setEmail} placeholder="name@example.com" ariaLabel="Email address" />
        </Field>
        <Field label="Role">
          <RadioRow name="role" value={role} options={ROLES} onChange={setRole} />
        </Field>
        <SubmitButton
          label="Add or change"
          busy={busy === "new"}
          busyLabel="Saving…"
          disabled={!email.trim() || busy !== null}
          onClick={add}
        />
      </div>

      {!list && !error && <div className="glass h-40 animate-pulse" aria-busy="true" />}
      {list && (
        <ul className="glass divide-y divide-ink/10">
          {list.people.map((person) => (
            <PersonRow
              key={person.email}
              person={person}
              you={person.email === list.you}
              busy={busy === person.email}
              locked={busy !== null}
              onRole={(next) => void run(person.email, () => setPersonRole(person.email, next))}
              onRemove={() => void run(person.email, () => removePerson(person.email))}
            />
          ))}
        </ul>
      )}
    </>
  );
}

function PersonRow({
  person,
  you,
  busy,
  locked,
  onRole,
  onRemove,
}: {
  person: Person;
  you: boolean;
  busy: boolean;
  locked: boolean;
  onRole: (role: Role) => void;
  onRemove: () => void;
}) {
  const fixed = person.owner || you;
  return (
    <li className="flex flex-wrap items-center gap-3 px-5 py-4" aria-busy={busy}>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{person.email}</span>
        <span className="text-xs text-faint">
          {person.owner ? "Admin, set on the server" : person.role === "admin" ? "Admin" : "Normal user"}
          {you && " · you"}
        </span>
      </span>
      {!fixed && (
        <>
          <select
            aria-label={`Role for ${person.email}`}
            value={person.role}
            disabled={locked}
            onChange={(event) => onRole(event.target.value as Role)}
            className="rounded-xl bg-ink/[0.05] px-3 py-2 text-sm shadow-[inset_0_0_0_1px_rgb(var(--ink-rgb)/0.14)]"
          >
            {ROLES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={locked}
            onClick={onRemove}
            aria-label={`Remove ${person.email}`}
            className="btn-ghost flex items-center gap-1.5 px-3 py-2 text-sm text-muted hover:text-foreground"
          >
            <Trash2 size={14} aria-hidden />
            Remove
          </button>
        </>
      )}
    </li>
  );
}
