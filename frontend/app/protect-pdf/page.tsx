"use client";

import { useState } from "react";

import PasswordField from "@/components/PasswordField";
import SingleFileTool from "@/components/SingleFileTool";
import { Field, SubmitButton, TextInput } from "@/components/ui";
import { runTool } from "@/lib/api";
import { getRememberedPassword } from "@/lib/credentials";

const MIN_LENGTH = 4;

export default function ProtectPdfPage() {
  // Seed from session memory so a batch of files needs one typing.
  const [password, setPassword] = useState(() => getRememberedPassword() ?? "");
  const [confirm, setConfirm] = useState("");

  const tooShort = password.length > 0 && password.length < MIN_LENGTH;
  const mismatch = confirm.length > 0 && password !== confirm;
  const ready = password.length >= MIN_LENGTH && password === confirm;

  return (
    <SingleFileTool
      title="Protect PDF"
      slug="protect-pdf"
      description="Encrypt a PDF with a password to prevent unauthorized access."
      endpoint="protect"
      onRun={runTool}
      controls={({ busy, run }) => (
        <>
          <PasswordField
            label="Password"
            value={password}
            onChange={setPassword}
          />
          {tooShort && (
            <p className="-mt-4 mb-6 text-xs text-accent">
              Use at least {MIN_LENGTH} characters.
            </p>
          )}

          <Field label="Confirm password">
            <TextInput
              ariaLabel="Confirm password"
              type="password"
              value={confirm}
              onChange={setConfirm}
            />
            {mismatch && (
              <p className="mt-1.5 text-xs text-accent">
                Passwords do not match.
              </p>
            )}
          </Field>

          <p className="mb-4 text-xs text-muted">
            Encrypted with AES-256. Your password is never written to disk or to
            any log — if you lose it, the file cannot be recovered.
          </p>

          <SubmitButton
            label="Protect PDF"
            busy={busy}
            disabled={!ready}
            onClick={() => run({ password })}
          />
        </>
      )}
    />
  );
}
