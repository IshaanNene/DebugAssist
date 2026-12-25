<div align="center">

<img src="docs/assets/hero.svg" alt="DebugAssist — from a crash report to an evidence-backed root cause and a validated pull request" width="100%">

<br><br>

<a href="https://github.com/IshaanNene/DebugAssist/actions/workflows/ci.yml"><img src="https://github.com/IshaanNene/DebugAssist/actions/workflows/ci.yml/badge.svg" alt="CI"></a> <img src="https://img.shields.io/badge/python-3.13-3776AB?logo=python&logoColor=white" alt="Python 3.13"> <img src="https://img.shields.io/badge/types-pyright%20strict-7C5CFF" alt="Pyright strict"> <img src="https://img.shields.io/badge/decisions-Clef%20or%20your%20LLM-F38020" alt="Decisions: Clef or your LLM"> <img src="https://img.shields.io/badge/LLM-OpenRouter%20%7C%20GroqCloud-F55036" alt="OpenRouter | GroqCloud"> <img src="https://img.shields.io/badge/agents-LangGraph%20%2B%20MCP-1C3C3C?logo=langchain&logoColor=white" alt="LangGraph + MCP"> <img src="https://img.shields.io/badge/eval-25--bug%20catalog-34D399" alt="25-bug catalog"> <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-22C55E" alt="MIT"></a>

<h3>An autonomous on-call engineer for a ride-hailing app.<br>Crash or bug report in → triage, root cause, mitigation, a failing test, the fix, proof, and a pull request out.</h3>

<b><a href="https://ishaannene.github.io/DebugAssist/">🌐 Website</a> · <a href="#-results">Results</a> · <a href="#-see-it-work">Demo</a> · <a href="#-how-it-works">How it works</a> · <a href="#%EF%B8%8F-dashboard">Dashboard</a> · <a href="docs/REFERENCE.md#-mcp-servers">MCP servers</a> · <a href="#-a-real-bug-end-to-end">A real bug</a> · <a href="#-the-bug-catalog">Bug catalog</a> · <a href="#-quickstart">Quickstart</a> · <a href="#%EF%B8%8F-guardrails">Guardrails</a></b>

</div>

<br>

<table>
<tr>
<td width="33%" valign="top">
<h3>🟧 A decider answers</h3>
Every judgement call — priority, root-cause category, roll back a flag or not, which test tier, retry, ship as PR or draft — is one of <b>18 typed decision templates</b> returning probabilities, mapped to <i>act / escalate / safe default</i> by policy and written to a ledger. They are built for Cloudflare Clef, and an LLM or rules can answer them too. In every evaluation so far the LLM did: <a href="#does-clef-help-not-measured-yet">Clef is unmeasured</a>.
</td>
<td width="33%" valign="top">
<h3>🟪 LLMs reason</h3>
Agents read the crash, query <b>11 MCP servers</b> (crash analytics, logs, traces, metrics, flags, git history, code search, releases, incidents, bug reports, Jira) and write a root cause in which every claim cites an evidence id. Then they write a failing test and the smallest fix.
</td>
<td width="33%" valign="top">
<h3>🟩 Code acts</h3>
The plan is a fixed <b>LangGraph</b> graph; models never choose the next step. Agents work in a <b>network-less Docker sandbox</b> on a git worktree, and every write — PR, ticket, flag rollback — passes a policy gate and lands in an audit log.
</td>
</tr>
</table>

## 🚀 Quickstart

