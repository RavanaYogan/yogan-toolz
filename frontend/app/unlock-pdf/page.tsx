"use client";

import { useState } from "react";

import PasswordField from "@/components/PasswordField";
import SingleFileTool from "@/components/SingleFileTool";
import { SubmitButton } from "@/components/ui";
import { runTool } from "@/lib/api";
import { getRememberedPassword } from "@/lib/credentials";

export default function UnlockPdfPage() {
  // Seed from session memory so a batch of files needs one typing.
  const [password, setPassword] = useState(() => getRememberedPassword() ?? "");

  return (
    <SingleFileTool
      title="Unlock PDF"
      slug="unlock-pdf"
      description="Remove password protection from a PDF you can already open."
      endpoint="unlock"
      onRun={runTool}
      controls={({ file, busy, run }) =>
        // The upload response already told us whether the file is encrypted.
        !file.encrypted ? (
          <>
            <p className="glass mb-6 px-4 py-3 text-sm">
              This PDF is not password protected. There is nothing to unlock.
            </p>
            <p className="text-sm text-muted">
              Looking to add a password instead? Use Protect PDF.
            </p>
          </>
        ) : (
          <>
            <PasswordField
              label="PDF password"
              value={password}
              onChange={setPassword}
            />

            <p className="mb-4 text-xs text-muted">
              You need the password to remove it. This tool cannot open a PDF you
              do not have the password for.
            </p>

            <SubmitButton
              label="Unlock PDF"
              busy={busy}
              disabled={!password}
              onClick={() => run({ password })}
            />
          </>
        )
      }
    />
  );
}
