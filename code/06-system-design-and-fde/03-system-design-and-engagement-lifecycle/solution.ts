import { AREAS, type Area, type Ceilings, type Draft, type Gap, type Review } from "./exercise.ts";

const blank = (value: unknown) => typeof value !== "string" || value.trim() === "";

export function reviewReadiness(proposal: Draft, ceilings: Ceilings): Review {
  const gaps: Gap[] = [];
  const add = (area: Area, code: string, item: string | null = null, severity: Gap["severity"] = "blocker") => gaps.push({ area, code, item, severity });

  const { requirements, limits, alternative, actions, evals, rollback } = proposal;

  if (!requirements?.length) add("goal", "missing");
  const seen = new Set<string>();
  for (const { id, statement, baseline, target } of requirements ?? []) {
    if (blank(id)) add("goal", "blank_id", id);
    else if (seen.has(id.trim())) add("goal", "duplicate_id", id);
    else seen.add(id.trim());
    if (blank(statement)) add("goal", "blank_statement", id);
    if (!Number.isFinite(baseline) || !Number.isFinite(target) || baseline === target) add("goal", "not_measurable", id);
  }

  if (!limits) add("limits", "missing");
  else for (const key of ["p95Ms", "costMicro"] as const) {
    if (!Number.isInteger(limits[key]) || limits[key] <= 0) add("limits", "invalid", key);
    else if (limits[key] > ceilings[key]) add("limits", "over_ceiling", key);
  }

  if (!alternative || blank(alternative.option) || blank(alternative.whyNot)) add("alternative", "missing");

  if (!actions) add("boundary", "missing");
  else if (actions.length === 0) add("boundary", "no_actions", null, "warning");
  for (const { name, risk, needsApproval, permission } of actions ?? []) {
    if (risk !== "low" && needsApproval !== true) add("boundary", "no_approval", name);
    if (blank(permission)) add("boundary", "no_permission", name);
  }

  if (!evals) add("evals", "missing");
  else {
    const { passed, total, minPassed, security } = evals;
    const valid = [passed, total, minPassed].every(Number.isInteger) && total >= 1 && passed >= 0 && passed <= total && minPassed >= 1 && minPassed <= total;
    if (!valid) add("evals", "invalid");
    else if (passed < minPassed) add("evals", "below_threshold");
    if (!security?.length) add("evals", "no_security");
    for (const check of security ?? []) if (check.passed !== true) add("evals", "security_failed", check.name);
  }

  if (!rollback) add("rollback", "missing");
  else for (const key of ["degrade", "revert", "owner"] as const) if (blank(rollback[key])) add("rollback", "blank", key);

  const blockers = gaps.filter((gap) => gap.severity === "blocker");
  return { ready: blockers.length === 0, passedAreas: AREAS.filter((area) => !blockers.some((gap) => gap.area === area)).length, gaps };
}
