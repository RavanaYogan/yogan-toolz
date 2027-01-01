"use client";

import { useEffect, useState } from "react";

import SingleFileTool from "@/components/SingleFileTool";
import { Field, INPUT_CLASS, RadioRow, SubmitButton, TextInput, Toggle } from "@/components/ui";
import { ApiError, formFields, runTool } from "@/lib/api";
import type { FormField, UploadedFile } from "@/lib/api";

type Values = Record<string, string | boolean>;

/** "/Choice1" -> "Choice1": PDF state names start with a slash nobody needs to see. */
function optionLabel(option: string): string {
  return option.replace(/^\//, "") || option;
}

/** A field's name as a label: the last dotted part, with underscores as spaces. */
function fieldLabel(name: string): string {
  const last = name.split(".").pop() ?? name;
  return last.replace(/_/g, " ");
}

function FieldInput({
  field,
  value,
  onChange,
}: {
  field: FormField;
  value: string | boolean;
  onChange: (value: string | boolean) => void;
}) {
  if (field.kind === "checkbox") {
    return <Toggle checked={Boolean(value)} label={fieldLabel(field.name)} onChange={onChange} />;
  }
  if (field.kind === "radio") {
    return (
      <Field label={fieldLabel(field.name)}>
        <RadioRow
          name={field.name}
          value={String(value)}
          onChange={onChange}
          options={[
            { value: "", label: "None" },
            ...field.options.map((option) => ({ value: option, label: optionLabel(option) })),
          ]}
        />
      </Field>
    );
  }
  if (field.kind === "choice") {
    return (
      <Field label={fieldLabel(field.name)}>
        <select
          value={String(value)}
          aria-label={fieldLabel(field.name)}
          onChange={(event) => onChange(event.target.value)}
          className={INPUT_CLASS}
        >
          <option value="">Choose…</option>
          {field.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </Field>
    );
  }
  return (
    <Field
      label={fieldLabel(field.name)}
      hint={field.max_length ? `Up to ${field.max_length} characters.` : undefined}
    >
      {field.multiline ? (
        <textarea
          value={String(value)}
          rows={3}
          maxLength={field.max_length ?? undefined}
          aria-label={fieldLabel(field.name)}
          onChange={(event) => onChange(event.target.value)}
          className={`${INPUT_CLASS} resize-y`}
        />
      ) : (
        <TextInput
          value={String(value)}
          ariaLabel={fieldLabel(field.name)}
          onChange={(text) => onChange(field.max_length ? text.slice(0, field.max_length) : text)}
        />
      )}
    </Field>
  );
}

function FormControls({
  file,
  busy,
  run,
}: {
  file: UploadedFile;
  busy: boolean;
  run: (payload: Record<string, unknown>) => void;
}) {
  const [fields, setFields] = useState<FormField[] | null>(null);
  const [values, setValues] = useState<Values>({});
  const [flatten, setFlatten] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    formFields(file.file_id)
      .then((found) => {
        if (cancelled) return;
        setFields(found);
        setValues(Object.fromEntries(found.map((field) => [field.name, field.value])));
      })
      .catch((loadError) => {
        if (cancelled) return;
        setError(
          loadError instanceof ApiError ? loadError.message : "The form could not be read.",
        );
      });
    return () => {
      cancelled = true;
    };
  }, [file.file_id]);

  if (error) return <p className="mb-4 text-sm text-red-700 dark:text-red-300">{error}</p>;
  if (!fields) return <p className="mb-4 text-sm text-muted">Reading the form…</p>;
  if (fields.length === 0) {
    return (
      <p className="mb-4 text-sm text-muted">
        This PDF has no fillable fields, so there is nothing here to fill in.
      </p>
    );
  }

  return (
    <>
      <p className="mb-5 text-sm text-muted">
        {fields.length} {fields.length === 1 ? "field" : "fields"} found.
      </p>
      {fields.map((field) => (
        <div key={field.name} className={field.kind === "checkbox" ? "mb-5" : undefined}>
          <FieldInput
            field={field}
            value={values[field.name] ?? ""}
            onChange={(value) => setValues((current) => ({ ...current, [field.name]: value }))}
          />
        </div>
      ))}

      <div className="mb-6 mt-2">
        <Toggle
          checked={flatten}
          label="Lock the answers"
          hint="Prints them into the page, so the form can no longer be changed."
          onChange={setFlatten}
        />
      </div>

      <SubmitButton label="Fill form" busy={busy} onClick={() => run({ values, flatten })} />
    </>
  );
}

export default function PdfFormFillerPage() {
  return (
    <SingleFileTool
      title="PDF Form Filler"
      slug="pdf-form-filler"
      description="Fill in a PDF form's fields, tick its boxes and pick its options, then save it."
      uploadLabel="Upload your PDF form"
      endpoint="fill-form"
      onRun={runTool}
      controls={({ file, busy, run }) => <FormControls file={file} busy={busy} run={run} />}
    />
  );
}
