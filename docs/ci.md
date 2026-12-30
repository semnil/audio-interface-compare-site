# Checks on pull requests

[日本語](ci.ja.md)

What the workflows check before a pull request is merged, and how a dependency update reaches the site. Read it before you change a workflow, an action file, `.github/dependabot.yml` or a required check. When the site is built and deployed is in “Build triggers (GitHub Actions)” of [AGENTS.md](../AGENTS.md).

## Required checks

A pull request into main needs these three checks.

| Check | Workflow | What it does |
|---|---|---|
| `workflow-tests-main` | `workflow-checks-main.yml` | Checks the workflow and action files of the pull request (“Workflow and action files”) |
| `test` | `ci.yml` | Runs `npm ci`, `npm run build` and `npm test`. The build gets no `BASE_PATH` or similar variable, and nothing is deployed |
| `auto-merge` | `dependabot-auto-merge.yml` | Decides whether a Dependabot pull request merges by itself (“Dependabot updates”). On other pull requests it skips its steps and reports success |

- The branch does not have to be up to date with main (`strict_required_status_checks_policy: false`). A pull request merges on the checks of its own head even when main moved forward, and `build-deploy.yml` runs the tests on the merged commit before it deploys.
- No bypass is configured.

## Workflow and action files

`workflow-checks-main.yml` runs `tests/workflow-*.test.js` on every pull request. It uses `pull_request_target`, whose definition GitHub reads from the default branch, and it takes the tests from the default branch too. A pull request therefore cannot change the check that judges it. The workflow and action files of the pull request are fetched as data from its head commit, and its code is neither checked out nor run. The comment at the top of the workflow describes the fetch, its retries and how it prints what it found.

In a public repository GitHub runs `pull_request_target` only with an explicit allow policy, so an Actions policy that allows this workflow is set (Settings → Actions → Policies).

### What fails the check

- A call to the GitHub API failed three times, or GitHub cut the listing of the head tree short.
- A path in the head tree has a control character or `##[`.
- A workflow or action file uses a YAML anchor.
- A workflow or action file is not a regular file, for example a symbolic link.
- An action file name is not in lowercase, for example `Action.yml`. A case-insensitive file system opens it as `action.yml`.
- The path, mode or blob SHA of a file of this check differs from the default branch. Those files are `workflow-checks-main.yml` and `tests/workflow-*.test.js` (`PROTECTED_PATTERN` in the workflow).
- A step of a workflow or of a composite Action has a `./` reference, which resolves against the runner's workspace. Refer to an action in this repository with `$/`. A job may name a reusable workflow with either `./` or `$/`, because both are read from the commit of the caller.
- The path of a local `./` or `$/` reference has a character other than `A-Z a-z 0-9 . _ -` and `/`, or a component that is empty, `.`, `..` or ends in `.`.
- A component on the way to the target of a local reference is a symbolic link (`120000`) or a submodule (`160000`) in the git tree. ASCII case is ignored in the comparison, and a component of such a link or submodule that has non-ASCII characters matches any component.
- A `uses:` that names another repository is not pinned as `@<sha> # vX.Y.Z`, or `build-deploy.yml` has a schedule trigger or lacks its `push` or `workflow_dispatch` trigger. These are the tests themselves. The comment at the top of `tests/workflow-pins.test.js` says how to run that test on your own machine.

### Changing the files of this check

A pull request that changes `workflow-checks-main.yml` or `tests/workflow-*.test.js` fails `workflow-tests-main`. Remove that check from main's required checks for the time of the merge, merge, and put it back.

## Dependabot updates

- `dependabot-auto-merge.yml` schedules auto-merge, with a merge commit, for a semver patch or minor update whose only commit is Dependabot's own. For any other update type or commit history it cancels an earlier schedule. The comments in the workflow give the exact conditions, the retries and how runs for an older head are handled.
- `GITHUB_TOKEN` makes that merge, and its push to main does not start `build-deploy.yml`. Dependency updates reach the site on the next push that changes a build-target file, or on a manual run.
- `.github/dependabot.yml` ignores `actions/checkout` and `actions/setup-node`, because `workflow-checks-main.yml` uses them. Update those two by hand: replace the SHA and the version comment.