**Anyone — no Docker, no keys, a few minutes.** Clone, run every test, and regenerate the evaluation report from the committed runs: the numbers [below](#-results) come out identical (checked on an anonymous clone).

```bash
git clone --recurse-submodules https://github.com/IshaanNene/DebugAssist && cd DebugAssist
make bootstrap                                      # uv workspace (Python 3.13) + git hooks
make doctor                                         # what this machine has: Docker, submodules, keys (names only)
make check                                          # ruff + pyright strict + every test (what CI runs)
uv run debugassist eval report --notes evals/notes/2026-12-25.md   # rebuild the report from evals/runs/
```

<sub>The clone checks out the public client repo and skips the private services repo (<code>miniride-services</code>) instead of failing. The per-run evidence lives in <code>evals/runs/</code> and the labelled decisions in <code>evals/ledger/decisions.jsonl</code>, so the report needs neither the stack nor the local ledger database.</sub>

**The live stack and the demo — needs access to `miniride-services`.** The gateway, dispatch and payments services are built from it, so the stack, the scenarios and the keyless demo run only with access (`make targets` fetches it when you have it), Docker, and about 10 GB of RAM:

```bash
make targets                                        # fetch the target repos you can access
make up PROFILES="core obs flags faults target sources" && make flags
make demo-push-crash                                # keyless: scripted LLM, mock Clef/GitHub/Jira/chat
make dashboard                                      # http://localhost:3000
```

To go live, add keys to `.env` (see [`.env.example`](.env.example)); each integration switches to live when its credentials are present (GitHub only when its token is in `.env`, not merely exported), or force one with `DA_MODE_<LLM|CLEF|GITHUB|GITHUB_APP|JIRA|CHAT>=live|mock`:

```bash
uv run debugassist run latest --llm live            # real agents, Clef, GitHub PR and Jira ticket
make trigger BUG=009 && uv run debugassist run latest --llm live
uv run debugassist app poll                         # GitHub App: labeled issues on installed repos (docs/github-app.md)
```

<details>
<summary><b>More commands</b></summary>
<br>

| Command | |
|---|---|
| `make scenarios` / `make trigger BUG=002` / `make reset-scenario` | list the catalog / inject a bug and drive riders into it / back to main |
| `debugassist eval estimate\|run\|replay\|report` | price, run, replay and report an evaluation (refuses runs over `--max-usd`) |
| `make traffic` / `make load` | normal rider traffic (Playwright) / backend load (Locust) |
| `make check` / `make coverage` | ruff + pyright strict + pytest / the same tests with CI's coverage floors |
| `debugassist audit` / `debugassist prune` / `debugassist eval latency` | what was written outside the sandbox / free old runs' worktrees / where a run's time goes |
| `make lint-skills` / `make pex AGENT_TYPE=…` / `make worker` | marketplace lint / package an agent type / queue worker |
| `make readme-assets` / `make screenshots` | rebuild README visuals from the latest report / proof screenshots of the stack |
| `uv run debugassist decide …` | ask Clef a single decision from a template (D01–D18) |
</details>

## 📊 Results

The number that matters is how many attempts end in a **correct fix**: one that passes hidden tests the agent never sees. A run that escalates or gives up counts as a miss.

| | Attempts | Correct fix | Wrong approvals | Root cause exact |
|---|---:|---:|---:|---:|
| **[Five real open-source bugs](#real-open-source-bugs)**, three runs each | 15 | **11 (73%, range 48–89%)** | 3 of 14 | 15 of 15 |
| **[Our own catalog](#our-own-bug-catalog)**, 25 bugs, three runs each | 56 | **37 (66%, range 53–77%)** | 15 of 52 | 45 of 74 (61%) |

*Wrong approvals* are fixes the pipeline validated itself that were wrong: the hidden tests fail, or the bug was never ours to fix. Ranges are 95% intervals. No comparison with a plain agent has been run yet, so these numbers don't show what the pipeline adds. All of it comes from [`evals/reports/2026-12-25`](evals/reports/2026-12-25/report.md).

### Real open-source bugs

Five public issues from four small Python libraries, filed and fixed upstream between September and October 2026. Each ran on the code it was filed against, with git history cut at that commit so the upstream fix cannot be found, and was scored against the fix's location and the fix's own regression test. Where a report named its own cause or fix, that part was withheld; every case file lists what ([`sources/github/issues/`](sources/github/issues/)). Three runs each, with the LLM decider:

| Issue | No model: root cause | Root cause exact | Fix validated | Correct fix |
|---|---:|---:|---:|---:|
| [tkem/cachetools#435](https://github.com/tkem/cachetools/issues/435) — a `cachedmethod` called through its class raises `AttributeError` | close | 3/3 | 3/3 | 0/3 |
| [tkem/cachetools#440](https://github.com/tkem/cachetools/issues/440) — a failed TTL insertion leaves an unusable entry | close | 3/3 | 3/3 | 3/3 |
| [python-semver#484](https://github.com/python-semver/python-semver/issues/484) — an `rc3` prerelease bumps back to `rc.1` | close | 3/3 | 2/3 | 2/3 |
| [parse#249](https://github.com/r1chardj0n3s/parse/issues/249) — `{:F}` rejects negative numbers; `f`/`F` reject `nan`/`inf` | close | 3/3 | 3/3 | 3/3 |
| [more-itertools#1304](https://github.com/more-itertools/more-itertools/issues/1304) — `ichunked(…, 0)` raises instead of yielding nothing | exact | 3/3 | 3/3 | 3/3 |
| **All five** | **1/5 exact** | **15/15** | **14/15** | **11/15** |

<sub>Median cost $0.014–0.025 per run. Root cause exact means the file and function upstream changed; correct fix means it passes the fix's own regression test. *No model* is a control that blames the first function the report calls: it lands in the right file or module on all five and on the exact function in one, so these reports already point near the defect ([`evals/controls/`](evals/controls/)). The semver hidden test is adapted from upstream's: the issue accepts `rc4` or `rc.4`, so the old-style cases accept either. One semver run was escalated to a human by the fix-strategy decision (a change to version-numbering behaviour) and made no fix. Every cachetools#435 fix made the reported call work but broke keyword access to the instance and `__wrapped__`, which upstream's test also checks.</sub>

**Four more, in Go and TypeScript, ready to run.** [shopspring/decimal#461](https://github.com/shopspring/decimal/issues/461) (`Ln(10, 5)` rounds to `2.30258`), [mattn/go-runewidth#113](https://github.com/mattn/go-runewidth/issues/113) (`IsEastAsian` false for `ja_JP`, `zh_CN.GB18030`), [radashi#482](https://github.com/radashi-org/radashi/issues/482) (`toggle` appends instead of removing a matching `undefined`) and [chrono#655](https://github.com/wanasit/chrono/issues/655) (a `24:` label swallows the date after it) — built the same way, each hidden test checked to fail on the buggy commit and pass with the upstream fix in its own sandbox image. Not run yet (it needs API credit), so they add no numbers above.

### Our own bug catalog

<div align="center">
<img src="docs/assets/results.svg" alt="Evaluation of 25 catalog bugs end to end: per-bug root cause, validated fix and hidden-test result" width="100%">
</div>

We wrote these bugs and the agent, so read them as a map of strengths and gaps, not as a success rate. Each bug was injected into the MiniRide repos, discovered from simulated rider traffic, and run through the whole pipeline with no human in the loop. The agent never sees the answer key; an evaluator scores its root cause and runs **hidden tests** on its fix. The top grid is one sweep of all 25 bugs on one version (`d7cf020`, `make eval-full`): amber means the runs disagreed or the root cause was only close, grey means a miss. The panel below it shows bugs re-run on other versions. `make readme-assets` draws the card from the report; nothing in it is typed by hand.

Until 2026-12-25 this page said 80% of hidden tests passed. That left out runs that made no fix, and it swapped eight bugs' results for a re-run made after fixing what they had failed on. The runs are the same; only the counting changed.

<table>
<tr>
<td width="50%" valign="top">

**What works**
- **Crash-data bugs in one repo** — locale and currency edge cases, a nil-map panic, a removed `await`, a background poller draining battery: ten of the 19 code bugs pass every check (root cause, validated fix, hidden test) in all three runs.
- **Following a rider's report into the backend** — with the cross-repo hand-off, a rider's in-app report leads the investigation into the service that holds the defect, and the fix moves there: the cross-city matching bug now passes every lane in all three seeds and a payments tariff typo is fixed in all three (hidden test in two); none of the six report-only services bugs had the right root cause before.
- **Fix quality after reading failed runs** — three harness fixes (a Python sandbox that lost its interpreter, an evaluator that never allowed a retry, an edit tool that rejected near-misses) took correct fixes on the eight re-run bugs from 0 to 5 (one run each).
- **Saying "not our bug"** — a carrier outage and an ETA complaint about intended behaviour were routed, not "fixed".
- **Routing what isn't ours** (in the later re-run, not in the sweep's numbers) — after routing on the root cause's own category, a single-device WebView crash, a vendored-SDK hang and a flag misconfiguration went from misses (or code fixes that shouldn't exist) to exact in most seeds, at about a cent a run instead of five to ten.
- **Cost** — a median of $0.016 per end-to-end run on `openai/gpt-6-luna`; the whole three-seed sweep cost under $2.

</td>
<td width="50%" valign="top">

**What doesn't (yet)**
- **Stopping where the symptom surfaced** — a CORS change and a payments panic were blamed on the client's gateway address and on the gateway's timeout, in every seed: the investigation doesn't yet follow a failed call to the service it called.
- **Fixes narrower than the regression** — some fixes pass the agent's own test but not the hidden one: a fix restored the retry key but kept the shortened timeout from the same commit; another added the one missing city instead of handling a missing city. Prompt rules and a second agent's independent test didn't change this; a no-model check that re-spells the reported call rejects every narrow fix in a replay, not yet proven live ([below](#widening-narrow-fixes-four-attempts)).
- **An active incident still loses to suspicious code** — the database incident was in the evidence and a subagent named it, yet every seed blamed client code; and one gateway bug got worse after the last prompt round.
- **Runs of the same bug disagree** on eight of 25, so one run of a bug proves little; one root cause was exact in every seed yet escalated to a human each time, because the agent left the mechanism "unconfirmed" without reading the code.
- **Diminishing returns** — the last round of prompt rules helped some bugs and cost others (a carrier outage moved from `network` to `infra`), so tuning stopped there; the report lists each before → after.
- **Trimming context** — three measured attempts, none switched on: capping file reads (`DA_CONTEXT=lean`) made agents read more often and *raised* input per run; clearing old tool results in batches (`clear`) cut input per turn by about a sixth but lowered the cache hit rate, so cost barely moved; compacting old steps into notes (`compact`, three bugs before the API credit ran out) saved nothing per turn. The report's *Context by arm* table has the numbers.

</td>
</tr>
</table>

### Does Clef help? Not measured yet

The design bets that small calibrated decision models beat an LLM making the same judgement calls. **We have not tested that yet: no evaluation decision on record was answered by Clef.** The Clef backend sits behind a circuit breaker that falls back to the LLM decider on any error, and during these runs every Clef call failed, so every call fell back without failing the run. The project's notes record the cause as a 401 — the Cloudflare token was restricted to an old IP address — though the runs did not keep the fallback reason to prove it call by call. The evidence, all in the repo:

- **The ledger:** all 889 labelled decisions (`evals/ledger/decisions.jsonl`), including the 603 from runs configured for Clef, record the LLM's model as the one that answered — a field taken from the response itself.
- **Cost:** decision spend per run is the same with and without Clef configured ($0.0041 and $0.0044).
- **The replay** (`debugassist eval replay`) went through the same fallback. Workers AI bills input tokens only, so the same prompt should cost exactly 0.375× as much on Clef-flash as on Clef; the recorded ratio has a median of 1.006 and ranges from 0.59 to 1.48, which is the LLM's input-plus-output pricing.

So the replay's "Clef" and "Clef-flash" columns and the `no-clef` ablation compare the LLM decider with itself. What they do show:

| Decision | n | LLM decider (three replays) | Rules |
|---|---:|---:|---:|
| D01 triage (priority, owner) | 40 | 0.15 · 0.15 · 0.28 | **0.30** |
| D05 root-cause category | 40 | 0.70 · 0.75 · 0.73 | 0.63 |
| D11 flag rollback | 4 | 0.75 · 0.75 · 0.75 | — |
| D12 localisation | 21 | 0.48 · 0.48 · 0.48 | — |
| D14 test tier | 26 | 0.42 · 0.50 · 0.46 | **0.73** |

<sub>Accuracy against the catalog's answers. The three replays are the report's "Clef", "Clef-flash" and "LLM decider" columns, all answered by the LLM; their spread (up to 13 points on D01) is the LLM's run-to-run variation. Rules win on triage and test tier — those templates need rework whichever model answers them.</sub>

**End to end, two LLM-decided arms differ only by noise.** The "with Clef" runs and the `no-clef` arm (one run per bug, all 24 discovered bugs) were both decided by the LLM: root cause right or close 0.79 vs 0.75, exact 0.64 vs 0.58, code-bug fixes validated 0.80 vs 0.78, correct fixes 0.67 vs 0.61, at the same cost. That is a measure of how much the same setup varies between runs, not of Clef. Measuring Clef needs the token fixed, a check that the ledger records `backend: workers_ai`, and the replay and ablation run again. Until then the case for the decision layer is auditability (a ledger of every call, act/escalate bands, a fallback that keeps runs going), not accuracy.

<sub>The report also has a decision-level evaluation (accuracy, Brier, calibration per decision), a replay of the logged decisions across three deciders (all answered by the LLM fallback — see above) and a rules baseline, and every caveat. All runs use `openai/gpt-6-luna`. Reproduce: <code>debugassist eval run --bugs all</code> · <code>debugassist eval replay</code> · <code>debugassist eval report</code>.</sub>

### What we tried on the real bugs

#### Widening narrow fixes: four attempts

The misses on real code were fixes as narrow as the report. Asking a model for wider fixes or wider tests did not change that; a check with no model did, in a replay of every fix made so far — not yet proven in a live run with all its parts.

| Attempt | Model | What it did to narrow fixes | Upstream / hidden test |
|---|:---:|---|---:|
| Prompt rules for wider tests and fixes | yes | nothing — reverted | 0/3 on cachetools#435 |
| A second agent's test, written from the report alone | yes | passed 7 of 7 fixes it checked | 1/7 |
| … also shown the repo's other uses (docs, stubs, tests) | yes | sent back 3; every shipped fix still narrow | 0/5 |
| Call variations and class/instance introspection | no | live: sent back 4, two runs no longer "validated"; replay: rejects 14/14, no false alarm in 20 good fixes | 0/3 live |

<sub>All four are off by default; runs `fixwidth-7f15556`, `repro2-f277379`, `callers-0ed427d`, `variants-4b1325c`, and the replay `debugassist eval replay-variants`, in the latest report. The live run of the last check predates its introspection part, which was added after reading upstream's test. Details:</sub>

**Widening fixes by prompt didn't work.** We added two generic rules — the reproduction also guards the ordinary uses a fix must not break (the same call with keyword arguments, sibling inputs, the unit's signature and attributes), and the fix keeps the unit's contract — and re-ran all five real bugs and two catalog bugs. cachetools#435 still failed upstream's test in every run that made a fix (0/3), the same two ways; across the five cases upstream's test passed 9/12 runs that made a fix, against 11/14 before. The rule's keyword-argument example was written with that bug in mind, so even a pass would have proved little. The change was reverted; the runs are in the report as `fixwidth-7f15556`, outside every number above.

**Nor did a second, independent reproduction.** With `DA_SECOND_REPRO=1`, a separate agent writes its own failing test from the report alone — without seeing the fix or the first test — and the fix must pass it too. On the bugs with narrow fixes it passed every fix it checked (7/7), and the hidden tests still failed on six of them (cachetools#435 0/3, BUG-003 0/3, BUG-009 1/1). Both agents read the same report, and the report shows one example: the uses upstream's test also checks are not in it. The switch is off by default; the runs are `repro2-f277379` in the report.

**Showing that checker how the code is used elsewhere made it stricter, not enough.** In callers mode (`DA_SECOND_REPRO=callers`) it also gets the code's other uses — docs, type stubs, tests, callers, collected by git grep. On cachetools#435 it sent back three fixes that had passed their own test, but every fix that shipped still failed upstream's test (0/3), the same two ways; BUG-003 0/2. Nothing in the repository calls the method with `self=` — only upstream's new test does — so no source inside the repo could have told the checker to try it. Runs: `callers-0ed427d`.

**Re-spelling the report's calls mechanically stopped narrow fixes shipping as validated — but not the miss.** With no model at all (`DA_CALL_VARIANTS=1`), the report's Python calls are rewritten the other ways a caller can make them — `Example.value(self=example, number=3)`, `example.value(number=3)` — and with the fix every spelling must behave like the reported one. Replayed on every earlier fix of the five real bugs (`debugassist eval replay-variants`; library calls such as `ichunked(rows, 0)` or `parse.parse("{:F}", "-2.5")` are spelled too, from their run-time signatures), and comparing class and instance access on `__wrapped__`, `__name__` and `__doc__` as plain methods do, it rejects all 14 fixes upstream's test fails, passes all 20 it passes, and passes upstream's own fix on all five. (The attribute comparison was added after reading what upstream's cachetools#435 test asserts, and only that report defines methods, so its no-false-alarm evidence is one upstream fix; no live run with it yet.) Live, three runs: it sent back 4 fixes; only one run still validated, and that fix handles keyword calls — upstream's test went from 10 failing cases to 5, failing on what spellings cannot test (`__wrapped__`, cache statistics). Upstream's test: still 0/3. Runs: `variants-4b1325c`.

### Proving the culprit commit

An RCA names the commit that introduced the bug by reading diffs. With `DA_BISECT=1` the pipeline also *runs* it: once a fix is validated, its reproduction test goes back through history — earlier release tags until it passes, then `git bisect` — with no model. A commit counts as bad only when the test fails the way it does on the release (an import error on old code is skipped, not blamed), and when the whole test file fails on every earlier release, as an agent's test that also asserts the fix often does, each failing case is bisected on its own. Replayed on every earlier validated real-bug run (`debugassist eval replay-bisect`, 30 tests):

| Issue | Result | |
|---|---|---|
| [python-semver#484](https://github.com/python-semver/python-semver/issues/484) | **bisected to `d8813b6`** — "Improve bump_prerelease to always get a newer version (#462)", the change the report blames; last good 3.0.4, 4 steps, 3/3 runs | the RCA named a later commit to the same function each time (#472) |
| cachetools#435 | no good release in this history | broken differently on every 7.x release; its last good release (6.2.0) is on another branch |
| cachetools#440, parse#249, more-itertools#1304 | no good release | the test fails on every earlier release tried |

<sub>Off by default; the PR body gets a "Bisected:" line when it finds one. The catalog is not replayed: each injected release is its last good one plus a single commit.</sub>

### On your own repositories: the GitHub App

Install the app on a repository, add a `.DebugAssist/pipeline.yaml` saying how to build and test it, and label an
issue `debugassist`: the pipeline checks out the default branch, investigates, comments the root cause on the issue
and, when a fix validates, opens a **draft** PR from a `debugassist/*` branch. `debugassist app poll` picks up
labeled issues (no public URL needed); `/github/webhook` on the API queues them as they are labeled. Setup,
permissions and the safety rules: [docs/github-app.md](docs/github-app.md). Built and tested against a fake GitHub
API and the mock; no live app yet.

## ⚠️ Limitations

Read the numbers above with these in mind:
- **Synthetic bugs, one app.** All 27 catalog bugs were written and injected by the author into MiniRide, a small app built for this project. "66% correct fixes" is 66% of attempts on the 19 code bugs designed here, not on real-world crashes. Five [real open-source bugs](#real-open-source-bugs) have been run so far — small Python libraries, three runs each; that is a sample, not a benchmark.
- **Same author, both sides.** The catalog and the agent skills were written by the same person. Skills are generic and linted for leaks, and the answer key (`groundtruth/`) never reaches the agent, but it is in this public repo, so a model trained on it later could be contaminated.
- **Small samples.** Three seeds per bug, 25 bugs. Runs of the same bug disagree on eight of them, and runs of one bug are not independent, so the intervals above are too narrow; treat single-bug differences between arms as noise unless they repeat.
- **No plain-agent comparison yet.** A baseline arm — one tool-using agent with the same issue, worktree and tools and none of the plan (`debugassist baseline`, eval config `baseline`) — is built and graded by the same scorer, but has not been run, so nothing here shows how much the plan adds over a plain agent.
- **Clef is unmeasured.** See [Does Clef help?](#does-clef-help-not-measured-yet): every recorded evaluation decision was answered by the LLM fallback.
- **The live stack is hard to reproduce elsewhere.** `miniride-services` is a private submodule, the Clef token is IP-restricted, and the stack needs Docker with about 10 GB of RAM. A plain clone runs every test and regenerates the full evaluation report from the committed runs ([Quickstart](#-quickstart)), but not new live runs.
- **Parked pieces.** Four context-engineering switches (`DA_CONTEXT=lean|clear|compact|concise`) were built and measured or estimated, saved little or nothing, and are off by default; the Discord notifier was never run against a real webhook; the two model-based fix-width checks (`DA_SECOND_REPRO`) did not widen fixes, and the no-model one (`DA_CALL_VARIANTS`) waits for a live run with all its parts. They are listed, with why, under [Parked](docs/ROADMAP.md#parked-2026-10-14) in the roadmap; none is a next step.

## 🎬 See it work

<div align="center">
<img src="docs/assets/demo.gif" alt="A rider taps a push notification, the app crashes, Vitals groups it, and DebugAssist runs the pipeline to a pull request" width="92%">
<br>
<sub>Real screenshots of the local stack, then a replay of the keyless demo run (<code>make demo-push-crash</code>: scripted LLM output, mock Clef/GitHub/Jira).</sub>
</div>

## 🧭 How it works

<div align="center">
<img src="docs/assets/overview.svg" alt="Overview: Vitals, BugDrop and telemetry feed DebugAssist; a decider answers judgement calls (Clef or your LLM), LLMs reason, tools run in a network-less Docker sandbox; outcomes are a pull request, a Jira ticket and a proposed flag rollback, all through a policy gate" width="100%">
<br><br>
<img src="docs/assets/pipeline.svg" alt="The pipeline: ingest, triage, context, root cause, mitigate, reproduce, fix, validate, ship gate, PR and ticket, with its decision points and a retry loop from validate back to reproduce" width="100%">
</div>

<details>
<summary><b>The pipeline, step by step</b></summary>
<br>

| Step | What happens | Decision |
|---|---|---|
| **Ingest** | Pull the issue from Vitals (crash analytics) or BugDrop (in-app reports): symbolicated stack, breadcrumbs, versions, flag exposure. The agent type (web crash, backend error, perf regression, user bug report) is resolved here. | |
| **Triage** | Owner from `CODEOWNERS`, priority and severity, dedup against open issues, a Jira ticket, a chat page for P0/P1 (Discord webhook, or a local mock inbox). | `D01` `D02` |
| **Context** | Deterministic evidence bundle from the MCP servers: crash group, distributions, flag ↔ crash correlation, logs, traces, previous release, commits in the window, bisect candidates, code at the crash site. Relevance scored and fitted to a budget. | `D03` `D04` |
| **Root cause** | An agent with subagents (code localiser, commit bisector, flag and crash correlators) returns a structured RCA: mechanism, location, suspect commit, timeline, and claims that each cite evidence. Unsupported claims are checked. | `D05`–`D09` |
| **Mitigate** | Two-proportion z-test between flag-exposed and unexposed sessions; a rollback is proposed and policy-gated (dry-run by default). | `D11` |
| **Reproduce** | Plan once (where, which strategy, which tier: unit → integration → Playwright e2e). The agent may only write tests, and the test must **fail on the shipped release**. | `D12`–`D14` |
| **Fix** | The reproduction is frozen; the agent makes the smallest source change until the test, the suite and the repo's own lint/typecheck pass. | |
| **Validate** | Deterministic proof: fails with the fix reverted, passes with it, full suite and CI checks pass. Up to three attempts. | `D15` |
| **Ship gate** | No PR without a verified reproduction and a source change; never a ready PR without validation proof. | `D16` |
| **PR + watch** | Push to a `debugassist/*` branch, open the PR against the release branch, link it on the ticket. After a deploy, watch the crash rate and resolve or reopen. | `D17` |

Every step is checkpointed, so a run resumes from any step (`--resume <run> --from-node fix`). Review comments on the PR go through `D18` and come back as revisions, Ask-AI answers or proposed skill updates.
</details>

## 🖥️ Dashboard

`make dashboard` — Next.js + React Flow over a FastAPI read API with a live event stream. Real runs from the evaluation:

<table>
<tr>
<td colspan="2"><a href="docs/screenshots/21-dashboard-run-graph.png"><img src="docs/screenshots/21-dashboard-run-graph.png" alt="A run as a graph: each pipeline step with timing, the subagents of the root-cause step, and every agent call below"></a><br><sub><b>A run, live</b>: the fixed graph with per-step timing, the root-cause subagents, and every model and tool call (here: a Go nil-map panic, validated at the unit tier for under a cent).</sub></td>
</tr>
<tr>
<td width="50%"><a href="docs/screenshots/20-dashboard-runs.png"><img src="docs/screenshots/20-dashboard-runs.png" alt="Runs: issue, root cause, outcome, cost and time per run"></a><br><sub><b>Runs</b>: category and location of each root cause, outcome, cost, time.</sub></td>
<td width="50%"><a href="docs/screenshots/22-dashboard-metrics.png"><img src="docs/screenshots/22-dashboard-metrics.png" alt="Metrics: pipeline counts and decision quality per Clef template"></a><br><sub><b>Metrics</b>: live vs scripted runs kept apart; decision quality per template.</sub></td>
</tr>
<tr>
<td width="50%"><a href="docs/screenshots/23-dashboard-marketplace.png"><img src="docs/screenshots/23-dashboard-marketplace.png" alt="Marketplace: five plugins and their skills"></a><br><sub><b>Marketplace</b>: five plugins, skills loaded on demand within a token budget, proposed skill updates from reviews.</sub></td>
<td width="50%"><a href="docs/screenshots/19-dashboard-inbox.png"><img src="docs/screenshots/19-dashboard-inbox.png" alt="Inbox: crashes and reports with triage and the latest run"></a><br><sub><b>Inbox</b>: Vitals crashes and BugDrop reports with their triage and latest run.</sub></td>
</tr>
</table>

## 🐞 A real bug, end to end

MiniRide 1.6.1 shipped a performance change behind the `notif_router_v2` flag (5% rollout): deep links from push notifications stopped waiting for the persisted session to load. Tap *"your driver is arriving"* right after launch and the app crashes.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/04-vitals-issue.png" alt="Vitals issue VIT-1001"><br><sub><b>Vitals</b> groups the crash: symbolicated <code>routeV2 (router.ts:27)</code>, and every crashing session has the flag on.</sub></td>
<td width="50%"><img src="docs/screenshots/06-bugdrop-report.png" alt="BugDrop report"><br><sub><b>BugDrop</b>: a rider's in-app report with screenshot, UI-state timeline and logs.</sub></td>
</tr>
<tr>
<td width="50%"><a href="docs/screenshots/10-run-report-root-cause.png"><img src="docs/screenshots/10-run-report-root-cause.png" alt="Root cause with evidence-backed claims"></a><br><sub><b>Root cause</b>: claims that each cite collected evidence, and the timeline back to the commit.</sub></td>
<td width="50%"><a href="docs/screenshots/13-run-report-validation.png"><img src="docs/screenshots/13-run-report-validation.png" alt="Validation proof"></a><br><sub><b>Validation</b>: fails on the release, passes with the fix, suite and CI checks pass; every write audited.</sub></td>
</tr>
<tr>
<td width="50%"><a href="docs/screenshots/16-github-pr-diff.png"><img src="docs/screenshots/16-github-pr-diff.png" alt="Pull request diff"></a><br><sub><b>The pull request</b>: the one-line fix and its regression test.</sub></td>
<td width="50%"><a href="docs/screenshots/17-github-pr-checks.png"><img src="docs/screenshots/17-github-pr-checks.png" alt="All checks have passed"></a><br><sub><b>The repo's own CI</b> on the PR: all checks passed.</sub></td>
</tr>
</table>

DebugAssist traced the crash to the commit that removed `await whenHydrated()` from `routeV2`, wrote a test that fails on 1.6.1 with the production error, restored the one-line guard, proved it, and opened a pull request against the release branch, linked from the Jira ticket. More screenshots (Jaeger traces, the Unleash flag, the run report, Jira) are in [docs/screenshots](docs/screenshots/README.md).

## 🧪 The bug catalog

MiniRide is this project's own small ride-hailing system — a React web client and three services (GraphQL gateway in TypeScript, dispatch in Python/FastAPI, payments in Go) with OpenTelemetry, Postgres, Redis and Unleash flags. The catalog injects **27 bugs** into its two repos as natural-looking release commits that pass the repos' own lint and tests, then drives a **Playwright rider fleet** into them until Vitals or BugDrop notices. The evaluation numbers below cover the first 25; BUG-026 (a concurrency race) and BUG-027 (a data migration) were added after it and have not been run live yet.

| Kind | Bugs | Examples |
|---|---|---|
| Needs a code fix | 21 (TypeScript, Python, Go) | a city with no centre entry crashes search · JPY divided by 100 · an invalid time zone · snake_case vs camelCase between services · a dropped city filter · a nil map · a tariff off by 10× · CORS origins split wrongly · duplicate ride requests on weak networks · one driver matched to two riders booking at once · a migration that leaves every existing driver offline |
| Not our bug | 6 | a database incident · a carrier outage · a WebView-only crash · intended behaviour · a flag rolled out to 100% · a bad vendored SDK sync |

Each bug has a hidden test and a reference fix; `make verify-scenarios` checks that the regression applies, the hidden test fails on it and the fix passes. The answer key lives in `groundtruth/` and is never mounted into a sandbox.

## 🛡️ Guardrails

- **Sandboxed agents** — commands run in `docker run --network none` on a per-run git worktree, as the host user with no capabilities and the worktree's `.git` read-only; only dependency install gets network. Host code treats the worktree as untrusted and reaches it only through one `Workspace` object: git runs with an explicit, verified git dir and no hooks or fsmonitor, every path is confined (no `..`, no symlink out, no `.git`, no secret files), and walks never follow symlinks; a test fails on any other access in the pipeline. Dependencies install once per image, setup command and lockfiles and are copied into later runs, never hard-linked, and only from a fresh install no agent has touched. Path and command guards on the agent's tools catch mistakes; the container is the boundary. The runtime images are scanned in CI for fixable critical CVEs, with a pinned, checksum-verified Trivy.
- **Policy-gated writes** — pushes only to `debugassist/*` branches of the two demo repos and of repositories the GitHub App is installed on (draft PRs only there, enforced in code); every write — PR, issue comment, Jira, chat, flag — goes through [`configs/policies/writes.yaml`](configs/policies/writes.yaml) and the audit log records what was actually done; flag rollbacks need approval. Credentials reach git through its environment, never argv, and errors and traces are redacted before they are stored.
- **Proof before PR** — no PR without a reproduction that fails on the release; no ready PR without failing-before / passing-after evidence and green CI checks.
- **Untrusted input stays data** — bug reports, logs and commit messages are fenced as data, never followed as instructions (with injection fixtures in the tests); ground truth never reaches the agent.
- **Mock mode everywhere** — every integration has a mock; CI runs with no secrets.

Each promise and the test that fails if it stops being true (the full threat model is in
[docs/THREAT-MODEL.md](docs/THREAT-MODEL.md)):

| Promise | Enforced by |
|---|---|
| A planted `.git` never runs a command in host git | [`test_hostgit.py`](packages/core/tests/test_hostgit.py) |
| Host-side `grep` and code search never follow a symlink out of the worktree | [`test_workspace_tools.py`](packages/llm/tests/test_workspace_tools.py), [`test_properties.py`](packages/core/tests/test_properties.py) |
| Containers run with no network, no capabilities and a read-only `.git` | [`test_hostgit.py`](packages/core/tests/test_hostgit.py) (container flags) |
| Every external write asks the policy gate | [`test_gated_writes.py`](packages/pipeline/tests/test_gated_writes.py) |
| PRs outside the policy's own repositories are drafts | [`test_ship.py`](packages/pipeline/tests/test_ship.py) |
| No PR without a reproduction that fails on the release; no ready PR without validation | [`test_proof_path.py`](packages/pipeline/tests/test_proof_path.py), [`test_ship_and_report.py`](packages/pipeline/tests/test_ship_and_report.py) |
| Edited tests, harness config or added skips cannot make a fix "validated" | [`test_proof_path.py`](packages/pipeline/tests/test_proof_path.py), [`test_harness_config.py`](packages/pipeline/tests/test_harness_config.py) |
| No credential in run state, node files, traces or a failed push's error | [`test_graph_errors.py`](packages/pipeline/tests/test_graph_errors.py), [`test_github_app.py`](packages/integrations/tests/test_github_app.py), [`test_redaction.py`](packages/core/tests/test_redaction.py) |
| Injected instructions are stopped by a named control | [`test_redteam.py`](packages/evals/tests/test_redteam.py) (32 payloads), [`test_injection.py`](packages/pipeline/tests/test_injection.py) |
| Webhook deliveries are signed, GUID-named and never replayed | [`test_api.py`](packages/api/tests/test_api.py) |
| The API's paid POSTs need the dashboard's origin or a token | [`test_api.py`](packages/api/tests/test_api.py) |
| The dev stack listens on 127.0.0.1 only; queue jobs are JSON, never pickle | CI `compose` job, [`test_harness.py`](packages/harness/tests/test_harness.py) |
| An exported `GITHUB_TOKEN` never makes pushes live | [`test_settings.py`](packages/core/tests/test_settings.py) |

## 📚 Reference

The agent harness, the eleven MCP servers and their tools, the LLM providers, the repository map and the stack are
in [docs/REFERENCE.md](docs/REFERENCE.md). Also: [threat model](docs/THREAT-MODEL.md) ·
[GitHub App](docs/github-app.md) · [for coding agents](docs/coding-agents.md) ·
[contributing](docs/CONTRIBUTING.md) · [roadmap](docs/ROADMAP.md) and its
[engineering backlog](docs/ROADMAP-100.md).

## 📍 Status

Built phase by phase ([plan](docs/PLAN.md) · [progress](docs/PROGRESS.md) · [architecture](docs/ARCHITECTURE.md) · [decisions](docs/adr/) · [lessons learned](docs/LESSONS.md) · [roadmap](docs/ROADMAP.md)). Done: P0–P14 (decision engine, target system and sources, the full pipeline with 11 MCP servers, triage and RCA, fix planning and the e2e tier, PRs and post-merge watch, dashboard, feedback loop, agent harness, observability and cost controls, the evaluation harness, cross-repo hand-off), P16's Langfuse integration and P17's public site; a three-seed run of the catalog with a fix round and a decider ablation (both arms turned out LLM-decided); a clone that runs every test and rebuilds the report without the private repo; five real open-source bugs; four attempts to widen narrow fixes; a bisect proof of the culprit commit; a GitHub App for labeled issues on any repository it is installed on; one guarded `Workspace` for all host access to a run's worktree; an install cache shared across runs; two more catalog bugs (a concurrency race and a data migration); and a baseline agent arm, built but not yet run. Measured and parked, off by default: P15's context-engineering switches and the model-based fix-width checks ([parked](docs/ROADMAP.md#parked-2026-10-14)).

**Next** ([roadmap](docs/ROADMAP.md)): the baseline arm and BUG-026/027 live, for a plan-vs-plain-agent comparison; the GitHub App on a first real repository; live runs of the call-variation check with all its parts and of the bisect proof, and more real bugs — other languages, larger repos, reports that define or decorate methods — to test it on code it was not designed from; then decide whether to turn it on · prove or rework Clef (D01 triage and D14 test tier first) · LiteLLM and local models. Everything that went wrong on the way, and what fixed it: [lessons learned](docs/LESSONS.md).

<br>

<div align="center">
<sub>
Independent open-source project, inspired by the talk <i>“MCP-Powered Crash Investigation”</i> (Kriti Dangi, Uber, AGNTCon + MCPCon Japan 2026).<br>
Not affiliated with Uber, Cloudflare, OpenAI, Groq, OpenRouter or any other company named here; logos are trademarks of their owners and indicate integrations only.<br>
Vitals and BugDrop are this project's own stand-ins for crash analytics and in-app bug reporting.
</sub>
</div>
