# Pre-registered arms

An arm states what would count as success **before** it runs (ROADMAP-100 083). Add `evals/arms/<name>.yaml`, commit
it, then run the arm; `debugassist eval report` checks it in the section "Pre-registered checks":

```yaml
arm: variants            # matches result rows whose `arm` starts with this
registered: 2026-10-20T09:00:00Z
hypothesis: the call-variations check stops narrow fixes without refusing good ones
checks:
  - metric: correct_fix   # rca_exact | rca_exact_or_directional | category_ok | validated | correct_fix | hidden_tests_pass
    at_least: 0.5
  - metric: validated
    at_least: 0.6
```

A check is **met** when the pooled rate reaches `at_least`; the report shows its 95% Wilson interval beside it, so a
rate that only just reaches the threshold on a handful of runs reads as what it is. An arm whose first run is
older than its `registered` time is reported as **not pre-registered** — its checks are still computed, but they were
chosen with the results in view.

Judge fixes on `correct_fix`: it counts every attempt at a bug that needs a fix, so a run that gave up is a miss.
`hidden_tests_pass` covers only the runs that made a fix, and a paired comparison on it drops every pair where either
arm gave up.

An arm may be amended only before its first run: set `registered` to the time of the change and say what changed and
why in a comment.
