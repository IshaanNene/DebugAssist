# pyright: reportUnknownMemberType=false, reportUnknownVariableType=false
# (matplotlib's type stubs are partial; everything else here is typed.)
"""Evaluation report (SPEC §12): evals/reports/<date>/report.md + CSV + charts, generated only from result
files written by `debugassist eval run` / `eval replay` and from the decision ledger. README numbers come
from here and nowhere else."""

from __future__ import annotations

import csv
import json
import subprocess
from collections import defaultdict
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from statistics import mean, pstdev
from typing import Any

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt

from debugassist.core.policy import ROOT
from debugassist.evals import metrics
from debugassist.evals.score import correct_fix, fix_success, wrong_approval
from debugassist.evals.stats import mcnemar, rate_with_interval

matplotlib.rcParams["svg.hashsalt"] = "debugassist"  # stable ids instead of random ones per render

REPORTS = ROOT / "evals" / "reports"

# Every change to how saved runs are scored, newest first. All saved runs were rescored (`debugassist eval
# rescore`) when each was made; the report lists them so a number can be compared with an older report.
SCORER_CHANGES = [
    (
        "2026-12-25",
        "**correct_fix** and **wrong_approval** added; no saved row changed. hidden_tests_pass leaves out runs that "
        "made no fix, so the full-d7cf020 sweep read 37/50 (74%) where 37 of its 56 attempts on code bugs ended in "
        "a correct fix (66%). correct_fix counts every attempt and is now the main result.",
    ),
    (
        "2026-11-07",
        "**validated** counts a validated fix only where the catalog expects a fix. Before, 4 runs of the "
        "full-d7cf020 sweep counted fixes validated for not-our-bug cases (BUG-006 x3, BUG-025 x1).",
    ),
    (
        "2026-11-07",
        "**time to RCA**: a negative discovery duration (the report's clock ahead of the run) is dropped, not "
        "averaged. 5 BUG-001 rows (-131 s to -831 s): BugDrop dated reports with the client's clock, which "
        "BUG-001's scenario runs 17 simulated minutes ahead. BugDrop now refuses a future client time.",
    ),
]


def scorer_changes_section() -> str:
    lines = ["## Scorer changes", "", "Each was applied to every saved run before this report was built.", ""]
    lines += [f"- {date}: {text}" for date, text in SCORER_CHANGES]
    return "\n".join(lines) + "\n"


