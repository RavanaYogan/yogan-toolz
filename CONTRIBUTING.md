# Contributing to YOGAN-Toolz

Thanks for helping. New tools, bug fixes, tests, docs and UI polish are all welcome.

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md).
Security problems go through [SECURITY.md](SECURITY.md), never a public issue.

## Ways to contribute

- **Report a bug:** open a [bug report](https://github.com/RavanaYogan/yogan-toolz/issues/new?template=bug_report.yml).
- **Propose a tool or feature:** open a [feature request](https://github.com/RavanaYogan/yogan-toolz/issues/new?template=feature_request.yml).
- **Build a tool from the roadmap:** [DOCUMENTATION.md, section 11](DOCUMENTATION.md#11-future-tools)
  lists 35+ tools whose libraries are already installed. Comment on or open an issue
  first so two people do not build the same one.
- **Improve docs or tests:** always welcome, no issue needed for small fixes.

## Development setup

Prerequisites: Python 3.12+, [uv](https://docs.astral.sh/uv/), Node.js 22.18+. No system
packages are needed. Full list: [RUNBOOK.md, section 1](RUNBOOK.md#1-prerequisites).

```bash
git clone https://github.com/<your-username>/yogan-toolz.git
cd yogan-toolz
cd backend && uv sync && cd ..
cd frontend && npm ci && cd ..
./scripts/start.sh        # API on :8000, UI on :3000
```

## Workflow

1. Fork the repo and branch off `main`:
   `feat/<tool-name>`, `fix/<short-description>` or `docs/<topic>`.
2. Make one focused change per pull request.
3. For a new tool, follow [RUNBOOK.md, section 8](RUNBOOK.md#8-adding-a-tool) in order:
   processor, processor tests, schema and endpoint, API tests, page, registry entry.
4. Run every check before pushing:

   ```bash
   cd backend  && uv run pytest
   cd frontend && npm test && npm run lint && npx tsc --noEmit && npm run build
   ```

5. Try the full workflow in a browser and open the output file.
6. Open a pull request and fill in the template.

## Rules every change must keep

These are the project's [non-negotiables](RUNBOOK.md#9-non-negotiables):

- **Output is always validated.** Subclass `PDFProcessor`, implement `_run` only,
  never bypass `process`.
- **Files never leave the machine.** No new outbound network calls. The Pinterest and
  Instagram downloaders are the only, documented exceptions.
- **Secrets stay secret.** Never log, store or echo passwords. Log filenames through
  `file_label()`, never raw.
- **No `print()`.** Use `logging.getLogger(__name__)` with `extra={...}`, avoiding the
  reserved keys `filename`, `module`, `message`, `args`, `name`.
- **Tool pages start with upload only.** Controls appear after a file validates.
- **No new dependency** when one already present handles the job.

## Commit messages

Use [Conventional Commits](https://www.conventionalcommits.org/):
`feat: add redact PDF tool`, `fix: keep EXIF orientation on crop`, `docs: ...`,
`test: ...`, `chore: ...`. Subject in the imperative, under about 70 characters.

## Review and merging

`main` is protected. Every pull request needs approval from the maintainer
([CODEOWNERS](.github/CODEOWNERS)), and only the maintainer merges. Expect a first
response within a few days. Resolve all review conversations before merge.

## License

By contributing, you agree that your contributions are licensed under the
[MIT License](LICENSE) of this project.

If you build on YOGAN-Toolz in your own fork, keep the copyright notice and credit
the project visibly (see the README's License section), and please send your
improvements back here as pull requests.
