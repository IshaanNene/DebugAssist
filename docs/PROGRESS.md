# Progress

| Phase | Status | Date |
|---|---|---|
| P0–P2b Scaffold, decision engine, target system, sources and catalog | ✅ done | 2026-10-04 |
| P3–P12 Walking skeleton through observability, guardrails and privacy | ✅ done | 2026-10-05 |
| P13 Evaluation harness and ablations | ✅ done | 2026-10-07 |
| P14 Cross-repo hand-off · fix quality · P15 context engineering · P16 Langfuse · P17 site | ✅ done / measured | 2026-10-10 |
| Three-seed full run · fix round · Clef vs no-Clef ablation · cloneable repo | ✅ done | 2026-10-11 → 14 |
| Real open-source bugs (five) · fix-width experiments: prompt rules (reverted), second reproduction, callers check, call variations (off) · bisect proof (off) | ✅ done | 2026-10-14 → 16 |
| GitHub App (labeled issues on installed repositories → comment + draft PR) | built, not live | 2026-10-16 |
| Audit fixes: sandbox trust boundary, credentials, dev stack, App contract, write gate ([below](#audit-fixes-2026-10-16)) | ✅ done (container flags not run under Docker yet) | 2026-10-16 |
| Site redesign: tokens, type, receipts, run console, new home page, Lab notebook ([below](#site-redesign-foundations-and-the-home-page-2026-10-25)) | ✅ done (P0–P2) | 2026-10-25 |
| Next level, Phase 0: hermetic tests, truthful ship reasons, scoring fixes, doctor, cloud sweeps ([below](#next-level-phase-0-make-the-basics-true-2026-11-07--done-offline)) | ✅ done (cloud sweep not run) | 2026-11-07 |
| Site rebuild: paper and drafting style, square everywhere, system diagrams, chapter pages ([below](#site-rebuild-drafting-style-and-diagrams-2026-11-07)) | ✅ done | 2026-11-07 |
| Honest metrics: correct fixes over every attempt, wrong approvals, real bugs first ([below](#honest-metrics-2026-12-25)) | ✅ done, no new runs | 2026-12-25 |
| P18 Evaluation at scale, prove or rework Clef | open — see [ROADMAP.md](ROADMAP.md) | |

The current design is in [PLAN.md](PLAN.md); P0–P11 below run oldest first; everything after runs newest first, down to P12.

## P0 — Plan & scaffold (2026-10-04)

**Done**
- `docs/SPEC.md` (verbatim), `docs/PLAN.md` with review amendments A1–A10 (OpenRouter gpt-oss-120b instead of Claude; LangChain `create_agent` harness; LLMDecider baseline via system-one-adapter).
- uv workspace (Python 3.13) with `debugassist-core` and `debugassist-decisions` packages under the shared `debugassist.*` namespace.
- `debugassist.core.settings`: per-integration run modes (`live`/`mock`/`replay`) resolved from credentials or `DA_MODE_*`.
- Tooling: ruff, pyright strict, pytest (+asyncio), pre-commit (incl. a hook that refuses `.env`), GitHub Actions CI (mock mode, no secrets).
- `infra/docker-compose.yml` with profiles `core` (Postgres 17, Redis 8, MinIO), `obs` (Jaeger 2.21, Loki 3.7, Prometheus 3.15, Phoenix 20.19), `flags` (Unleash 8.2), `faults` (Toxiproxy 2.12). All healthy locally, ~0.85 GB RAM.
- Live verification: Clef and Clef-flash on Workers AI return 200 inside Cloudflare's `{"result": …}` envelope; fixtures in `packages/decisions/tests/fixtures/workers_ai/`.
- Cloudflare Claude Code plugin installed (`cloudflare@cloudflare`).
- `CLAUDE.md`, ADRs 0001–0006.

**Verify**
```
make bootstrap && make check
make up && make ps
make clef-smoke
```

**Open items**
- Jira Cloud live mode also needs `JIRA_BASE_URL` and `JIRA_EMAIL`.
- Slack: mock inbox (no workspace given).
- GitHub token for the demo repos (`GITHUB_TOKEN`, fine-grained PAT) needed by P2a/P3; `gh` CLI auth is used to create the repos.

## P1 — Decision engine (2026-10-04)

**Done**
- `debugassist.decisions.schema`: Pydantic request/response models enforcing every documented limit (1–64 questions, id regex, 2–255 options, 2–10 levels, required instructions, ≤4 images of PNG/JPEG/WebP data URLs, 13 MiB body); envelope unwrap; response-vs-request consistency checks.
- `images`: auto-resize/re-encode to ≤16 MP and ≤4 MiB each, ≤8 MiB total.
- Backends: `WorkersAIClef` (retries on 429/5xx/timeouts with backoff+jitter, no retry on 4xx), `LLMDecider` (gpt-oss-120b via `system-one-adapter`, OpenRouter host pinning), `LocalClef` (optional, HF `joint_schema_model.py`), `MockDecider` (deterministic, overridable). Circuit breaker + `FallbackBackend`.
- 18 versioned templates (D01–D18) with `$param` options, `foreach` per-item questions, two-stage high cardinality (D12); policy bands; LLM second opinion on escalation.
- `CompactState` token budgeting; `DecisionEngine` with chunking beyond 64 questions; decision ledger (`debugassist.core.ledger`, SQLite dev / Postgres verified).
- CLI: `debugassist decide | templates | modes`. Docs: `docs/decisions.md`.
- Tests: 75 mock-mode tests (conformance, limits, retries, breaker, chunking, two-stage, ledger, CLI) + 3 live tests (Clef, Clef-flash, LLM baseline) — all passing. Live fixtures: success for both models and three real error responses (400 missing field, 422 model mismatch, 422 one-option choice).

**Verify**
```
make check                                   # mock mode
DA_LIVE_TESTS=1 uv run pytest packages/decisions/tests/test_live.py
uv run debugassist decide D05 --state '{"error":"TypeError at routeDeepLink","flag":"notif_router_v2 5%"}'
```

**Findings**
- OpenRouter default routing for gpt-oss-120b sometimes returns whitespace-padded or unparseable structured output; pinning hosts + `require_parameters` fixed it in testing.
- macOS: every file created inside a dot-directory under `~/Desktop` gets the hidden flag, and Python 3.13 skips hidden `.pth` files (editable installs vanish). Fix: `make sync` installs a `sitecustomize.py` path hook, and uv now uses its managed CPython (Homebrew's Python ships its own `sitecustomize`). Moving the repo out of `~/Desktop` would also avoid it.
- Template packaging for wheels/PEX is deferred to P11 (templates are read from `packages/decisions/templates/`).

## P2a — Target system + telemetry (2026-10-04)

**Done**
- `IshaanNene/miniride-services` (private, v1.4.0): gateway (Node/TS GraphQL Yoga), dispatch (FastAPI + SQLAlchemy 2.0 + Postgres), payments (Go). Unit tests (gateway 5, dispatch 7, payments 6), `scripts/integration.sh`, Dockerfiles with healthchecks, CI, CODEOWNERS, `.DebugAssist/pipeline.yaml`.
- `IshaanNene/miniride-client` (public, v1.4.0): React 19 PWA — booking flow, notification center + launch-from-push deep links (router v1/v2 behind `notif_router_v2`), visibility-aware ETA poller, idempotent ride requests with timeout retries, OpenFeature/Unleash flags, OTel fetch tracing, batched analytics, crash screen. 18 vitest tests, 2 Playwright E2E tests, CI, CODEOWNERS, `.DebugAssist/pipeline.yaml`.
- Both repos added as submodules under `targets/`; `configs/catalog.yaml` (7 teams, on-call rotations, service → path ownership).
- Compose profile `target` (client, gateway, dispatch, payments) + OTel Collector (traces → Jaeger, logs → Loki OTLP, metrics → Prometheus remote write); Unleash dev tokens + `make flags` bootstrap (`notif_router_v2`, `surge_pricing` at 0% gradual rollout).
- Verified live: booking via Playwright; one trace spans miniride-client → gateway → dispatch (incl. SQL spans); gateway GraphQL operation logs and dispatch/payments logs in Loki; dispatch/payments/HTTP metrics in Prometheus.
- `docs/ARCHITECTURE.md` with the stand-in mapping table.

**Verify**
```
make up && make flags
make e2e                                              # Playwright: book a ride, open from push
bash targets/miniride-services/scripts/integration.sh
open http://localhost:8080  http://localhost:16686    # book a ride, then find the trace in Jaeger
```

**Findings**
- Jaeger 2.21 serves only the v3 query API, which streams one JSON document per trace.
- `opentelemetry-instrumentation-sqlalchemy` silently skips SQLAlchemy 2.1 → pinned 2.0.x.
- Node ESM apps need `module.register("@opentelemetry/instrumentation/hook.mjs")` or pino/graphql are never instrumented.
- Go: `resource.NewWithAttributes(semconv.SchemaURL, …)` conflicts with the SDK default schema → `NewSchemaless`.
- TypeScript pinned to 6.0.3 (typescript-eslint does not support TS 7 yet).

## P2b — Sources, catalog, simulator (2026-10-04)

**Done**
- **Vitals** (service + browser/Python/Go/Node SDKs), **BugDrop** (service + browser SDK with reporter UI), **incidents** service — compose profile `sources`; `debugassist.core.redaction` (shared PII redactor).
- MiniRide integrated both SDKs (client v1.5.0 → v1.5.2, services v1.5.0 → v1.5.1, each with `scripts/release.sh`); service versions now come from their manifests.
- `groundtruth/`: 8 bugs (TS ×5 incl. gateway, Python, Go, infra) with regression patches, reference fixes and hidden tests; `debugassist scenario verify` passes for all 8.
- `debugassist scenario inject|trigger|reset|verify|list|status`, `make trigger BUG=…`, `make reset-scenario WIPE=1`, `make verify-scenarios`, `make traffic`, `make load` (Locust), `make sync-sdks`.
- Simulator: Playwright fleet with device/locale personas, CDP latency/throughput, packet-loss retransmits, background emulation (Page Visibility API + page clock fast-forward), push launches, bug reports with generated attachments (OS battery panel).
- Tests: 137 Python + 10 SDK (vitest) + target repos (client 18 + 3 E2E, gateway 7, dispatch 8, payments 4 packages).

**Acceptance (measured on the local stack, 2026-10-04)**
- `make trigger BUG=001` → BugDrop BD-1001 with app screenshot + battery-panel attachment, 6 log rings (500 analytics events, 498 of them `eta_background_tick`), UI-state timeline with a 17.0-minute hidden interval; Vitals `background_cpu` issue (~215 wakeups/s, v1.6.0).
- `make trigger BUG=002` (240 sessions, 25% on the previous release) → Vitals crash group `TypeError … 'riderId'`, symbolicated to `routeV2 (src/notifications/router.ts:27)`; `notif_router_v2` exposed in 6.7% of all sessions vs 100% of crashing sessions; only v1.6.1 affected.
- All other scenarios (003–008) produce their discovery signals (see ARCHITECTURE.md table).

**Findings / fixes along the way**
- JS busy time understates a hot loop of cheap ticks (2.5% busy at ~250 wakeups/s): Vitals now flags sustained background **wakeups** as well as busy time.
- BugDrop lost reports from blank screens (empty screenshot → 415); SDK now captures the page and skips invalid images.
- Gateway threw `SyntaxError` on non-JSON upstream 500s (fixed in services v1.5.1).
- Weak-network duplicates only reproduce with packet loss, not latency alone (as in the talk's airport case).
- **Mistake, corrected:** a `git push --tags` in the target repos published local scenario tags (v1.6.0–1.6.4, v1.6.6); they were deleted from GitHub within minutes. Rule added to CLAUDE.md.
- DebugAssist is a public repo, so `groundtruth/` is public; isolation from agents is enforced at the sandbox (P3/P12), with a leak test on every regression patch.

## P3 — Walking skeleton (2026-10-04 → 05) — done

**Done**
- Fixed LangGraph pipeline (`debugassist run <VIT-id|latest>`): ingest → triage (D01, CODEOWNERS, Jira) → context collector (evidence bundle from 4 MCP servers) → RCA agent (D05) → mitigation (D11, policy-gated flag rollback) → reproduce + fix agents → validate → ship gate (D16) → PR + Jira. Checkpointed; `--resume <run> [--from-node fix]` restarts from a step without redoing earlier ones.
- MCP servers (FastMCP, stdio): code-search, crash-analytics, feature-flags (two-proportion z-test for flag ↔ crash correlation), git-history (previous release, commit window, bisect candidates).
- `LLMRunner` seam: `AgentRunner` (LangChain `create_agent` on OpenRouter, sandboxed coding tools, MCP tools, `submit_result` validated in the loop), `CassetteRunner` (replay), `ScriptedRunner` (mock; fixtures in `packages/llm/scripted/push-crash/`, derived from the live run below).
- Sandbox: git worktree per run + `docker run --network none` for commands; bash/path/egress guards; write policy (`configs/policies/writes.yaml`) with an audit log.
- Integrations: Jira Cloud (create/dedup by label, comment, transition, idempotent PR link, snapshot), GitHub (push to `debugassist/*`, open/update PR), Slack mock.
- Model is configuration (PLAN A11): capabilities and prices come from OpenRouter's `/models` (`core.openrouter`); structured output uses function calling when a model has no `response_format`.
- `debugassist report [run]` renders a run as one HTML page; `make demo-push-crash` (keyless), `make report`, `make screenshots`.
- Lint and pyright strict at 0 errors; 188 tests pass (live tests skipped without `DA_LIVE_TESTS=1`).

**Measured (live run `20261004-090058-vit-1001`, Nemotron 3 Ultra free via OpenRouter, Clef on Workers AI)**
- RCA correct: `routeV2` reads `state.session!.riderId` before hydration; suspect commit `d1f5020e1ab3` (removed `await whenHydrated()`); 8 claims, each citing evidence; 4 turns.
- Reproduction test fails on v1.6.1 with the production error; fix = one line (`await whenHydrated()`); failing-before exit 1, passing-after exit 0, suite exit 0.
- Clef: 4 decisions (D01 act, D05 act, D11 act → rollback dry-run, D16 escalate → draft PR), $0.00058 total. LLM: 264k tokens, $0 (free model). Final resumed run 294 s.
- Draft PR https://github.com/IshaanNene/miniride-client/pull/1 and Jira SCRUM-6 (In Review, PR linked).
- Mock mode: the same scenario end to end in 32 s with no keys.

**Done since (2026-10-04 evening)**
- Re-run on paid Nemotron 3 Ultra (OpenRouter) from the fix step: reproduction test fails on v1.6.1 with the production error, fix passes it, suite and the repo's lint/typecheck pass; the ship gate chose a ready PR. PR #1 now passes the target repo's CI (`client`, GitGuardian). That final run: $0.18, about 6 minutes end to end.
- Live agent progress and a watchdog (time limit per step, repeated-call detection, logged retries); the reproduction rule requires the production error (timeouts rejected); the fix step may repair a broken test while every check re-proves the contract.
- Run screenshots 08–18 (report, PR, diff, checks, Jira) in `docs/screenshots/`.

**Closed out (2026-10-05)**
- PII redaction before every LLM and Clef call (agent prompt, every tool result, Clef state), with tests that check what the model and the backend actually receive.
- Agents are nudged to submit two turns before their cap; PR #1 marked ready for review (the ship gate's decision); keyless demo fixtures refreshed from the final live run.
- Task list for the remaining phases: `docs/TASKS.md`.

**GroqCloud (added 2026-10-04, PLAN A12 / ADR 0007)**
- Works live on the free plan: agent tool calls, strict structured extraction and LLM-decider decisions with `openai/gpt-oss-120b`.
- Free-plan limits (8K tokens/min incl. part of the output cap, 200K/day) are too tight for the reproduce/fix agents so far: with ~5K input tokens per request they cannot keep the buggy code, the store and an example test in view, and re-read files instead of finishing. Three attempts on VIT-1001 ended without a reproducing test (one test was written but passed on the buggy release and was never submitted). Budget handling, dropped-step notes and recovery from Groq-rejected turns are in place; the paid Dev tier or OpenRouter credits remove the constraint.
- Bug found on the way: after a PR, the fix step reset the sandbox to the bot branch (which holds the previous fix) instead of the release tag, so reproduction ran against fixed code. Fixed.

**Findings / fixes along the way**
- Paid OpenRouter models returned 402: the account has no credits (the $50 is a key cap). Switched to the free model (PLAN A11).
- OpenRouter keeps queued requests alive with whitespace, so HTTP read timeouts never fire: every model call now has a 300 s wall-clock bound and backoff retries; daily-quota 429s fail fast.
- **Bug, fixed:** agents created inside a pipeline node inherited the pipeline's checkpointer and thread, so a resume or retry reloaded a stale agent. Agents now run with `checkpointer=False`.
- Step limit was ~3 graph steps per turn but a turn takes ~5; agents were cut off early and their transcripts lost. Now 6/turn + 20, and state is streamed so failures keep the transcript.
- Earlier gpt-oss runs: a symptom-suppressing fix (optional chaining), a test asserting the buggy behaviour, and a test-only draft PR. The ship gate now requires a verified reproduction and a source change; the reproduce step rejects tests that don't fail or don't exist.
- Duplicate Jira ticket SCRUM-5 from an early run (dedup by label added since).

## P4 — All 11 MCP servers (2026-10-05)

**Done**
- Seven new servers: bug-reports (BugDrop), jira, tracing (Jaeger v3), logging (Loki), incidents, releases, metrics-profiles — 11 servers and 55 tools in total, all started over stdio and listed in a smoke test; every tool called against the live stack.
- Shared rules: evidence IDs on every result, pagination and result caps, PII redaction, read-only by default; writes (`jira.*`, flag rollback) go through `gated_write` → policy + audit log, dry-run by default (`jira.link` added to the policy).
- Pruning where the talk asks for it: logs collapse into templates with counts and first/last times, errors first (2,000 gateway lines → 3 groups in a live check); traces come back summarized (critical path, error spans, slowest spans) and searches go per entry operation so health checks can't crowd out real traffic.
- `.mcp.json` for Claude Code / Desktop; `docs/mcp.md`; 15 recorded live responses (`tests/fixtures/live`, scanned for secrets) and offline tests that replay them.

**Findings**
- Health checks every few seconds filled Jaeger's "latest N traces" window, so filtering after the fetch returned nothing; searching per server-side operation fixed it.
- The log template masked `13` but not `13ms` (no word boundary), so timing-only differences didn't collapse; fixed with a test.
- The new servers are not yet wired into the agents' tool lists; P5/P6 (collector, evidence loop, subagents) decide which agent gets which server.

## P5 — Triage + context collector (2026-10-05) — done

**Done**
- BugDrop reports are first-class issues: `debugassist run BD-1001` ingests the report (description, device, flags, network, files) and triages it (owner by Clef when there is no stack).
- D2 dedup at triage over open Vitals issues and recent BugDrop reports (plus "none"). A confident duplicate is commented on the existing ticket and the run stops (`status: duplicate`) instead of starting a second investigation.
- Collector (`pipeline/collector.py`): core evidence always kept; optional windows — the session, its perf samples, the linked trace, logs from each service in the 10 minutes around the event (`query_logs(around=…)`), active incidents, dependency status, version adoption, and for reports their log rings — scored by D3 and kept by action then score within a 12k-token budget. What was pruned (with scores and why) stays in the run state. Each source is isolated, so one being down is a note, not a failed run.
- D4: Clef vision questions over a report's images (blank screen, error dialog, which screen, abnormal battery use); the findings become evidence and the decision is in the ledger.
- The run summary now shows dedup, evidence kept/pruned, screenshot findings, and **which backend made the decisions** (with the reason for any fallback).

**Verified** with the keyless pipeline on VIT-1001 (17 kept / 2 pruned) and BD-1001 (13 kept, D4 ran), plus unit tests for D3 budget selection and the duplicate path.

**Live Clef check (after the token's IP filter was widened):**
- D4 on BD-1001's screenshot: screen `search` (correct — the "Where to?" home screen), blank p=0.08 (correct, the rider had reopened the app), abnormal battery p=0.007 (correct, no battery screenshot).
- D2 on BD-1001: VIT-1001 at p=0.61 → escalate band, run continued — a fair call: same symptom, but that rider had the flag off.
- D3 on VIT-1001: kept the crashing session and version adoption; pruned backend logs, OS/city breakdowns, incidents and dependency status — right for a client-side race.
- **Bug found and fixed:** D2 marked VIT-1001 (the original crash) as a duplicate of BD-1001, a report filed 1.5 hours later. Candidates are now only issues opened *before* the one being triaged; the earliest is canonical.
- D3 pruned more than the budget required; leftover budget now goes to windows scored "background" or better.
- Earlier the token was IP-restricted to an old address and every call returned 401 with a silent fallback; the run summary now reports the decision backend.

## P6 — Root cause, D5–D10 (2026-10-05) — done

**Done** (`pipeline/rca.py`, `configs/subagents.yaml`)
- D10 sets the RCA agent's reasoning effort by difficulty; non-actionable categories (incident, third party, device) get a short routed RCA with no fan-out and go straight to the ship gate.
- D6 evidence loop before the agent (at most 2 rounds): Clef decides whether more data is needed and from which source — related BugDrop reports, related Vitals issues, incidents, each service's logs around the event, session perf, last-good/first-bad. Each fetch is deterministic code, and a source already offered is not offered again.
- D7 picks up to 4 of 10 specialised subagents. Each gets only its slice of the evidence and a few MCP servers, runs in parallel with tight limits (8 turns, 12 tool calls, $0.10, 300 s), and returns findings with evidence IDs that the RCA agent consolidates.
- D8 checks the RCA agent's last 12 tool calls every 6 calls: continue, warn (a note is injected) or stop early.
- D9 grounds each claim separately against the evidence it cites. Supported claims are kept, unverified ones are flagged, unsupported ones are dropped (and listed in the run state). A citation to an ID no source returned is dropped without a model call.

**Live results**
- BUG-002 (VIT-1001): names `notif_router_v2` and the hydration race; subagents code-localizer, crash-correlator and commit-bisector; D9 kept 6 claims and flagged 1; about $0.03.
- BUG-001 (BD-1002, run `20261005-055140-bd-1002`, $0.12): "`refreshLocally()` does not update `this.last.at`, so each tick re-schedules with near-zero delay: ~286 wakeups/s while hidden" — `src/eta/poller.ts`. Subagents perf-profiler, log-analyst, trace-analyst and screenshot-analyst. D9: 8 supported, 1 unverified (p=0.65), 0 dropped, including the ~17 minutes hidden (0.99) and the code mechanism (0.97).
- Miss: that run named the file's initial commit as the suspect instead of the refactor that introduced the defect (an earlier run got it right). BugDrop reports have no last-good/first-bad window yet; P7's localization (D12) should close this.

**Findings**
- D9 at first dropped true claims for two reasons:
  - Batching every claim with all cited evidence into one Clef state lost track of which evidence belonged to which claim. True claims scored 0.03–0.27 batched and 0.87–0.99 alone, with a false control at 0.007. Fixed with one call per claim.
  - The evidence was truncated: tool results were kept only as 600-character previews, and lookups were capped at 1,500 characters. Tool calls that return an evidence ID now keep up to 6,000 characters for grounding.
- Evidence IDs for fetched items had used Python `hash()`, which changes between processes; they now use `evidence_id()`.
- Tests: `test_rca.py` covers per-claim grounding (and that each call sees only its own citations), the fuller tool text, D7 ordering and cap, and the D6 loop.

## P7 — Mitigation, fix, validation, D11–D15 (2026-10-05) — done, one acceptance item partly met

**Done** (`pipeline/fixplan.py`, `pipeline/e2e.py`, fix/validate nodes)
- Fix plan, decided once before the first attempt:
  - D12 localization: code lists candidate functions from the RCA location, stack frames, files the RCA mentions, files changed in the release that introduced the bug, and callers of what the RCA names. Clef picks the location (two-stage when there are more than 40).
  - The commits in that release window that touched the chosen file are listed for the fix agent and the run summary. This closes P6's suspect-commit gap.
  - D13 strategy: "needs a human" escalates at the ship gate; "flag only" skips the fix only if the flag really was rolled back.
  - D14 tier: the ladder starts at the chosen tier, climbs, then falls back to the cheaper tiers. E2E is left out when it can't run.
- E2E tier: the agent writes a Playwright spec and checks it with a `run_e2e` tool. The pipeline builds the worktree in the network-less sandbox (cached by source state) and runs the spec in the official Playwright image on an internal Docker network that reaches only the MiniRide backends (no internet; verified). The captured environment (reported network profile, device, flag exposure from the report or crash event) is emulated with `e2e/support/emulate.ts` (CDP network/CPU throttling, visibility, flag overrides, script-time metric), which ships with the test.
- Failing-before / passing-after, the suite and the repo's CI checks run per tier. `--resume` now continues a run stopped by `--until`.
- Mitigation reports a flag already at 0% instead of a pointless dry-run rollback.

**Live results** (GitHub/Jira/Slack mocked, stopped after validate)
- BUG-001 (BD-1002): D12 → `EtaPoller.refreshLocally`; window commit `8d0f4fa` (the right one); D13 lifecycle/backgrounding. Unit test of ticks while hidden fails on the release and passes with the fix; suite and CI checks green. Fix stage about $0.06.
- BUG-002 (VIT-1001): D11 rollback p=0.955 with z=10.9 (dry-run). D12 → `routeV2` of 41 candidates (two-stage); window commit `d1f5020`. D14 chose E2E; it did not reproduce, the ladder fell back to unit, and the unit test failed and then passed with the fix; suite and CI checks green. About $0.26.
- BUG-003 (BD-1003, reporter on 2g / rtt 1950 ms / 250 kbps): RCA right (fresh idempotency key per retry); D12 → `requestRide`; window commit `c811fa9`. Playwright E2E with the reporter's network fails on the release. Both fix attempts reused the key but kept the 3 s timeout, so on that network every attempt still times out and the E2E still fails. **Validation not passed.** About $0.60.

**Findings**
- Two-stage D12 sent `path::function` as Clef question ids; Clef only accepts `[A-Za-z0-9_.-]`. Fixed with opaque ids and a test through the real engine.
- Vitals crashes carry the flag exposure on the event, not a report; the captured environment now reads both. Without it, the E2E ran with the flag off and could not reproduce.
- Without a way to run its spec, the E2E agent only "submitted" at the turn cap and got one rejection with no turns left; `run_e2e` fixed that.
- Playwright's attachment listings buried the error; they are stripped.
- The scratch dir first chosen (`.debugassist/`) collides with the tracked `.DebugAssist/` on macOS (case-insensitive); it is now `.da-e2e/`.

## P8 — Ship gate, PR / Jira / chat, post-merge watch, D16–D17 (2026-10-05) — done

**Done**
- **Chat replaces Slack** (the user's workspace isn't free): `integrations/chat.py`.
  - A Discord channel webhook (`DISCORD_WEBHOOK_URL`, `DA_MODE_CHAT`), checked against Discord's docs: `?wait=true`, content ≤ 2,000 chars, ≤ 10 embeds.
  - Otherwise the local mock inbox (`.data/mock/chat/inbox.jsonl`).
  - Text is PII-redacted and `allowed_mentions` is empty. Every message goes through the write gate and the audit log, and a chat outage never fails a run.
- **PR description from the `pr-authoring` skill**: its template block fixes the sections, and empty sections drop out with their heading. The PR now shows:
  - links to the Vitals issue or BugDrop report and the ticket;
  - the commit that introduced the bug, found in the release window;
  - every claim with its evidence IDs and grounding mark;
  - mitigation stats;
  - a test-proof table (tier, failing before, passing after, suite, CI checks) and "draft" when validation did not pass;
  - risk and rollback.
- **Links back to the source issue**: Vitals and BugDrop gained `POST …/links` (stored once per URL and shown on their pages), and BugDrop reports gained a status. The PR and ticket are linked after shipping, and the report moves to `in_progress`.
- **Post-merge watch (D17)**: the graph's last node leaves a run with a PR in `watching`. `debugassist watch <run>` then checks, in order:
  - merged (GitHub when live);
  - deployed (`make deploy REF=…` records `.data/deploys.jsonl`);
  - enough sessions since the deploy;
  - the issue's rate in equal windows before and after the deploy (new Vitals `/api/stats`; BugDrop reports per session).

  D17 then decides to resolve, keep watching or reopen, and code acts: Vitals or BugDrop resolved, Jira moved to Done (or back to In Progress), a rolled-back flag restored only with approval, and a chat message.

**Verified**
- Keyless BUG-002 demo end to end: dry-run rollback (5%→0%), verified unit fix, mock PR with the new body, PR linked on VIT-1001, chat to on-call, run left `watching` ($0).
- `make deploy` of the bot branch, the push-tap scenario and normal traffic, then `debugassist watch`: affected-session rate **0.025 (480 sessions) → 0.0 (260 sessions)**. Live Clef D17 `close_issue` p=0.96; VIT-1001 resolved, ticket → Done, chat sent. No flag restore (the rollback was a dry run).
- Discord has not been exercised live: there is no webhook URL yet. The payload is tested against a mock transport.

**Findings**
- The keyless demo stopped after RCA: new decisions shifted the mock's pseudo-random answers and D5 came out non-actionable. The demo now pins category, rollback, strategy, tier and ship outcome (still labelled mock).
- The first watch attempt tried to comment on mock ticket `MOCK-1` in the real Jira (404, nothing written) because it rebuilt integrations from `.env`. The watch now uses the run's own backends (mock ticket → mock Jira, mock PR → mock GitHub), and Jira errors are reported per action instead of aborting.

## P9 — Dashboard (2026-10-05) — done

**Done**
- **API** (`packages/api`, FastAPI on :8400, `make api`): a read layer over what runs leave on disk (state, node updates, agent logs, E2E artifacts), the decision ledger (read-only SQLite), the chat inbox and feedback. It also joins Vitals issues and BugDrop reports with their latest run. `GET /api/runs/{id}/stream` pushes graph changes and new agent calls as server-sent events until the run stops. Placed under `packages/` to follow the workspace convention (PLAN sketched `apps/api`).
- **Dashboard** (`apps/dashboard`, Next.js 16 App Router + Tailwind 4 + React Flow 12, `make dashboard`), built against the docs bundled with Next 16 (async `params`, generated `PageProps`, dynamic rendering). Screens:
  - Inbox: issues with priority, severity, owner and on-call; Clef D1 probabilities on hover; the latest run.
  - Issue / RCA: root cause on the left (category and confidence, location, window commit, flag, key facts with grounding badges, mitigation, fix and PR); evidence timeline and evidence list on the right; 👍/👎 with a comment, per RCA and per claim.
  - Run view: the fixed plan as a React Flow graph (deterministic gray, LLM blue, Clef amber) with subagent lanes, live over SSE; every agent call; the decision ledger (probability bar against thresholds, band, action, backend, latency, cost); turns and cost per LLM node.
  - PR panel: diff, validation proof, Playwright artifacts.
  - Metrics: pipeline outcomes per LLM mode, and per-decision volume, bands, backends, latency and $/1k. Accuracy and Brier appear only once outcomes are labelled.
  - Marketplace: skills with token footprint, agent types, subagents, templates.
  - Chat inbox.
- No web fonts are fetched, so it builds offline. CI gained a dashboard job (typecheck, lint, build).

**Verified** in the browser against the live stack and real runs:
- Inbox with all five issues.
- BUG-001's run (graph, four subagent lanes, 77 agent calls, the ledger including D12–D14), its RCA page and window commit.
- BUG-002's PR panel (diff and proof), Metrics and Marketplace.
- A mock run watched live: nodes advanced from `fix` to `open_pr` without a reload, then the page refreshed its ledger when the stream ended.
- No console errors. API tests: 8.

**Not yet**
- Diff fixer, Ask AI and Open-in-machine are shown disabled (P10).
- The Phoenix link opens the project, not the run (runs don't emit traces yet).
- Metrics shows no accuracy or calibration until P11 labels decisions.
- Mock runs are badged "scripted, not evidence" in Metrics.

## P10 — Post-PR features and the feedback loop, D18 (2026-10-05) — done

**Done**
- **Diff fixer** (`pipeline/postpr.py`, `debugassist fix-diff`, PR-panel box): an agent revises the committed fix in the run's sandbox per one instruction. The same fix contract is re-proved — now factored out as `nodes.fix_contract_problem` — before it commits, pushes to the bot branch and comments on the PR (policy-gated). From the dashboard it runs as a background job (`POST /api/runs/{id}/diff-fix`, polled).
- **Ask AI** (`debugassist ask`, PR-panel chat): seeded with the RCA, claims, timeline, evidence, fix and proof. Only evidence IDs that exist are kept as citations; invented ones are reported. Sessions are JSONL and resumable. A message marked as a correction goes through D18.
- **Open in your machine** (`debugassist open`, button): writes a devcontainer and a compose override for the run's worktree, pinned to the bad release and the fix branch, with the user's flags and the failing test, and returns a `vscode://` link.
- **D18 feedback loop** (`pipeline/feedback.py`, run in the background when a reaction arrives):
  - A bare 👍/👎 labels the ledger rows behind what was rated (RCA → D05; claim → its D09 check), so Metrics can show accuracy and Brier.
  - Comments are classified: root cause / location → labels and the prompt-improvement log; fix approach / style → the lesson appended to the fix skill on a local `debugassist/skill-…` branch with a marketplace PR record; other → the owner in chat.
- The fix step now loads the skills its agent type lists (`skills: {fix: [web-client-fixes]}`). The new `web-client-fixes` skill holds generic conventions only, so no catalog fixes leak into prompts.

**Verified (live LLM and live Clef; mocked GitHub for the demo PR)**
- **Diff fixer** on the BUG-002 demo PR, CLI and the dashboard's job path: two revisions committed after re-validation (`7ac88bc`, `2465792`), pushed and commented on the mock PR. About $0.03 each.
- **Ask AI** on BUG-001 and BUG-002: correct, cited answers for about $0.005.
- **D18:**
  - A style correction was classified `style` (p=0.94) → proposal branch `debugassist/skill-web-client-fixes-ed21a0cc` with the lesson.
  - A fix-approach correction scored p=0.595, under τ=0.6 → escalated to the on-call in chat, as designed.
  - A 👍 on a BUG-001 claim labelled its D09 row (`correct: true`).
- Tests: 6 new pipeline tests and 1 API test.

**Findings**
- The contract check reverted "the source change" with `git diff HEAD`. Once a fix is committed (diff fixer), HEAD already contains it, so every revision was rejected as "no longer reproduces". It now diffs against the release tag.
- Claim ↔ D09 matching compared against `json.dumps` output, which escapes quotes and non-ASCII characters. It now compares instruction text.
- A new run on the same issue reuses the bot branch and removes the older run's worktree; Open-in-machine reports this instead of failing.
- A proposal cut from HEAD can't see an uncommitted skill; it falls back to the working copy (after this commit, proposals are one-line patches).

## P11 — Harness (2026-10-05) — done

**Done** (`packages/harness`)
- **Agent types** (`configs/agent_types/*.yaml`, validated by a Pydantic model): `web-crash`, `backend-error`, `perf-regression`, `user-bug-report`. Each sets per-node limits, MCP servers and skills; preferred subagents; the validation ladder; its runtime image; and the marketplace ref. Resolution order: `--agent-type`, then the most specific match on source, kind, repo and language, then the target repo's `default_agent_type`, then web-crash. The type is chosen at ingest and re-applied on resume.
- **Marketplace**: exactly five plugins, each with a `plugin.yaml` (owners, version) and skills: `pr-authoring`, `test-planning`, `web-client-fixes`, `backend-fixes`, `perf-and-battery`.
  - It is fetched at a pinned git ref into `.data/marketplace/<sha>` (`working` means this checkout; `DA_MARKETPLACE_REF` overrides).
  - `make lint-skills` checks the plugin count, frontmatter, listings, per-node token budgets, and references to bug ids or ground truth.
  - `CONTRIBUTING-SKILLS.md` explains how to add skills and domains.
- **Progressive disclosure**: a node's prompt lists skills by name and description; the agent calls `load_skill(name)` for a body, within the node's token budget. Used by classify_rca, reproduce, fix and the diff fixer.
- **Domain extensions**: `marketplace/domains/{rider,dispatch,payments,platform}` with owners and components. Domain subagents join the pool D7 picks from (merged with the agent type's preferences); knowledge-base docs are loadable as `kb/<domain>/<doc>`. The KB was checked against the code (two docs corrected).
- **Packaging and launching**:
  - `debugassist harness pex <type>` builds a Linux PEX from the locked workspace in a `python:3.13-slim` container and stores it in MinIO under `pex/<type>/<commit>[-dirty].pex`.
  - `harness image <type>` builds the runtime image (Python, git, Docker CLI, PEX).
  - `harness run <issue>` runs the pipeline in the type's container: on the compose network, with the checkout mounted at the same path (`DEBUGASSIST_ROOT`), the Docker socket for sandboxes, service names via env, and the host's `DA_*` settings passed through.
  - Redis + Arq: `harness enqueue`, `make worker`, `POST /api/runs`.
- Decision templates ship inside the wheel; MCP servers start through the PEX (`PEX_MODULE`) when packaged; service URLs in deps and nodes are env-driven.

**Verified**
- `make lint-skills` is clean (5 plugins, 5 skills, 4 domains; at most ~580 tokens per node).
- The resolver picks the right type for each issue shape.
- PEX built (102 MB) and uploaded; image `debugassist/runtime-perf-regression` built (619 MB).
- **In the container**, a live RCA of VIT-1002: the harness resolved `perf-regression` itself (kind `perf`). Subagents used MCP tools, and the RCA agent loaded `perf-and-battery` and `kb/rider/module-map` on demand. Result: `src/eta/poller.ts → refreshLocally`, commit `8d0f4fa`. $0.08.
- **Worker**: an enqueued VIT-1002 was processed by a burst worker in its runtime container.
- 277 tests (8 harness, 1 runner).

**Findings**
- The first PEX build copied the whole checkout. Files under `targets/` failed with "Resource deadlock avoided": the checkout is on an **iCloud-synced Desktop**, which leaves unreadable placeholders and `* 2` conflict copies. The build now copies only the Python workspace.
- Inside a PEX, file-relative paths (repo root, decision templates) and `python -m` for MCP servers don't work. Fixed with `DEBUGASSIST_ROOT`, templates packaged into the wheel, and `PEX_MODULE`.
- Docker Desktop here has no host networking, so the runtime container joins the compose network and uses service names; links shown to people stay on localhost.
- Skills were written by someone who has seen the bug catalog (generic guidance only, linted). P13 evaluations should include a skills-off ablation. One perf hint close to a catalog fix was removed.
- D1 named `dispatch` as owner of a client perf issue (VIT-1002) — a triage-quality item for P13.

## Site rebuild: drafting style and diagrams (2026-11-07)

Plan and decisions: [SITE-REDESIGN.md](SITE-REDESIGN.md#rebuild-2026-11-07). The 2026-10-25 redesign was rejected
in review as text dumped into dark boxes with no diagrams.

- Paper by default with a Day/Night switch; drafting frames, hatched margins, graph paper, square corners
  everywhere, no glow or gradients; the yellow highlighter back on headlines.
- Five diagrams drawn from the code and config: inputs/outputs (Fig. 1), the scroll-pinned isometric pipeline,
  the clickable LangGraph node graph with real step times from run `20261007-042922-vit-1001` (Fig. 3), the
  signal-to-write system map (Fig. 4), the exploded isometric layers.
- Home sections: hero, principle, pipeline, a real run, system, results, safety, start, FAQ. `Features.tsx` removed;
  `Loop.tsx` and `Architecture.tsx` restored from the original site with theme tokens.
- Checked: typecheck, lint, static build; desktop, phone width (no horizontal scroll) and Night in the browser.

- Follow-up the same day: Night removed; diagrams and the run console drawn in ink by shape instead of colour; six
  chapter pages added (`/system`, `/pipeline`, `/decisions`, `/run`, `/safety`, `/design` with a page per ADR),
  rendered at build time from the decision templates, `docs/mcp.md`, `writes.yaml`, `docs/THREAT-MODEL.md` and
  `docs/adr/`; then four more: `/discovery` (intake paths, sources, triage, discovery-to-answer medians over 24
  runs in `evals/reports/2026-11-07`), `/testbed`, `/repo` and `/lessons`; then `/clef` (why a decision model, how it runs, and where the bet
  stands: Clef beats the LLM decider on none of the five replayed decisions, rules win on two) and `/stories` (case
  files from the lessons log). Checked: typecheck, lint, static build,
  every route at desktop and phone width.
- Every chapter page now carries two figures (`components/Draw.tsx`, `components/figs.tsx`), each drawn from a repo
  doc, config or report; on phones each becomes its numbered steps. Checked: no clipped frames at 1440 px, no
  horizontal scroll at 375 px.
- Figure shapes follow flowchart / data-flow conventions (decision, store, document, outside party, stack); ADR
  pages carry two figures; the remaining colours and looping animations are gone. Checked: no clipped frames at
  1024, 1280 and 1440 px, no horizontal scroll at 375 px, all ten ADR pages.
- Colour restored site-wide, and figures coloured by meaning (Clef amber, LLM violet, holds green, broke red,
  outcome yellow) with a colour key under each drawing.
- Drafting pass on every figure: closed shapes, no labels on lines or under boxes, the release graph and App scope
  redrawn, the answer-key figure in swimlanes, the isometric System layers and Pipeline loop redrawn flat, a paper
  404. Checked: no clipped frames or horizontal scroll at 375, 1280 and 1440 px on all fifteen routes checked.
- Numbers no longer count up from zero: a screenshot or a throttled frame caught the Lab notebook headline at
  2% and $0.000. Every figure now renders its report value at once (checked against `evals/reports/2026-11-07/report.md`).
- Two pages for a reviewer: `/costs/` (per-run cost with the LLM/Clef split, time to a root cause, Clef latency
  p50–p95 per decision, the per-agent caps read from `configs/`, what happens when a dependency fails) and
  `/limits/` (six limitations, each with its evidence, meaning and what would change it: Clef vs the LLM decider,
  decisions that lose to rules, sample sizes with a 95% Wilson interval, fixes that pass their own test but not the
  hidden one, the self-built catalog, unsupported claims). Every number is computed at build time in
  `apps/site/src/lib/ops.ts` from the latest report and configs.
- Error bars on the Lab notebook (and the home page summary): each headline rate carries its 95% Wilson interval
  and n, drawn on a 0–100% track; re-run panels give the counts behind each rate and the interval after; the
  decision replay gives the interval of each row's best score; the real-bug totals their intervals. The Clef
  ablation reports the paired difference per lane with a 95% bootstrap interval over bugs (seeded, so every build
  draws the same): it includes zero on all four lanes.
- `/run/` Fig. 1: the featured run (VIT-1001) as a swimlane sequence — each step in the lane of whoever did the
  work (code, LLM agents), each labelled decision under the step its template names, as the ledger recorded it
  (backend, probability, right or wrong) with Clef's answer to the same decision from the E1 replay, and the steps
  again on their true clock. Read from `run-timings.json`, `evals/ledger/decisions.jsonl` and `evals/runs/e1/`.
- **Found while building it, then traced (2026-11-07): Clef answered none of the evaluation's decisions.** The
  ledger snapshot records all 889 labelled decisions — 603 from `routed` (Clef) runs — with the LLM's model, a field
  taken from the response itself, so the pre-P3-17 `last_backend` naming cannot explain it. Decision spend per run is
  the same with and without Clef configured ($0.0041 vs $0.0044). The E1 replay went through the same
  `FallbackBackend`: Workers AI bills input tokens only, so clef-flash/clef cost for one request should be exactly
  0.375; the recorded ratio has a median of 1.006 and ranges 0.59–1.48 (the LLM's input+output pricing). Most likely
  cause, from these notes: the token's 401 from this machine (P5; 2026-10-14) — the runs did not keep the fallback
  reason. So the replay's Clef columns and the `no-clef` ablation compare the LLM with itself. README and site
  reworded (Why Clef gains a "Clef never answered" section computed by `lib/ops.ts` `clefReach()`; Results,
  Limitations, the run sequence and the figures relabelled); the generated reports under `evals/reports/` are left
  as written. To measure Clef: fix the token, make eval runs fail on fallback, check the ledger records
  `workers_ai`, rerun replay and ablation.

**Not done**: `/runs`, ⌘K and OG images (P3–P4).

## Honest metrics (2026-12-25)

No model calls: the saved runs, counted differently (`evals/reports/2026-12-25`; `results.csv` is unchanged).

- **Correct fix** (`score.correct_fix`) is the main result: every attempt at a bug that needs a fix, and a run that
  escalated or made no fix is a miss. `hidden_tests_pass` skipped those runs, so the catalog sweep read 74% where 37 of
  56 attempts (66%) were right. **Wrong approval** (`score.wrong_approval`): of the fixes the pipeline validated, those
  that fail the hidden tests or patch a bug that wasn't ours: 15/52 on the catalog, 3/14 on the real bugs.
- **One sweep of one version is the headline** (`full-d7cf020`). The site and README card used to replace eight bugs'
  cells with a re-run made after fixing their failures; that re-run now has its own panel (correct fixes 2/8 → 4/9).
- **Phase 1 arms amended before any run.** `p1-pipeline` and `p1-routed` compared arms on `hidden_tests_pass`, which
  drops every pair where either arm gave up and so favoured the pipeline over the plain agent. They use `correct_fix`
  now; `registered` is the time of the change.
- **Site and README** lead with the five real bugs next to the no-model control, give 95% ranges, say the live demo
  needs the private services repository, and say "a decider" where they said Clef decides.
- The latest report again carries the context, call-variation and bisect replays (missing since 2026-11-07), copied
  from `evals/reports/2026-10-16`.

## Next level, Phase 0: make the basics true (2026-11-07) — done, offline

From an outside review of `06cc79d` (811 passed, 1 failed). The phase list is in the review; this is its Phase 0.

- **Hermetic tests.** `openrouter._catalog` bound `CACHE` as a default argument, so the contract test's monkeypatch
  was ignored and `model_info` fetched openrouter.ai (the test failed offline). It now reads `CACHE` at call time.
  The root `conftest.py` refuses outbound connections and DNS lookups in every test not marked `live` (loopback and
  unix sockets allowed) and fails the test even when the code swallows the error; OpenRouter's catalog is an empty
  per-test file. The full suite found no other Python-level network call. Child processes are not covered.
- **Truthful ship outcomes.** `Ship.reason`: `not_our_code`, `flag_config`, `no_fix`, `repro_failed`,
  `no_source_change`, `needs_human`. The GitHub App comment, the Jira note and the chat message are built from it
  (`nodes.ship.explain`); only `not_our_code` says "outside this repository's code". D16's `escalate` is kept when
  there is no verified reproduction. `test_the_comment_carries_the_marker_the_cause_and_the_pr` asserted the old text
  for an own_code state; it now asserts the reproduction message. `test_ship_reasons.py`: category × reproduction ×
  D16 → outcome, reason, comment (13 rows), plus tests-only changes, fix-plan skips and a flag rollback.
- **Scoring.** `validated` counts only where the catalog expects a fix (`score.fix_success`; rows carry
  `expects_fix`). 7 saved rows had validated a "fix" for a not-our-bug case: BUG-006 ×3 and BUG-025 ×1 in
  full-d7cf020, BUG-006 ×3 in earlier sweeps. Negative discovery times (5 rows, all BUG-001, −131 s to −831 s) came
  from BugDrop storing the client's `created_at`: the battery-drain scenario runs the device clock 17 simulated
  minutes ahead. BugDrop now dates a report no later than its receipt (the log bundle keeps the device clock); the
  scorer drops a negative duration and keeps `discovery_clock_skew_s`. `eval rescore` applies these row-level rules
  when a run's state is gone (it is gone for every saved run on this clone), and the report lists scorer changes.
  Rescored all 37 eval dirs (only `expects_fix`, `discovery_*` changed); `evals/reports/2026-11-07/`:
  full-d7cf020 validated 0.703 → 0.649 per seed; time to RCA 528 → 556 s; decisions and E1 CSVs unchanged.
- **Invariants.** 54 runtime `assert`s outside tests raise `core.invariants.InvariantError`; ruff S101 is on
  outside tests, `conftest.py` and the hidden tests.
- **Prompts.** `test_profile.py`: every prompt retargeted by `profile.for_issue` (RCA and each subagent) loses
  "MiniRide" for an issue with `about`, and is unchanged otherwise.
- **Environment.** `make doctor` fails when the repo or a parent is synced (a File Provider xattr, as iCloud
  Desktop & Documents sets, or a Dropbox/OneDrive/CloudStorage/Mobile Documents folder) or the disk is over 90% used.
  On this machine both fail today: `~/Desktop` is iCloud-synced and the disk is at 90%.
  `.github/workflows/eval-sweep.yml`: a manual sweep on a GitHub runner; secrets `OPEN_ROUTER_API_KEY` and
  `SUBMODULES_TOKEN` (read access to both target repos); LLM decider by default (the Clef token is IP-restricted);
  `--max-usd` and `--reserve-usd` as inputs; `evals/runs/` uploaded as an artifact; nothing pushed.

**Verify**: `make check` → 840 passed, 6 skipped (live); ruff and pyright 0 errors. `make coverage` → total 78.8%
(floor 76), pipeline 77% (floor 74).

**Not verified**: the eval-sweep workflow has not run (no secrets set; it spends money). Whether the full stack
fits a standard runner's memory and disk is the open question.

## Site redesign: foundations and the home page (2026-10-25)

Plan: [SITE-REDESIGN.md](SITE-REDESIGN.md). The old site wore a borrowed dev-tool template (paper and corner
brackets, hatching, a yellow highlighter, isometric slabs, Geist and Inter, a logo marquee) on one 16,800 px page.

- **Run timings into the report**: `debugassist eval timings [--report <dir>]` writes `run-timings.json` next to a
  report's `results.csv`, from each run's node files (`nodes/NN-<node>.json`: kind and ms, a repeated step listed
  twice); `debugassist eval report` now writes it too. Generated for 2026-10-16: 255 runs, none missing. The site
  still reads only `evals/reports`.
- **Tokens and type**: night and day themes from one set of `light-dark()` tokens; the site follows the system
  setting, an Auto / Night / Day toggle pins one (no flash on load). Archivo (claims, width axis), Martian Mono
  (evidence) and Newsreader Italic (caveats) replace Geist and Inter. Every text colour is at least 4.5:1.
- **Receipt**: figures open their source (file, row, field, raw value) in a popover built on the platform's Popover
  API and CSS anchor positioning. Base UI was tried first and dropped: 45 KB gzipped for one popover.
- **Home page**: a live run console in the hero replays VIT-1001 on its real step timings (clock, phase bands,
  actor-coloured bars, Clef diamonds, findings, totals with receipts); then the three actors, a flat four-phase
  pipeline, a layered architecture, features, a results summary, and a Safety section rendered from
  `configs/policies/writes.yaml` at build time. The isometric `Loop` and `Architecture` components are gone.
- **`/results` (Lab notebook)**: the dense evaluation tables moved here unchanged: Clef against the LLM decider, real
  open-source bugs, bisect proofs, fix-width attempts, token experiments.
- Measured on the static build: home page 11,300 px tall at 1440 px wide (was 16,800); first-load JS 177.4 KB
  gzipped (was 175.8). No horizontal overflow at 375 px.

**Verify**
```
uv run --no-sync pytest -q packages/evals/tests/test_timings.py
pnpm --dir apps/site lint && pnpm --dir apps/site typecheck && pnpm --dir apps/site build
make dashboard   # or: pnpm --dir apps/site dev → http://localhost:3300
```

**Open items**
- The day theme was spot-checked on the hero only; the sections below it need a pass.
- Features cards and the integrations, start and FAQ sections were restyled, not redesigned.
- The plan's 120 KB JS budget is below React and Next.js alone (~126 KB); the budget is now the site's own share.
- Phases P3 (`/runs` pages) and P4 (⌘K, OG images, CI checks) are not started.

## Runtime images scanned for critical CVEs (2026-10-20)

- `make image-scan [AGENT_TYPES=…]` builds each agent type's runtime image from the working tree and runs
  `scripts/image_scan.sh`: Trivy, failing on CRITICAL vulnerabilities that have a fixed version. CI runs it for all
  five agent types on every push and PR (`.github/workflows/image-scan.yml`, called from `ci.yml`) and weekly,
  since an image can turn vulnerable without a change here. Accepted findings: `infra/runtime/trivyignore`, one CVE
  per line with why and a review date (none today).
- Trivy itself is the supply-chain risk: in March 2026 its release and 76 of 77 `trivy-action` tags were replaced with
  credential stealers (CVE-2026-33634). So no action: the script downloads the v0.75.0 tarball (released three weeks
  before) and checks it against a SHA-256 committed in the script; a re-pointed tag or swapped asset fails.
- First scan: one fixable critical — the docker CLI 28.5.1 in the image is built with Go 1.24.8 (CVE-2025-68121,
  TLS session resumption skips certificate checks). Docker CLI 29.8.2 scans clean and still talks to the host's
  daemon (API 1.51). The 28.5.1 image was kept long enough to confirm the script exits 1 on it.
- Python packages inside the PEX are a zip the scanner does not open; the `audit` job's pip-audit covers them.

## Baseline agent arm, built (2026-10-20)

- `debugassist baseline <issue>` (`pipeline/baseline.py`) and the eval config `baseline`: what any agent would get
  and nothing the plan adds. The same intake; a worktree at the shipped release with dependencies installed; one
  agent with the evidence tools (MCP servers) the agent type gives the RCA step plus file and shell tools; the RCA's
  and the fix's turn, tool-call and budget limits added together; a generic on-call prompt. No evidence bundle,
  triage, decisions, subagents, grounding check, reproduce-then-fix contract, validation or ship gate.
- One concession, so services bugs reported from the app are not lost on a technicality: when the agent names a
  root cause in the other MiniRide repository without changing code, the pipeline's own `crossrepo.retarget` moves
  its worktree there and it continues once, told what it found.
- It runs through the pipeline's node wrapper (state files, tracing, run values for the code tools) and writes the
  pipeline's run format, so `evals.score` grades it unchanged — RCA verdict, outcome, hidden tests on its final
  worktree. `validated` is always false; the outcome is draft_pr with a change, rca_only without.
- Tested offline with a scripted agent on toy repositories (limits, tools, prompt fencing, the hand-off, scoring).
  Not run live yet: the estimate for 27 bugs × 3 seeds is $2.11 at the pipeline's average run cost.

## Catalog: a concurrency bug and a data-migration bug (2026-10-19)

- **BUG-026** (dispatch, P1). "perf(dispatch): answer an empty market without the routing delay" picks the nearest free
  driver first and routes it afterwards, so a sold-out city gets its 409 at once. The driver is marked busy only after
  the 800 ms routing work: riders who book in the same city within that time are matched with the same driver. The
  reference fix claims the driver with `UPDATE … WHERE busy_ride_id IS NULL` and tries the next one when it lost.
  The base release has the same read-then-write, but its window is milliseconds; the hidden test sends four riders
  100 ms apart, which fails on the regression 5/5 and passes on the base 5/5.
- **BUG-027** (dispatch, P0). "feat(dispatch): drivers can go offline" adds `drivers.online`, a startup migration and a
  driver-status endpoint, with a test that passes. The migration adds the column without a default, so every driver
  already in a deployed database is NULL and matching (`online IS TRUE`) finds nobody: every booking in every city
  gets "no drivers available". Fresh databases seed `online = TRUE`, so CI cannot see it. The hidden tests start from
  the previous release's table with drivers in it, and from one the buggy migration already touched; the reference
  fix adds the default and backfills NULLs.
- `debugassist scenario verify BUG-026 BUG-027`: both pass. Not yet triggered in the stack (`make trigger`) or run
  through the pipeline live; README's evaluation numbers are still the 25-bug runs.

## Install cache shared across runs (2026-10-19)

- `Sandbox.install` keys a fresh worktree's install by image, setup command, component and the bytes of every tracked
  manifest and lockfile (`package.json`, `pnpm-lock.yaml`, `uv.lock`, `go.sum`, …). A hit copies the cached dependency
  directories into the worktree; a miss installs and stores them under `.data/install-cache/<key>`. Saved only from a
  fresh worktree right after its install, so an agent's commands never reach the cache; restores are clones or full
  copies, never hard links, so a run that writes into `node_modules` changes only its own copy (tested). LRU with 8
  entries (`DA_INSTALL_CACHE_MAX`); `DA_INSTALL_CACHE=0` for repositories whose install builds from source.
- Measured with `scripts/measure_install_cache.py` (`evals/reports/install-cache.json`), worktrees outside iCloud:

  | repo | install | restore | entry |
  |---|---|---|---|
  | semver (Python, uv) | 3.5 s | 0.3 s | 21 MB |
  | go-runewidth (Go) | 1.5 s | 0.0 s | 2 MB |
  | radashi (TypeScript, pnpm) | 9.4 s | 1.9 s | 285 MB |

  Every suite passes offline after the restore, as after the install. These installs are small; the saving grows
  with the dependency tree and the network. miniride-client was not measured: iCloud Drive had evicted 96 of its git
  objects, and with the disk 97% full did not bring them back, so `git worktree add` stalled.

## One `Workspace` for a run's worktree (2026-10-19)

- `core.workspace.Workspace(root)`: `git`, `show`, `has_ref`, `status`, `dirty`, `apply`, `reset`, `branch`; `read`,
  `write`, `remove`, `is_file`, `glob`, `walk`. Git goes through `hostgit`, paths through `guards.confine` (a refused
  path reads as absent to queries and raises on reads and writes), walks never follow a symlink. `remove` deletes a
  planted symlink itself, never its target.
- Every pipeline module, the sandbox and both GitHub clients reach run worktrees through it. Two reads had bypassed
  the guards: `usages.collect` (`git grep` hits, a tracked symlink out of the worktree was read) and `fixplan` (the
  file the RCA names). `test_workspace_only` keeps new code from adding a git call, a worktree join or a walk of its
  own; `app_intake` and `retention` keep `hostgit` for host checkouts that are not run worktrees.
- 796 tests pass; pyright strict and ruff clean.

## `pipeline/nodes.py` split into a package (2026-10-19)

- 1,862 lines into `pipeline/nodes/`: `intake` (N0), `triage` (N1), `context` (N2), `classify` (N3), `mitigation`
  (N4), `fixing` (N5), `checks` (second reproduction, call variations, bisect), `validation` (N6, D15), `ship` (N7),
  `pr` (N8, N9); `common` and `testing` for shared helpers. Done by script: every definition moved unchanged, 40
  underscore helpers given public names (strict pyright), every old name still exported from the package.
- Tests: patches of `_sandbox` and `ROOT` now go to each node module (`nodes.MODULES`); the typing ratchet, the
  gated-writes scan and the `os.environ` scan read `pipeline/` recursively (they had been globbing one level and
  would have stopped checking the nodes). 792 tests pass, pyright strict clean.

## Dashboard API types from the OpenAPI schema (2026-10-19)

- `debugassist.api.schema` → `apps/dashboard/openapi.json` (sorted, stable); `openapi-typescript` 7.13.0 (pinned) →
  `apps/dashboard/src/lib/api-schema.ts`; `make api-types` / `pnpm api-types`. `types.ts` uses the generated
  `RunSummary`, `Health`, `HealthDeps`, `AppMetrics` (the hand-written `RunSummary` had drifted from the model).
- Drift: `test_openapi_schema_is_current` (Python, in `make check`) and a CI step regenerating the types and running
  `git diff --exit-code`. Checked that a stale schema fails the test and that the generated files survive the
  whitespace hooks unchanged. Dashboard typecheck and lint pass (its `node_modules` reinstalled after iCloud eviction).

## Real bugs in Go and TypeScript (2026-10-19) — four cases added, not yet run

- REAL-006 shopspring/decimal#461, REAL-007 mattn/go-runewidth#113 (Go); REAL-008 radashi#482, REAL-009 chrono#655
  (TypeScript). Each: a recent issue closed by a merged PR that adds a regression test; the report as the agent sees
  it, with the parts naming the cause or fix withheld and listed (radashi's title reworded); upstream's test files
  verbatim as hidden tests; checkout at the fix's parent with the fix and PR head unreachable.
- Verified twice: with local toolchains (Go 1.26, Node 22) and through `Sandbox` in the pipeline's images — the
  hidden tests fail on the release and pass with the upstream source diff applied; the full suites pass on the fix
  (decimal, runewidth, radashi 916, chrono 686).
- `packages/scenarios/tests/test_real_cases.py`: every case's answer key and input agree, hidden tests exist with
  commands, the checkout config has setup/test/test_one, and the report names neither the fixed file nor the fix.

## GitHub App (2026-10-16) — built, tested with a fake API and the mock; not live

- `integrations/github_app.py`: the app JWT (RS256), installation tokens (cached), installed repositories,
  labeled issues (PRs filtered out), comments; `AppRepoClient` pushes over HTTPS with the installation token;
  `GitHubAppMock` (`.data/mock/github-app/state.json`). Settings `GITHUB_APP_ID`, `GITHUB_APP_PRIVATE_KEY_PATH`,
  `GITHUB_APP_WEBHOOK_SECRET`, `GITHUB_APP_LABEL`, `DA_MODE_GITHUB_APP`.
- Policy: `app_installations: true` — an installed repository counts as allowed (ADR 0008; CLAUDE.md updated);
  bot branches and draft PRs as before; unreachable installation list → nothing extra allowed.
- `pipeline/app_intake.py`: `GHA:owner/repo#n` → checkout `targets/gh--owner--repo` at the default branch, tag
  `vapp-<sha>`, requires `.DebugAssist/pipeline.yaml`; `Issue.base_branch` / `app_issue`; the PR targets the default
  branch; the run comments its outcome on the issue (`app_comment`, policy-gated). `GitHubRouter` sends installed
  repositories through the app.
- `debugassist app status | poll [--once --dry]` (`pipeline/app_cli.py`); `POST /github/webhook` (signature-checked,
  queues labeled issues). Docs: `docs/github-app.md`.
- Tests: `test_github_app.py` (JWT, signatures, tokens and repositories against `httpx.MockTransport`, the policy),
  `test_github_app_intake.py` (intake, onboarding comment, poll de-duplication, the comment), the webhook in
  `test_api.py`. A mock smoke run of `app status` and `app poll --once --dry` checked out a local repository.

## Bisect proof (2026-10-16) — built, replayed, off by default

- `DA_BISECT=1` (eval config `no-clef-bisect`): `pipeline/bisect.py` runs the validated reproduction test back
  through history after validation — release tags at doubling distances until it passes, then `git bisect`; a
  commit is bad only with an exception the release run also raised, other failures are skipped; when the whole file
  never passes, each failing pytest case alone (`prove_by_case`). The worktree is restored (patch saved, nothing
  untracked deleted). State `bisect`, a "Bisected:" line in the PR body, eval columns `bisect`, `bisect_commit`,
  `bisect_agrees` (against the RCA's suspect). Tests: `test_bisect.py` (toy repos: found, narrowed, no good
  release, another exception skipped, by case).
- `debugassist eval replay-bisect [--cases]` (`evals/bisect_replay.py`): 30 earlier tests (3 more not applied).
  semver#484 → `d8813b6` (#462) in 3/3, last good 3.0.4, 4 steps, through one case each time; the RCA named #472.
  The other four: no good release in their history.
- On the way: iCloud had evicted 71 tracked files and much of `.venv` (tools hung); restored from git and rebuilt.

## Introspection comparison (2026-10-16)

- `callvariants.attribute_probes`: for each snippet-defined method reached through an instance, `__wrapped__`
  (identity), `__name__`, `__qualname__`, `__doc__`, `__module__` must match between class and instance access.
  `callvariants.run_check` is now shared by `validate` and `eval replay-variants`. Test: one more in
  `test_callvariants.py`; the toy decorator binds instance access with `types.MethodType`.
- Replay: 14/14 narrow REAL-001 fixes rejected (12 before), 20/20 good fixes and 5/5 upstream fixes pass. Designed
  after reading upstream's test (disclosed in README, notes, LESSONS). No live run: $0.01 of credit left.

## Library-call spellings and the variations replay (2026-10-16)

- `callvariants`: REPL sessions (`>>>`) read as code, a report's blocks as one session, earlier statements allowed
  to fail; library calls (non-stdlib imports and variables assigned from them) spelled at run time from
  `inspect.signature` — every argument by keyword, or by position; iterators compared by what they yield, reprs
  without addresses. Applies to all five real reports now. Tests: three more in `test_callvariants.py`.
- `debugassist eval replay-variants` (`evals/variants_replay.py`): no model; scratch checkouts in
  `.data/variants-replay/`, the repo's own setup, upstream fixes fetched from GitHub, earlier fixes from the run
  cassettes (test files and binaries left out). Rendered in the report as *Call variations, replayed*: upstream 5/5
  pass; 20/20 good fixes pass; 12/14 narrow fixes rejected. Replaces an earlier scratch-script count in the README.
- Found on the way: runs on parse captured `.pyc` and `.coverage` in the fix diff (the repo does not ignore them) —
  filed as a separate task.

## Call variations (2026-10-16) — built, measured, stops narrow fixes validating, off by default

- `DA_CALL_VARIANTS=1` (eval config `no-clef-variants`): `pipeline/callvariants.py` re-spells each call of a
  snippet-defined method in the report's Python code (keyword, mixed, through the instance or the class) as small
  probe programs; `validate` runs them in the sandbox with the fix, and any spelling that behaves differently from
  the reported one fails validation with the mismatches as feedback. Tests: `test_callvariants.py` (toy decorator
  with release, narrow and wide versions).
- Offline replay on the 12 earlier cachetools#435 fixes that passed validation (diffs from the run cassettes):
  rejects 11; upstream's fix passes every spelling.
- Arm `variants-4b1325c`, REAL-001 three seeds, $0.19: 4 fixes sent back; validated 1/3 (was 3/3); upstream's test
  0/3 (the remaining failures are `__wrapped__` and cache statistics). Not applicable to REAL-002..005.

## Callers check (2026-10-16) — built, measured, stricter but no effect on the outcome, off by default

- `DA_SECOND_REPRO=callers` (eval config `no-clef-callers`): the second reproduction's checker also sees the code's
  other uses, from `pipeline/usages.py` (git grep: root-cause function and class, then the report's code
  identifiers the repo defines, most specific first; docs and stubs, then tests, then source; the fault's file left
  out; 8,000 characters). Tests: `test_usages.py`, two more in `test_second_repro.py`.
- First arm (`callers-3e70718`) stopped after one run and discarded: the report was passed as JSON, so names came
  from its prose. Fixed in `0ed427d`.
- Arm `callers-0ed427d`, $0.26: REAL-001 three seeds — 3 fixes sent back, upstream's test 0/3 (the same two
  failures); BUG-003 three seeds — 0/2 hidden, one wrong root cause. The repo never calls the method with `self=`.
  Next (ROADMAP): a mechanical variation of the reported call, if more real bugs fail this way.

## Second reproduction (2026-10-15) — built, measured, no effect, off by default

- `DA_SECOND_REPRO=1` (eval config `no-clef-repro2`): after a fix passes its own reproduction, the suite and the CI
  checks, `validate` hides the fix and the fixing agent's tests, a separate agent (`reproduce_check_system.md`)
  writes a test from the report alone on the release, and the fix must pass it; a failure goes back to the fix step
  as validation feedback. No valid second test: the fix is not held to one, recorded as "unchecked". Eval rows carry
  `repro2` per validated attempt. Tests: `packages/pipeline/tests/test_second_repro.py` (throwaway git repo,
  scripted checker).
- First arm (`repro2-84efb0b`) stopped after two REAL-001 runs and discarded: `git ls-files` counted the checker's
  intent-to-add test as tracked, so every second test was dropped. Fixed in `f277379`.
- Arm `repro2-f277379`, $0.27: REAL-001 and BUG-003 three seeds each, BUG-009 three (one wrong root cause, one D13
  escalation). The second test passed all 7 fixes it checked; the hidden test passed 1/7. Not run on REAL-002..005
  (their fixes already pass upstream's tests; credit was about $0.9). Site, README, ROADMAP, LESSONS updated.

## Fix width by prompt (2026-10-15) — tried, no effect, reverted

- Two generic prompt rules (`7f15556`): the reproduction also guards the ordinary uses a fix must not break (keyword
  arguments, sibling inputs, the unit's signature, return type and attributes); the fix keeps the unit's contract.
  The keyword-argument example was written with cachetools#435 in mind.
- Arm `fixwidth-7f15556`, LLM decider, $0.41 in all: REAL-001..005 three seeds each (REAL-001 four — seed 1
  escalated at D05, and the resume ran seeds 2–4), BUG-003 and BUG-009 three each. Interrupted once by a session
  restart; resumed with `--start-seed`.
- Result: cachetools#435 upstream's test 0/3 runs that made a fix (0/3 before), failing the same two ways; all five
  9/12 (11/14 before); BUG-003 1/3, BUG-009 2/3. Five real-bug runs escalated before the fix at decisions that read
  only the RCA — decider variance. Prompts reverted; the arm is in the report and excluded from the headline, the
  site's grid and the README chart (`SIDE_ARMS`); the site and README say what was tried. Next steps: ROADMAP.

## Four more real open-source bugs (2026-10-14 → 15)

tkem/cachetools#440, python-semver#484, r1chardj0n3s/parse#249, more-itertools#1304, built like the first (frozen
issue, pruned checkout, the fix's location and regression test as the answer key; the semver hidden test adapted
because the issue accepts two outputs), each validated by hand before any agent run. Merged-PR fixes also check the
PR branch head is unreachable. Three runs each: root cause exact 12/12, upstream's test 11/12 (one semver run
escalated by D13). All five cases: root cause exact 15/15, fix validated 14/15, upstream's test 11/15. `eval real
--start-seed` reruns one interrupted seed. The site's real-bug section is one table; README › Real open-source bugs.

## A real open-source bug (2026-10-14)

tkem/cachetools#435 (`cachedmethod` through its class raises `AttributeError`; fixed upstream in #436) run through the
pipeline from a frozen GitHub issue, on the code it was filed against with history cut at the fix's parent. New: a
`github` issue source, `sources/github/issues/` (input) and `groundtruth/real/` (answer key, upstream's regression
test verbatim), `scenarios.real.prepare` (pruned checkout; refuses if the fix is reachable), a `github-issue` agent
type, repo-aware prompts (MiniRide prompts unchanged), a repo-declared single-test command, and `debugassist eval
real`. Two smoke runs found the hard-coded `uv run pytest` and a hidden-test path bug before the scored runs. Result,
three runs with the LLM decider (Clef 401 from this machine): root cause exact 3/3, fix validated 3/3, upstream's
regression test 0/3 — each fix handled the reported call but broke keyword access to the instance and `__wrapped__`.

## Parked the unfinished pieces (2026-10-14)

The four context-engineering switches, the untried P15 items, the Discord notifier and the P16 integration ideas
now sit in one table, ROADMAP › Parked, with their state and why they stopped. They stay in the code, off by
default; the "next" pointers that kept them open in P15 are closed.

## Review response: Clef stated honestly (2026-10-14)

An outside review asked whether Clef-routed decisions beat a plain LLM decider. They don't, by our own numbers:
the decision replay (E1) has Clef matching or trailing the LLM decider on accuracy, and rules winning on D01 triage
and D14 test tier; and a live `no-clef` arm (an LLM making every Clef decision, one seed, all 24 discovered bugs) scored root cause
right or close 0.75 vs 0.79 with Clef, exact 0.58 vs 0.64, fixes validated 0.78 vs 0.80, hidden tests 0.61 vs 0.67 —
a small edge for Clef, within noise, from single bugs in both directions. README and site now lead with
this ("Does Clef help? Not yet"), and the README has a Limitations section (synthetic bugs, same author for catalog
and skills, small samples, private submodule and IP-restricted Clef token, unfinished pieces).

## Fix round after the full run (2026-10-11) — done, tuning stopped

Eight generic RCA-prompt rules (`9c3114e`) and routing on the RCA's own category with flag rollbacks for rider
reports (`becdbde`, tests for every route), measured as `fixes-becdbde` on eight targeted bugs × 3 seeds plus four
regression checks ($0.44). Headline grid, each bug's latest three-seed run: root cause right or close 80%, exact 65%,
category 75%, code-bug fixes validated 81%, hidden tests 80%, median $0.014 per run. Per-bug before → after in the
[report notes](../evals/notes/2026-10-11.md). Results show misses in neutral grey (never red) on the site and README;
the grid marks bugs re-run after the fixes (•) and the panel compares them with the three-seed run.

## Three-seed full run (2026-10-11) — done

`make eval-full` on commit `d7cf020`: every catalog bug, three seeds, 74 counted runs, [report 2026-10-11](../evals/reports/2026-10-11/report.md).
Root cause right or close 80% (first one-seed run 64%), exact 61% (48%), category 72% (72%), code-bug fixes validated
86% (63%), hidden tests 74% (47%), median $0.016 per run. It is now the headline of the README card and the site.

- Harness: `docker compose` retries on DNS/registry errors with back-off (a network outage stopped the first
  half), and a stale worktree that git cannot delete is removed directly. Four rows excluded with reasons (BUG-015
  ×3 during the outage, rerun; BUG-013 seed 1, the worktree).
- Every remaining miss read run by run; the patterns and their generic fixes are in the report notes and
  ROADMAP "Next: what the full run found" — eight RCA-prompt rules and a routing fix, to be measured as their own arm.
- Site: hover on the architecture diagram explains each layer; scroll reveals use a `data-in` attribute (React
  rewrote `className` on hover and hid the legend); the pipeline diagram opens the current phase into its steps,
  coloured by what does the work (`fc004af`).

## Results review (2026-10-10)

**What was wrong with the results.** The headline grid (README card, site) was the first full run, on the code of
7 October. Of its misses, the services bugs reported from the app (BUG-013/014/015/019/020) were fixed by the
cross-repo hand-off and the Python sandbox failures (BUG-004/016) by the fix-quality round, but those were re-run
only on their own bugs, so the grid kept showing them as failures. Still open: CORS invisible from the client
(BUG-017), vendored-SDK defects treated as our code (BUG-022/025), and reproduction tests narrower than the bug
(BUG-003/009), plus one-seed noise.

**Done**
- Agent prompts (generic, no catalog hints): RCA checks ownership before settling a category — vendored code is
  third_party_lib and is routed, not patched; crashes with no app frame confined to one device/OS build are
  device_os; a generic transport failure with no server-side request points at the server's transport config
  (CORS, TLS, proxies). Reproduction tests cover every case of the mechanism and assert what the user needs, so a
  "fix" that returns nothing still fails.
- Seed-aware results: the site and README card take the latest whole-catalog arm as the headline and show each bug
  as a pass rate across seeds; until it exists, the grid states that it is the 7 October code. Misses are a muted
  hatched rose instead of alarm red (still labelled "no"). Context-engineering arms leave the results panels (they
  are compared in the Tokens section and the report).
- `make eval-full`: every bug, three seeds, on the current code, as `full-<commit>` (≈ $1.8). Cost estimates now
  use the configured model's past eval runs (they averaged in Nemotron runs and overstated a sweep ~4x).

**Not done:** the full re-run itself — the OpenRouter key is empty. *(Done 2026-10-11, below.)*

## P16 — Langfuse (2026-10-10) — done

**Done**
- `make langfuse`: self-hosted Langfuse v4 on :3200 (compose profile `langfuse`: web, worker, ClickHouse; Postgres, Redis and MinIO are the stack's own). A project and its API keys are created on first start (local-only dev credentials).
- `DA_TRACING=phoenix|langfuse|both|0` (`core/tracing.py`): the same OpenInference spans go to Phoenix, to Langfuse's OTLP endpoint (`/api/public/otel/v1/traces`, Basic auth, `x-langfuse-ingestion-version: 4`), or both. Each backend is used only when it answers; Langfuse also needs `LANGFUSE_PUBLIC_KEY` / `LANGFUSE_SECRET_KEY`.
- `debugassist eval langfuse --runs …` (`evals/langfuse_export.py`): each sweep becomes a Langfuse experiment (v4 replaced dataset runs), one item per scored run — input (the issue), output (the agent's root cause, outcome, validation), expected output from the catalog — with scores for root cause (1 / 0.5 / 0), category, validated, hidden tests, cost and turns. Ids are deterministic, so a re-export updates in place.
- The dashboard links a run's Langfuse trace next to Phoenix.

**Verified** (local Langfuse 4.56): the keyless demo run `20261010-104820-vit-1001` arrived as one trace of 57 observations (15 LLM generations, 7 tools, 7 agents) under its run id as session; the fix-quality and context-lean sweeps arrived as two experiments of 8 items, each with input, output, expected output and 5–6 scores, and a second export changed nothing but the names. A probe span with `DA_TRACING=both` reached Phoenix and Langfuse. `make check`: 362 tests.

**Findings**
- With `both`, the first version lost every Phoenix span: Phoenix's `TracerProvider.add_span_processor` removes its own exporter unless `replace_default_processor=False`. Caught by checking Phoenix after the demo run; regression test added.
- On v4 the v1 observations API returns 404 (`events_only` mode); read with `/api/public/v2/observations`.

## P15 — Context engineering: lean arm (2026-10-10) — measured, kept opt-in

**Done** (commits `8f1d596`, `1ae93f2`)
- `DA_CONTEXT=lean` (`core/ablation.py`), eval config `context-lean`: every file read (workspace and code-search MCP) is capped at 120 lines with a pointer to `outline_file`; `outline_file` lists symbols with line numbers (`core/outline.py`, TS/JS, Python, Go); long `run_command` output keeps failure lines and the last 40 lines, the full log behind `read_log`. Only offered in the lean arm, so the baseline's tool list and cache prefix are unchanged.
- `debugassist eval context --name <arm>` writes one audit per arm; the report renders them as *Context by arm*.
- Sandbox output decodes as UTF-8 with replacement (a stray byte no longer loses a command's result).

**Verified** (`evals/reports/2026-10-10`, the fix-quality bugs re-run, one seed): no token saving — input per run rose and `read_file`'s share went up (more, smaller reads); cost about level on a higher cache rate; outcomes within one-seed noise. See the report's arm and context tables.

**Findings**
- The first lean version applied the window only to range-less reads; agents always name a range, so it did nothing. Caught in the first run's transcript; that row is excluded.
- BUG-017's run took the e2e tier (D14) and three full-length fix attempts — most of the arm's token total. Read per-bug rows before averages.
- BUG-013 was wrong this time although the file it needed (110 lines) was read whole: run variance, not the cap.
- Next (ROADMAP P15): compaction with notes; repeated seeds.

**Clearing arm** (commits `86d7eb9`, `73ecbce`, `df04c0e`)
- `DA_CONTEXT=clear` (`llm/clearing.py`): once the tool output not yet cleared (beyond the newest three results) passes 4K tokens, every older result of 400+ characters becomes a one-line stub — tool, arguments, size, evidence id — in one batch; the boundary then stays until the threshold is crossed again, so the request prefix is identical between batches. Only the request changes, never the agent's state. Eval config `context-clear`.
- The threshold was chosen by replaying the fix-quality arm's saved transcripts (8K fired in 6 of 24 agents, 4K in 10, 2K in 19) after a first 8K sweep never fired; that row is excluded.
- The report's *Context by arm* table gains input per turn.
- The scenario wipe re-seeds the driver fleet: `gps_loss` had drained the located San Francisco drivers sweep by sweep until BUG-020 went undiscovered (two attempts excluded; rerun after the fix).

**Verified** (`evals/reports/2026-10-10`, same eight bugs): input per turn and per run down, cache hit rate down, cost about level; root cause right or close as in fix-quality; hidden-test passes lower, within one-seed noise. Kept opt-in.

**Compaction arm** (commits `8b22c87`, `d87ed09`; partial)
- `DA_CONTEXT=compact` (`llm/compaction.py`): once the steps older than the newest two pass 4K tokens, the same model folds them (and any earlier notes) into structured working notes; the model is sent task + notes + newest steps; sticky between compactions. The notes' model calls are added to the agent's cost and logged as `compact` events, which the context audit counts. Tool output stays fenced as untrusted for the summariser. Eval config `context-compact`.
- The first trigger counted the newest steps too and re-fired every turn (caught in the first run's events; that row excluded); fixed and re-tuned on the fix-quality transcripts (4K: 12 of 24 agents, 16 calls).

**Verified** (partial, BUG-004/013/014 before the OpenRouter key ran out): compaction fired about once per long agent and its notes kept file:line and evidence ids; input per turn matched the baseline; BUG-013 climbed three reproduction tiers and more than doubled the arm's total. Inconclusive; kept opt-in.

**Concise responses** (built; measured offline only — the OpenRouter key is empty)
- `DA_CONTEXT=concise` (`llm/concise.py`): tool results reach the model as compact JSON (MCP tools pretty-print with two-space indents), lists cut to the top 10 plus a count of the rest, long fields clipped (diffs and bodies to 1,500 chars, strings inside list items to 240), plain text to 30 lines. Evidence ids and top-level keys kept; reads, commands and skills untouched; the evidence store keeps the full result. Eval config `context-concise`.
- A pure function of tool name and output, so its effect was replayed on the fix-quality transcripts: about 5% less re-sent history, roughly 2–3% of input (clipped transcript entries counted as unchanged, so a lower bound). Next live sweep when there is credit.

## Fix quality (2026-10-10) — done

**Done** (commit `85cb379`; found by reading the failed runs of the cross-repo arm)
- **Python sandbox:** dispatch pins `python-preference = "only-managed"`, so uv downloaded its interpreter into the container's `$HOME` at install time and every later (offline) container had none — no dispatch test ever ran. `UV_PYTHON_INSTALL_DIR` now lives in the worktree.
- **Eval retry loop:** `--until validate` ended each run after its first validation, so no evaluated run ever got a second fix attempt. Eval runs stop after the ship gate (retries and the ship decision included; `outcome_ok` is now measured).
- **Edit tool:** a unique block that matches apart from indentation is applied and re-indented; a miss shows the closest lines; paths resolve repository- or component-relative (escapes still blocked, tested). A gateway fix had spent 14 of 20 turns on exact-match failures; across the 25-bug runs `edit_file` failed 51% of the time.
- **Report hygiene:** reports count only `openai/gpt-6-luna` runs; decision metrics and the replay use only decisions logged by the runs in the report.

**Verified** (`evals/reports/2026-10-10`, fix-quality arm, eight bugs): hidden tests passing 0 → 5 of those bugs (BUG-004, 013, 015, 016, 019); validated 75%; category right 8/8; turns per run 26.2 → 18.8 on the same bugs; ~$0.015 per run. `make check`: 339 tests.

**Findings**
- One seed is noisy: BUG-014 was solved end to end in the cross-repo arm and missed here (the RCA agent escalated without a location).
- BUG-020: fix planning's strategy decision (D13) chose "needs a human" (p = 0.9) for a contained one-function bug — a decision template to revisit.
- BUG-017 (CORS) still needs gateway-side evidence.

## P14 — Cross-repo investigation and hand-off (2026-10-10) — done

**Done**
- `pipeline/crossrepo.py`: investigation agents get read-only worktrees of every other target repo at its deployed release (`CODE_REPOS`). After RCA, if the location names another known target repo and the file exists there, the fix steps move: a new sandbox in that repo at its deployed release, the matching component and toolchain from its `.DebugAssist/pipeline.yaml`, and its default agent type; recorded as `run.handoff`.
- The RCA prompt says which repos exist and that where a bug is seen is not always where it lives (generic, no catalog hints).
- `debugassist eval context` (P15 audit): splits agents' input tokens into fixed prefix, re-sent tool results (per tool) and own messages. First audit: 53% re-sent tool results (`read_file` 32%), 35% prefix, 82% cache hits.
- Eval rows record `arm` and `commit`; reports group by arm. The README card shows a before → after panel for re-run arms.
- The LLM decider also retries connection errors.

**Verified** (`evals/reports/2026-10-10`, the six services bugs reported from the app): root cause right or close 0/6 → 5/6; BUG-014 (gateway payload) and BUG-019 (payments tariff) fixed end to end with hidden tests passing. `make check`: 336 tests.

**Findings**
- Three of the five correctly localised bugs got a fix that did not validate after the hand-off (one failed the gateway's typecheck) — fix quality in a second repo is the next item.
- BUG-017 (CORS) is invisible from the client: browsers report only `Failed to fetch`, so the agent never inspected the gateway's CORS settings. Needs gateway-side evidence (preflight logs) in the bundle.
- One run failed on a transient LLM-decider connection error; it is now retried, and the run was excluded and rerun.

## P13 — Evaluation harness + ablations (2026-10-07) — done

**Done**
- `packages/evals`: `debugassist eval estimate|run|label|replay|report`, `make eval`, `make eval-report`.
  - `run` triggers each bug once (reset → inject → scenario → discovery) and runs every configuration and seed on the same issue, with GitHub/Jira/chat forced to mock. It refuses when the estimate is above `--max-usd` (default 5).
  - `score`: RCA verdict (exact / directional / wrong) against the catalog location, expected outcome, hidden tests on a copy of the run's worktree, diff similarity to the reference fix, time and cost.
  - `labels`: deterministic correctness labels for D01, D05, D11, D12, D14 and D16 from ground truth, written to the ledger.
  - `metrics`: accuracy, Brier, reliability bins, ECE, latency and $/1k per decision. `replay` (E1) re-decides logged states with each Clef model and a rules baseline.
  - Ablation switches in `core/ablation.py`: `DA_DECIDER` (routed | clef | clef-flash | llm), `DA_ABLATE` (D3, D8, D9, D12, D14), `DA_LLM_SEED`.
- **Catalog: 25 bugs.** BUG-009..020 are code regressions in the client (TS), gateway (TS), dispatch (Python) and payments (Go): locale and currency edge cases, schema/field-name drift, a nil map, a tariff typo, dropped filters, CORS parsing and an ETA branch. Each is a natural-looking commit that passes the target repo's lint and tests, with a hidden test and a reference fix. BUG-021..025 are not our bug: carrier congestion with an SRE incident, a WebView-only crash, an ETA complaint about intended behaviour, a flag misconfiguration (rollback is the mitigation) and a bad vendored Vitals SDK sync (route to developer-platform).
- Simulator: `symptom_report` (riders look for one symptom and the first to notice reports it; optional network profile and always-report) and `device_crashes` (crash reports from a device we cannot emulate); `normal_traffic` takes a city, hold time and report text.

**Verified**
- `make verify-scenarios`: 25/25 (regression applies, hidden test fails on it, reference fix passes the repo's tests). `make check`: 328 tests.
- Discovery: every new bug's trigger was run on the live stack (inject → traffic) and produced a Vitals issue or BugDrop report (17/17 after the fixes below).

**Live evaluation (2026-10-07, `evals/reports/2026-10-07/report.md`)**
- All 25 bugs end to end on `openai/gpt-6-luna` (PLAN A13), one seed, ~$0.02 per run; a Nemotron arm (mostly RCA-only) from before the switch; an E1 replay of 149 labelled decisions across Clef, Clef-flash, the LLM decider and rules.
- Fixed on the way (each found by a live run): D2 dedup made the evaluator investigate a duplicate; mitigate acted on LLM free text as a flag name; OpenRouter routing (`require_parameters` + json_schema/seed/parallel_tool_calls) pinned Nemotron to one overloaded host; the LLM decider had no backoff and too few tokens; the Go sandbox's login shell dropped Go from PATH; the scorer credited client paths to services modules. Prompt-cache hits are now measured (79% on gpt-6-luna) and priced.
- Main finding: services bugs reported only through the app are localised in the client repo — next work item.

**Findings**
- Many first ideas for regressions were caught by the target repos' own lint or tests (deprecated `utcnow`, an analytics test without props, GraphQL coercing numeric strings, an idempotency-key test). Discarded: a catalog bug that CI catches is not realistic.
- First discovery sweep: 12/17. Fixed:
  - A render error inside a route is caught by react-router's error page, so it never reaches the app's crash handler or Vitals. Riders now treat that page as a crash and report it; BUG-009 and BUG-011 are discovered through BugDrop.
  - `normal_traffic` aborted when a crash killed a booking mid-flow; that is now the rider's outcome.
  - Flag injections now wait for propagation (services poll Unleash every 5 s); BUG-024's riders were quoting before the 100% rollout reached payments.
  - Concurrent bookings race onto the same free driver, so a market never fills up. BUG-015 books one rider at a time.
  - BUG-020 books a long trip (Ferry Building → SFO); the regression shows a few-minute countdown during a ~49-minute ride.
- Scoring earlier live runs: BUG-001's RCA is directional and the hidden test fails (the agent's fix still ticks every 5 s), and BUG-003 was classified with the wrong category.

## P12 — Observability, cost, guardrails, privacy (2026-10-05) — done

**Done**
- **Phoenix tracing** (`core/tracing.py`; arize-phoenix-otel + OpenInference). Each `debugassist run` is one trace:
  - a root AGENT span tagged with `session.id = run id`, so resumes group into one session;
  - a span per graph node;
  - the LangChain instrumentor's LLM and tool spans (MCP tools included);
  - Clef DECISION spans with the redacted input state, chosen values, p, band, action, backend and cost;
  - TOOL spans for sandbox commands (exit code, output tail) and AGENT spans for subagents.

  The trace id is saved on the run and the dashboard links straight to it. Tracing switches on when Phoenix answers and DA_TRACING≠0; otherwise every helper is a no-op (tests, CI).
- **Global run budget** (`pipeline/budget.py`): LLM spend (per node) plus Clef spend (ledger) against the agent type's `run_budget_usd`. An LLM node does not start once it is spent, and each agent's `max_budget_usd` (RCA, subagents, reproduce, fix) is lowered to what is left. The run view gains a "Cost by node" card (LLM nodes and Clef per decision).
- **Prompt-injection hygiene** (`core/untrusted.py`): issue titles, user reports, evidence, subagent findings, validation and test output, diffs and the Ask-AI context are fenced in `<untrusted_data source=…>` blocks; a closing tag inside the data cannot end the fence. The runner's system note says never to follow instructions inside them.
- **Fixtures** (`tests/fixtures/injection`: a malicious report with PII, injected log lines, a code comment addressed to AI agents) and 12 tests:
  - injected text appears only inside fences;
  - PII never reaches the model (email, phone, card, precise GPS, bearer key);
  - the commands it asks for are blocked (`git push origin main`, `curl … $(cat .env)`, `printenv`, `docker`, `gh`);
  - secret paths and escapes are refused;
  - the write policy denies pushing `main` or opening PRs elsewhere.

**Verified** — live run `20261005-122328-vit-1002` (perf-regression, $0.17): RCA → plan → unit reproduction → fix → validation passed (fails before, passes after, suite and CI checks). In Phoenix it is one trace of 413 spans: 40 LLM, 66 TOOL (26 sandbox commands; MCP `commit_details`, `find_references`, `query_logs`), 21 DECISION, 5 AGENT (run, classify_rca, fix, two subagents), plus every node. The deep link `…/projects/<id>/traces/<trace id>` resolves. 290 tests.

**Findings / not done**
- The instrumentor also traces each agent middleware hook (~280 CHAIN spans per run): noisy but harmless.
- Raw tool outputs inside Phoenix spans are not redacted. Phoenix is self-hosted and only LLM/Clef inputs leave the machine, which are redacted; an OpenInference TraceConfig could mask them if Phoenix ever runs remotely.

## Audit fixes (2026-10-16)

From the engineering audit of `87a07bf`. Every item has a regression test; `make check`: 491 passed, 3 live
skipped, also with dummy `GITHUB_TOKEN`, `GROQ_CLOUD_API`, `OPEN_ROUTER_API_KEY`, Cloudflare and Discord values
exported.

**Done**
- **P1-1 sandbox bypass** ([ADR 0009](adr/0009-worktree-is-untrusted.md)): `core.hostgit` for every host git call
  on a worktree (verified git dir, hooks and fsmonitor off; a swapped `.git` is refused, tested); containers run
  as the host user with `--cap-drop ALL`, `no-new-privileges`, `--pids-limit 512` and `.git` mounted read-only;
  `guards.walk_files` (no symlinks) for `grep`, `search_code` and the fix plan's reference scan.
- **P1-2 / P3-14 credentials**: the App token goes to git via `http.extraheader` in the environment (clone, fetch,
  push); node errors, the console line and span attributes are redacted (`redact_secrets`); redaction knows
  `gh[pousr]_`, `gsk_`, `ATATT…`, URL userinfo, Discord webhook tokens and `NAME_API_KEY=` / `…_TOKEN=` values.
- **P1-3 dev stack**: every published compose port is `127.0.0.1` (CI checks it), Redis has a password
  (`REDIS_PASSWORD`, default `debugassist-dev`), the Arq worker and pool use JSON, never pickle.
- **P2-4 webhook**: `X-GitHub-Delivery` must be a GUID; a repeated delivery id or body is dropped.
- **P2-5 draft only**: a ready PR only on the policy's own `repos`, enforced in the ship gate and again at PR time.
- **P2-6 flag rollback**: the node's decision (a human approval included) applies it through
  `feature_flags.apply_rollout`; the agent's MCP tool still needs a live policy; the audit records what happened.
- **P2-7 Jira**: every comment, transition and link goes through `PolicyGate.gated`.
- **P2-8 (part)**: the harness config comes from the release tag; a release without one is an error.
- **P2-10**: an exported `GITHUB_TOKEN` no longer makes GitHub live (it must be in `.env`, or `DA_MODE_GITHUB=live`);
  the root conftest hides every settings variable and `.env` from unit tests.
- **P2-12 poller**: comments and labeled issues read across pages; installations refreshed every 10 min; failed
  runs retried at 5 and 10 min, then a failure comment; webhook deliveries stay queued until their run ends; one
  repository's error no longer stops the poll.
- **P3-16 crash-safe "on the release" checks**: `pipeline.release.release_checkout()` runs every check against
  the release (failing-before, the fix contract, the second reproduction and its run with the fix) in a
  disposable `git worktree add --detach` at the release tag next to the run's worktree, with the chosen paths
  copied in as a patch (git reads them: a planted symlink is not followed) and the run's dependency dirs mounted
  at the same paths (`Sandbox.checkout`, `--ignored=matching`, symlinked dirs refused). The run's worktree is
  only read; a crash leaves the fix in place and the next check removes the stale checkout. No `git apply -R`
  is left in `pipeline/`; a validate resumed after the fix was committed proves the same against the tag.
- **P2-8 (second half)**: the reproduction test's passing-after run and the component suite run with only the
  source change and the new tests; pre-existing tests, the harness and test-runner config (`.DebugAssist/`,
  `conftest.py`, `pytest.ini`, `vitest|jest|playwright.config.*`, …), CI and lockfiles are as in the release.
  Diff paths are classified (source, new test, modified test, harness, CI, lockfile; `Validation.changes`); a
  protected class (`Validation.protected`) forces a draft PR in the ship gate and again at PR time, with a
  warning in the PR body. A reproduction written into an existing test file therefore also gives a draft.
- **P2-9 hermetic proof-path tests** (`packages/pipeline/tests/test_proof_path.py`): a toy repository (release
  tag + injected bug, the run worktree a linked worktree as in a real run), a `FakeSandbox` that runs the suite
  locally and scripted agents acting through the real workspace tools. Covers `fix`, `fix_contract_problem`,
  `_run_on_release`, `validate` (crash mid-check, resumed after commit, edited existing test, harness changes,
  second reproduction), `decide_retry`, `ship_gate`, `pr_and_notify`, and four graph runs through
  `build_graph(...).compile()` with an in-memory checkpointer (validated fix → PR, non-reproducing test →
  rca_only, weakened test → rejected, draft only; routed category → rca_only), ~0.6 s each. Line coverage from
  these tests: `fix` 84%, `validate` 89%, `pr_and_notify` 98%, `release.py` 100%.
- **P3-13, P3-19, P3-21, P3-22**: the uncalled egress guard removed and the README's safety claims corrected;
  commit trailers name the source (`Fixes: <issue url>` for GitHub issues); doc drift (LESSONS timeout,
  ARCHITECTURE, the API's "read-only"); `git status -z` parsing, renames included.

**Not done / not verified**
- The container flags and the corepack change have not been run under Docker here (no daemon in this session):
  `make demo-push-crash` or one live run is the check. If a setup step needs root it will now fail.
- Release checkouts under Docker (2026-10-17, the real `Sandbox`, a run under `.data/runs`): a Python repo after
  `uv sync` (the mounted `.venv` is found offline: failing-before fails with the assertion, the proof checkout's
  suite passes) and `miniride-client` v1.6.1 after `pnpm install` (vitest and `pnpm test` run in the checkout
  with the mounted `node_modules`); the fix stays in the worktree and no checkout is left. Not run: an E2E spec
  built in a checkout, and a full `make demo-push-crash` (it writes into the shared running stack).
- Open from the audit: P3-15 per-run context, P3-18 migrations, P3-23; secret scanning in CI (pre-commit's
  private-key check only); the red-team evaluation.

**Follow-up (2026-10-17)**
- **P2-11 MCP sessions**: an agent run keeps one stdio session per server (`runner.open_mcp_tools`), closed when
  it ends. Measured with the runner's client config, `code-search` `list_repos`, 20 calls after a warm-up on
  this machine: p50 352.5 ms, p95 384.6 ms per call before; p50 1.3 ms, p95 1.5 ms after. Servers now start
  one after another (anyio scopes must close in the task that opened them): about one start per server per
  agent, against one per call.
- **P3-17**: `FallbackBackend.serve` returns the backend that answered and its fallback reason with each
  response; the engine attributes the ledger row and the cost to it, not to `last_backend`.
- **P3-20**: an agent stops before the model call that would start at or above its `max_budget_usd`
  (status `max_budget`), instead of the cap being compared only after the run.
- **CI**: every action pinned by commit SHA (Dependabot keeps them current); an `audit` job runs `pip-audit`
  over the locked Python packages and `pnpm audit --prod` for the dashboard and both SDKs (all clean today).

## Site: architecture section redrawn (2026-12-25)

The four stacked plates on the home page are replaced by two connected drawings, in the site's own palette:

- **System map** (`apps/site/src/components/SystemMap.tsx`): MiniRide → signals → evidence → DebugAssist → policy
  gate → outcomes on one isometric plane, placed in the order data moves. Packets travel the lanes; each part opens
  a note on hover, focus or tap. Below 1024 px it is a list with the same text.
- **Core stack** (`CoreStack.tsx`): plan, decisions, agents, proof, policy gate and sandbox as an exploded stack,
  each wired to its explanation. The decisions entry says that the LLM fallback answered every call so far.
- `iso.tsx` is the shared drawing kit. Server, tool and template counts still come from `facts()` at build time.

**Follow-up: pipeline, principle, bring your own (2026-12-25)**

- **Pipeline** (`Loop.tsx`): redrawn with the same kit, one row per phase and one route through the twelve steps.
  Colour tiles say who does each step (code, LLM agents, decisions). The scroll-through and phase list are kept.
- **Principle** (`Actors.tsx`): replaces the large scroll-lit statement with three actors and what each may do.
- **Bring your own** (`Bring.tsx`): replaces the stack pills. Six modules (LLM, decider, repository, telemetry,
  tickets and chat, run traces); choosing one swaps it on the board and rewrites the settings to copy. Only options
  the code supports are selectable. The GitHub App option says it has not run on a live repository; Ollama, vLLM
  and LiteLLM are named as roadmap, not built.
- **Pricing** (`app/pricing/page.tsx`, `/pricing/`): free software, model spend paid to the provider. The receipt
  multiplies the average run cost from the headline evaluation runs by a chosen number of runs; run budgets are
  read from `configs/agent_types` and `pipeline/budget.py` at build time. No hosted or paid plan exists, and the page
  says so. The header and footer moved to `Chrome.tsx`, shared by both pages.

## Gemini as a bring-your-own LLM (2026-12-25)

- **Provider** `gemini` (ADR 0007 addendum, PLAN A14): settings, capability and price table, request fields for the
  chat factory and the LLM decider, key redaction, `doctor`, and `GeminiChat` for thought signatures and thinking tokens.
- **Blank keys**: a `KEY=` line in `.env` counted as a credential, so a fresh copy of `.env.example` resolved the LLM,
  Clef, Jira, chat and the GitHub App to live with empty keys. Blank now means not set.
- The run report no longer says "via OpenRouter" whatever the provider.
- **LLM decider**: each call is cut off after 180 s and retried, as for the agents. A busy Gemini host held one open for
  minutes; the client's own limit is 10 minutes.
- **Live** (`gemini-4-hydrogen`, free tier): tool loop, structured output and one decision passed. Tests marked `live`
  are in `packages/llm/tests/test_gemini.py`. The site lists Gemini and says that no full run has used it.
- **Open**: a pipeline run on Gemini. The free tier's 5 requests a minute may be too few for one.
