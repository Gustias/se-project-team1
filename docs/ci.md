# Continuous Integration

CI is defined in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) and runs on GitHub Actions.

## When it runs

On every pull request that targets `main` (opened, new commits pushed, reopened). There are no path filters, so every pull request always gets every check.

## Checks

| Check (as shown on the PR)        | Type         | What it does                                                                 | Fails when                                   |
| --------------------------------- | ------------ | ---------------------------------------------------------------------------- | -------------------------------------------- |
| `Backend build`                   | Build        | `dotnet restore` + `dotnet build` (Release) of `BookClub.Api`                | The backend does not compile                 |
| `Backend tests`                   | Tests        | `dotnet test` of `BookClub.Api.Tests` (unit and integration)                 | Any test fails or the test project won't build |
| `Backend format (dotnet format)`  | Quality gate | `dotnet format whitespace --verify-no-changes` on the API and test projects  | A C# file violates `.editorconfig` whitespace, charset, line-ending or final-newline rules |
| `Frontend build`                  | Build        | `npm ci` + `npm run build` (Vite)                                            | The frontend does not build                  |
| `Frontend lint (ESLint)`          | Quality gate | `npm ci` + `npm run lint` (ESLint with React and React Hooks rules)          | ESLint reports an error (warnings do not fail) |
| `CI result`                       | Aggregate    | Succeeds only if all jobs above succeeded                                    | Any job failed, was cancelled or was skipped |

Jobs run in parallel, so one failure does not hide another. Backend test results are uploaded as the `backend-test-results` artifact (`.trx`) on every run.

Integration tests start PostgreSQL through Testcontainers. Docker is preinstalled on GitHub's `ubuntu-latest` runners, so no extra setup is needed in CI.

## How failures are shown

Each job appears as its own check in the pull request's **Checks** section, with a green tick or red cross. Open **Details** next to a failed check to see the log of the failing step. A failing quality gate exits with a non-zero status, which fails the job and the workflow.

## Running the same checks locally

Run these before opening a pull request.

```bash
# Backend build
dotnet build backend/BookClub.Api/BookClub.Api.csproj

# Backend tests (Docker must be running)
dotnet test backend/tests/BookClub.Api.Tests/BookClub.Api.Tests.csproj

# Backend format: check, then auto-fix
dotnet format whitespace backend/BookClub.Api --verify-no-changes
dotnet format whitespace backend/tests/BookClub.Api.Tests --verify-no-changes
dotnet format whitespace backend/BookClub.Api
dotnet format whitespace backend/tests/BookClub.Api.Tests

# Frontend
cd frontend
npm ci
npm run build
npm run lint          # npx eslint . --fix fixes what it can
```

The editor settings the format check enforces are in [`.editorconfig`](../.editorconfig) (UTF-8 without BOM, LF line endings, final newline, no trailing whitespace, 4-space indent for C#, 2-space for JS/JSX).

## Making the checks required (repository admin, one time)

CI runs without any setup, but it only *blocks* merging once branch protection requires it:

1. GitHub repository → **Settings** → **Branches** (or **Rules** → **Rulesets**).
2. Add a rule for `main` and enable **Require status checks to pass before merging**.
3. Search for and select **`CI result`** (and optionally each individual check listed above).
4. Optionally enable **Require branches to be up to date before merging**.

Selecting only `CI result` is enough: it fails if any other job fails, and it keeps working if individual jobs are renamed or added. Status checks only appear in the search box after they have run at least once, so open a pull request first.

## Changing the checks

- Do not add `paths:` filters to the workflow trigger. A required check that never runs blocks the pull request.
- If you add a job, add it to the `needs:` list of `ci-result`.
- Keep job names stable; they are the names shown (and required) on pull requests.
- Update this document in the same pull request.