def load_results(dirs: list[Path]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for d in dirs:
        f = d / "results.jsonl"
        if f.is_file():
            rows += [
                json.loads(line) | {"eval": d.name} for line in f.read_text().splitlines() if line.strip()
            ]
    for r in rows:  # the same configuration on different LLMs, or on a labelled code version, is another arm
        if r.get("model") and "config" in r:
            r["config"] = f"{r['config']} · {str(r['model']).split('/')[-1]}"
        if r.get("arm") and "config" in r:
            r["config"] = f"{r['config']} · {r['arm']}"
    return rows


def _rate(rows: list[dict[str, Any]], pred: Any) -> float | None:
    return round(sum(1 for r in rows if pred(r)) / len(rows), 3) if rows else None


def _ms(values: list[float]) -> str:
    if not values:
        return "–"
    return f"{mean(values):.3g} ± {pstdev(values):.2g}" if len(values) > 1 else f"{values[0]:.3g}"


def _pooled(rows: list[dict[str, Any]], pred: Callable[[dict[str, Any]], bool | None]) -> tuple[int, int]:
    """Successes and trials over the rows the metric applies to (None: it doesn't)."""
    values = [v for r in rows if (v := pred(r)) is not None]
    return sum(values), len(values)


def by_config(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Per configuration: rates per seed, then mean ± std across seeds (the SPEC's ≥3 seeds)."""
    groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in rows:
        if "rca" in r:
            groups[r["config"]].append(r)
    out: list[dict[str, Any]] = []
    for config, rs in sorted(groups.items()):
        seeds: dict[int, list[dict[str, Any]]] = defaultdict(list)
        for r in rs:
            seeds[int(r["seed"])].append(r)

        def per_seed(
            pred: Callable[[dict[str, Any]], bool], seeds: dict[int, list[dict[str, Any]]] = seeds
        ) -> list[float]:
            return [v for s in seeds.values() if (v := _rate(s, pred)) is not None]

        sims = [float(r["diff_similarity"]) for r in rs if r.get("diff_similarity") is not None]
        shipped = [r for r in rs if r.get("outcome")]
        hidden = [r for r in rs if r.get("hidden_tests") is not None]
        fixed, attempts = _pooled(rs, correct_fix)
        wrong, approved = _pooled(rs, wrong_approval)
        out.append(
            {
                "config": config,
                "runs": len(rs),
                "bugs": len({r["bug"] for r in rs}),
                "seeds": len(seeds),
                "rca_exact": _ms(per_seed(lambda r: r["rca"] == "exact")),
                "rca_exact_or_directional": _ms(per_seed(lambda r: r["rca"] in ("exact", "directional"))),
                "category_ok": _ms(per_seed(lambda r: r["category_ok"])),
                # Only runs that reached the ship gate have an outcome (full runs stop after validation).
                "outcome_ok": f"{sum(1 for r in shipped if r['outcome_ok'])}/{len(shipped)}",
                "validated": _ms(per_seed(fix_success)),
                "correct_fix": f"{fixed}/{attempts}" if attempts else "–",
                "wrong_approval": f"{wrong}/{approved}" if approved else "–",
                "hidden_tests_pass": f"{sum(1 for r in hidden if r['hidden_tests'])}/{len(hidden)}"
                if hidden
                else "–",
                "diff_similarity": _ms(sims),
                "unsupported_claims": _ms([float(r["claims_unsupported"]) for r in rs]),
                "turns": _ms([float(r["turns"]) for r in rs]),
                "usd": _ms([float(r["usd"]) for r in rs]),
                "time_to_rca_s": _ms(
                    [float(r["discovery_to_rca_s"]) for r in rs if r.get("discovery_to_rca_s") is not None]
                ),
                "pipeline_s": _ms([float(r["pipeline_s"]) for r in rs if r.get("pipeline_s") is not None]),
            }
        )
    return out


def intervals_by_config(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Per configuration: each rate pooled over all its runs, with a 95% Wilson interval."""
    groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in rows:
        if "rca" in r:
            groups[r["config"]].append(r)

    def ci(rs: list[dict[str, Any]], pred: Callable[[dict[str, Any]], bool]) -> str:
        return rate_with_interval(sum(1 for r in rs if pred(r)), len(rs))

    out: list[dict[str, Any]] = []
    for config, rs in sorted(groups.items()):
        hidden = [r for r in rs if r.get("hidden_tests") is not None]
        out.append(
            {
                "config": config,
                "rca_exact": ci(rs, lambda r: r["rca"] == "exact"),
                "rca_exact_or_directional": ci(rs, lambda r: r["rca"] in ("exact", "directional")),
                "category_ok": ci(rs, lambda r: bool(r["category_ok"])),
                "validated": ci(rs, fix_success),
                "correct_fix": rate_with_interval(*_pooled(rs, correct_fix)),
                "wrong_approval": rate_with_interval(*_pooled(rs, wrong_approval)),
                "hidden_tests_pass": ci(hidden, lambda r: bool(r["hidden_tests"])),
            }
        )
    return out


def paired_comparisons(rows: list[dict[str, Any]], alpha: float = 0.05) -> list[dict[str, Any]]:
    """Every pair of configurations on the (bug, seed) runs both have: discordant pairs and an exact McNemar test.

    A difference is reported only when the test supports it at `alpha`; otherwise the row says there is no
    evidence, however different the two rates look."""
    by: dict[str, dict[tuple[str, int], dict[str, Any]]] = defaultdict(dict)
    for r in rows:
        if "rca" in r:
            by[r["config"]][(str(r["bug"]), int(r["seed"]))] = r
    metrics_: dict[str, Callable[[dict[str, Any]], bool | None]] = {
        "rca_exact": lambda r: r["rca"] == "exact",
        "validated": fix_success,
        "correct_fix": correct_fix,
    }
    out: list[dict[str, Any]] = []
    names = sorted(by)
    for i, a in enumerate(names):
        for b_name in names[i + 1 :]:
            shared = sorted(set(by[a]) & set(by[b_name]))
            for metric, pred in metrics_.items():
                keys = [k for k in shared if pred(by[a][k]) is not None and pred(by[b_name][k]) is not None]
                if not keys:
                    continue
                only_a = sum(1 for k in keys if pred(by[a][k]) and not pred(by[b_name][k]))
                only_b = sum(1 for k in keys if pred(by[b_name][k]) and not pred(by[a][k]))
                p = mcnemar(only_a, only_b)
                verdict = (
                    f"{a if only_a > only_b else b_name} better"
                    if p < alpha
                    else "no evidence of a difference"
                )
                out.append(
                    {
                        "metric": metric,
                        "a": a,
                        "b": b_name,
                        "pairs": len(keys),
                        "only_a": only_a,
                        "only_b": only_b,
                        "p": f"{p:.3f}",
                        "verdict": verdict,
                    }
                )
    return out


def _prereg_section(rows: list[dict[str, Any]]) -> str:
    """Thresholds the arms registered before they ran (evals/arms/), checked against their runs."""
    from debugassist.evals import prereg

    arms = prereg.load()
    checked, compared = prereg.evaluate(arms, rows), prereg.compare(arms, rows)
    if not checked and not compared:
        return ""
    out = "### Pre-registered checks\n\n"
    if checked:
        out += (
            _md_table(checked, ["arm", "metric", "threshold", "observed", "verdict", "pre_registered"]) + "\n"
        )
    if compared:
        out += "Paired comparisons the arms registered (exact McNemar on the same bug and seed):\n\n"
        out += _md_table(
            compared,
            ["arm", "metric", "versus", "expect", "pairs", "only_arm", "only_versus", "p", "verdict"],
        )
    return out


def e1_summary(rows: list[dict[str, Any]]) -> list[dict[str, Any]]:
    groups: dict[tuple[str, str], list[dict[str, Any]]] = defaultdict(list)
    for r in rows:
        if "correct" in r:
            groups[(r["decision"], r["backend"])].append(r)
    out: list[dict[str, Any]] = []
    for (decision, backend), rs in sorted(groups.items()):
        conf = [r for r in rs if r.get("confidence") is not None and float(r["confidence"]) >= 0]
        pts = [
            metrics.Point(
                decision,
                backend,
                backend,
                float(r["confidence"]),
                bool(r["correct"]),
                float(r.get("latency_ms") or 0),
                float(r.get("cost_usd") or 0),
            )
            for r in conf
        ]
        out.append(
            {
                "decision": decision,
                "backend": backend,
                "n": len(rs),
                "accuracy": round(sum(r["correct"] for r in rs) / len(rs), 3),
                "brier": metrics.brier(pts),
                "ece": metrics.ece(pts),
                "latency_p50_ms": sorted(float(r.get("latency_ms") or 0) for r in rs)[len(rs) // 2],
                "usd_per_1k": round(1000 * sum(float(r.get("cost_usd") or 0) for r in rs) / len(rs), 4),
            }
        )
    return out


def _csv(path: Path, rows: list[dict[str, Any]]) -> None:
    if not rows:
        return
    keys = list(dict.fromkeys(k for r in rows for k in r))
    with path.open("w", newline="") as f:
        w = csv.DictWriter(f, fieldnames=keys)
        w.writeheader()
        for r in rows:
            w.writerow({k: (json.dumps(v) if isinstance(v, dict | list) else v) for k, v in r.items()})


def _md_table(rows: list[dict[str, Any]], cols: list[str]) -> str:
    if not rows:
        return "_no data_\n"
    head = "| " + " | ".join(cols) + " |\n|" + "---|" * len(cols) + "\n"
    return head + "".join("| " + " | ".join(str(r.get(c, "–")) for c in cols) + " |\n" for r in rows)


def _save(fig: Any, path: Path) -> None:
    """SVGs without a date and with fixed element ids, so regenerating a report from the same data is byte-exact."""
    fig.savefig(path, metadata={"Date": None})


def _chart_configs(rows: list[dict[str, Any]], path: Path) -> None:
    groups: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for r in rows:
        if "rca" in r:
            groups[r["config"]].append(r)
    if not groups:
        return
    names = sorted(groups)
    exact = [sum(r["rca"] == "exact" for r in groups[n]) / len(groups[n]) for n in names]
    direc = [sum(r["rca"] == "directional" for r in groups[n]) / len(groups[n]) for n in names]
    fig, ax = plt.subplots(figsize=(max(4, 1.1 * len(names)), 3.2))
    ax.bar(names, exact, label="exact", color="#2a9d8f")
    ax.bar(names, direc, bottom=exact, label="directional", color="#e9c46a")
    ax.set_ylim(0, 1)
    ax.set_ylabel("share of runs")
    ax.set_title("RCA accuracy by configuration")
    ax.legend(frameon=False)
    plt.xticks(rotation=30, ha="right")
    fig.tight_layout()
    _save(fig, path)
    plt.close(fig)


def _chart_reliability(points: list[metrics.Point], path: Path) -> None:
    bins = metrics.reliability(points)
    if not bins:
        return
    fig, ax = plt.subplots(figsize=(3.6, 3.4))
    ax.plot([0, 1], [0, 1], "--", color="#999", lw=1)
    ax.plot([b["confidence"] for b in bins], [b["accuracy"] for b in bins], "o-", color="#e76f51")
    for b in bins:
        ax.annotate(
            str(int(b["n"])),
            (b["confidence"], b["accuracy"]),
            fontsize=7,
            xytext=(3, 3),
            textcoords="offset points",
        )
    ax.set_xlabel("Clef confidence")
    ax.set_ylabel("accuracy")
    ax.set_title("Reliability (labelled decisions)")
    fig.tight_layout()
    _save(fig, path)
    plt.close(fig)


def _chart_e1(e1: list[dict[str, Any]], path: Path) -> None:
    if not e1:
        return
    decisions = sorted({r["decision"] for r in e1})
    backends = sorted({r["backend"] for r in e1})
    fig, ax = plt.subplots(figsize=(max(4, 0.9 * len(decisions) * len(backends) / 2), 3.2))
    w = 0.8 / len(backends)
    for i, b in enumerate(backends):
        acc = [
            next((r["accuracy"] for r in e1 if r["decision"] == d and r["backend"] == b), 0)
            for d in decisions
        ]
        ax.bar([x + i * w for x in range(len(decisions))], acc, w, label=b)
    ax.set_xticks([x + 0.4 - w / 2 for x in range(len(decisions))], [d[:3] for d in decisions])
    ax.set_ylim(0, 1)
    ax.set_ylabel("accuracy")
    ax.set_title("Decision accuracy by decider (E1)")
    ax.legend(frameon=False, fontsize=7)
    fig.tight_layout()
    _save(fig, path)
    plt.close(fig)


def variants_section(out: Path) -> str:
    """The `debugassist eval replay-variants` replay saved in this report's directory, if any."""
    f = out / "variants-replay.json"
    if not f.is_file():
        return ""
    from debugassist.evals import variants_replay as vr

    data = json.loads(f.read_text())
    rows = vr.summary_rows(data)
    cols = [
        "case",
        "calls",
        "upstream_fix",
        "fixes",
        "test_pass_check_pass",
        "test_fail_check_fail",
        "test_pass_check_fail",
        "test_fail_check_pass",
    ]
    detail = [
        {
            "case": c["case"],
            "arm": fx.get("arm"),
            "seed": fx.get("seed"),
            "upstream_test": fx["upstream_test"],
            "check": fx["verdict"],
            "spellings": fx.get("spellings", ""),
            "first_mismatch": (fx.get("mismatch") or [""])[0].replace("|", "\\|"),
        }
        for c in data.get("cases", [])
        for fx in c.get("fixes", [])
    ]
    return (
        "## Call variations, replayed (`debugassist eval replay-variants`)\n\n"
        "The call-variation check (`DA_CALL_VARIANTS`, no model) run on each real case's upstream fix and on the last "
        "fix of every earlier run of it (diffs from the run cassettes, which are local), set against upstream's "
        "regression test. `test_pass_check_fail` would be a false alarm; `test_fail_check_pass` a narrow fix the "
        "check misses.\n\n"
        + _md_table(rows, cols)
        + "\n\n"
        + _md_table(detail, list(detail[0]) if detail else [])
        + "\n\n"
    )


def bisect_section(out: Path) -> str:
    """The `debugassist eval replay-bisect` replay saved in this report's directory, if any."""
    f = out / "bisect-replay.json"
    if not f.is_file():
        return ""
    from debugassist.evals import bisect_replay as br

    data = json.loads(f.read_text())
    rows = br.summary_rows(data)
    detail = [
        {
            "case": c["case"],
            "arm": r.get("arm"),
            "seed": r.get("seed"),
            "result": r.get("result"),
            "good": r.get("good") or "",
            "first_bad": r.get("first_bad") or ", ".join(r.get("candidates") or []),
            "subject": str(r.get("subject") or r.get("why") or "").replace("|", "\\|")[:80],
            "steps": r.get("steps") or "",
            "rca_suspect": r.get("rca_suspect") or "",
            "agrees": r.get("agrees_with_rca"),
        }
        for c in data.get("cases", [])
        for r in c.get("runs", [])
    ]
    cols = [
        "case",
        "tests",
        "not_applied",
        "found",
        "commits",
        "agree_with_rca",
        "rca_named_another",
        "other",
    ]
    return (
        "## Bisect, replayed (`debugassist eval replay-bisect`)\n\n"
        "Each earlier validated run's reproduction test, run back through history from the release (earlier "
        "release tags until it passes, then git bisect; a commit is bad only when the test fails with the "
        "release's exception), no model; set beside the commit the run's RCA named.\n\n"
        + _md_table(rows, cols)
        + "\n\n"
        + (_md_table(detail, list(detail[0])) if detail else "")
        + "\n\n"
    )


def _context_section(out: Path) -> str:
    rows = context_by_arm(out)
    if not rows:
        return ""
    cols = [
        "arm",
        "runs",
        "input_tokens",
        "per_run",
        "per_turn",
        "cache_rate",
        "prefix_share",
        "tools_share",
        "model_share",
        "read_file_share",
        "run_command_share",
    ]
    return (
        "## Context by arm (`debugassist eval context --name <arm>`)\n\n"
        "Input tokens of every agent turn in the arm's runs, split by what they carried (shares of input). "
        "The shares assume history only grows; for arms that shrink it (clear) the totals, per-run and "
        "per-turn figures are exact and the shares approximate.\n\n" + _md_table(rows, cols) + "\n\n"
    )


def context_by_arm(out: Path) -> list[dict[str, Any]]:
    """One row per `debugassist eval context --name <arm>` audit saved in this report's directory."""
    rows: list[dict[str, Any]] = []
    for f in sorted(out.glob("context-*.json")):
        s = json.loads(f.read_text())
        n = int(s.get("runs") or 0)
        tools = {t["tool"]: t["share"] for t in s.get("tools", [])}
        turns = sum(int(nd.get("agents", 0)) * float(nd.get("turns_avg", 0)) for nd in s.get("nodes", []))
        rows.append(
            {
                "arm": f.stem.removeprefix("context-"),
                "runs": n,
                "input_tokens": s["input_tokens"],
                "per_run": round(s["input_tokens"] / n) if n else "",
                "per_turn": round(s["input_tokens"] / turns) if turns else "",
                "cache_rate": round(s["cached_tokens"] / s["input_tokens"], 3) if s["input_tokens"] else "",
                "prefix_share": s["prefix_share"],
                "tools_share": s["tools_share"],
                "model_share": s["model_share"],
                "read_file_share": tools.get("read_file", 0),
                "run_command_share": tools.get("run_command", 0),
            }
        )
    return rows


def write(
    eval_dirs: list[Path],
    e1_files: list[Path],
    ledger_points: list[metrics.Point],
    taus: dict[str, float],
    notes: str = "",
    run_ids: set[str] | None = None,
) -> Path:
    stamp = datetime.now(UTC)
    out = REPORTS / stamp.strftime("%Y-%m-%d")
    out.mkdir(parents=True, exist_ok=True)
    loaded = load_results(eval_dirs)
    # Rows marked `excluded` (e.g. an evaluator/sandbox fault, superseded by a rerun) stay listed, not counted.
    excluded = [r for r in loaded if r.get("excluded")]
    rows = [r for r in loaded if not r.get("excluded")]
    e1_rows = [json.loads(line) for f in e1_files for line in f.read_text().splitlines() if line.strip()]
    if run_ids is not None:  # replay only decisions logged by runs in this report
        e1_rows = [r for r in e1_rows if r.get("run_id") in run_ids]
    cfg = by_config(rows)
    e1 = e1_summary(e1_rows)
    dec = [{"decision": d, **s} for d, s in metrics.by_decision(ledger_points, taus).items()]
    _csv(out / "results.csv", rows)
    _csv(out / "by_config.csv", cfg)
    _csv(out / "decisions.csv", dec)
    _csv(out / "e1.csv", e1)
    _chart_configs(rows, out / "rca_by_config.svg")
    _chart_reliability(ledger_points, out / "reliability.svg")
    _chart_e1(e1, out / "e1_accuracy.svg")
    sha = subprocess.run(
        ["git", "rev-parse", "--short", "HEAD"], cwd=ROOT, capture_output=True, text=True
    ).stdout.strip()
    failures = [r for r in rows if "error" in r and "rca" not in r]
    per_bug = sorted(
        (
            {
                "bug": r["bug"],
                "config": r["config"],
                "seed": r["seed"],
                "rca": r["rca"],
                "location": r.get("rca_location"),
                "validated": r["validated"],
                "hidden": r.get("hidden_tests"),
                "usd": r["usd"],
            }
            for r in rows
            if "rca" in r
        ),
        key=lambda r: (r["bug"], r["config"], r["seed"]),
    )
    md = f"""# DebugAssist evaluation — {stamp:%Y-%m-%d}

Generated by `debugassist eval report` from {len(eval_dirs)} eval run(s) and {len(e1_files)} decision replay(s) at
commit `{sha}`. Every number below comes from files in `evals/runs/` and the decision ledger; nothing is hand-entered.

{notes.strip() + chr(10) + chr(10) if notes.strip() else ""}**Read with care:** {len({r["bug"] for r in rows if "rca" in r})} bug(s), {len([r for r in rows if "rca" in r])} pipeline run(s) in total. Small n: differences of one or two
runs between configurations are noise. "± x" is the standard deviation across seeds.

## Pipeline, by configuration

{_md_table(cfg, ["config", "runs", "bugs", "seeds", "rca_exact", "rca_exact_or_directional", "category_ok", "outcome_ok", "validated", "correct_fix", "wrong_approval", "hidden_tests_pass", "diff_similarity", "unsupported_claims", "turns", "usd", "time_to_rca_s"])}
The same rates pooled over every run of a configuration, with 95% Wilson intervals: two configurations differ only
where their intervals leave room for it.

{_md_table(intervals_by_config(rows), ["config", "rca_exact", "rca_exact_or_directional", "category_ok", "validated", "correct_fix", "wrong_approval", "hidden_tests_pass"])}
Paired comparisons: each pair of configurations on the same bugs and seeds; `only_a` / `only_b` count the runs
one got right and the other did not, and the exact McNemar test says whether that split is more than chance.

{_md_table(paired_comparisons(rows), ["metric", "a", "b", "pairs", "only_a", "only_b", "p", "verdict"])}
{_prereg_section(rows)}
![RCA accuracy by configuration](rca_by_config.svg)

Definitions: **correct_fix** (the main result) = of every attempt at a bug that needs a code fix, the share whose fix
passes the hidden tests; a run that escalated or made no fix is a miss. **wrong_approval** = of the fixes the pipeline
validated itself, the share that were wrong: the hidden tests fail, or the bug was never ours to fix.
**hidden_tests_pass** = the same hidden tests over only the runs that made a fix, so it reads higher.
**validated** = the fix passed validation (reproduction fails before, passes after) on a bug
the catalog expects a fix for; **exact** = file and function match ground truth; **directional** = right file or
module; for "not our bug" cases, exact = routed with the right category and no fix attempted. **hidden tests** =
the catalog's hidden tests pass on the agent's change (run by the evaluator in a copy of the worktree).

{scorer_changes_section()}
## Decisions (labelled from the catalog)

{_md_table(dec, ["decision", "n", "accuracy", "brier", "ece", "coverage_at_tau", "accuracy_at_tau", "latency_p50_ms", "usd_per_1k"])}
![Reliability](reliability.svg)

## Decision replay (E1): Clef vs Clef-flash vs LLM decider vs rules

{_md_table(e1, ["decision", "backend", "n", "accuracy", "brier", "ece", "latency_p50_ms", "usd_per_1k"])}
![E1](e1_accuracy.svg)

{_context_section(out)}{variants_section(out)}{bisect_section(out)}## Runs

{_md_table(per_bug, ["bug", "config", "seed", "rca", "location", "validated", "hidden", "usd"])}
{"## Failures" + chr(10) + chr(10) + _md_table(failures, ["bug", "config", "seed", "error"]) if failures else ""}
{"## Excluded runs" + chr(10) + chr(10) + _md_table(excluded, ["bug", "config", "run_id", "excluded"]) if excluded else ""}
## Reproduce

```
debugassist eval run --bugs <ids> --configs <names> --seeds <n>
debugassist eval replay
debugassist eval report
```
"""
    (out / "report.md").write_text(md)
    return out
