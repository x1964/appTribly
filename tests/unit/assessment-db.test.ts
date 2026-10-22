import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  ASSESSMENT_QUESTION_IDS,
  ASSESSMENT_REQUIRED_IDS,
} from "@/features/assessment/questions";
import { RESERVED_USERNAMES } from "@/lib/constants";

/**
 * Static checks that the migration and the application catalogue describe the
 * same assessment.
 *
 * This reads the SQL; it does not execute it. A local Postgres would be needed to
 * prove RLS, the partial unique indexes and the completion function actually
 * behave as written. What this file can prove is that the two halves of the
 * contract have not drifted: question ids, the seven required answers, the
 * write path and the reserved route.
 */

const migrationPath = fileURLToPath(
  new URL("../../supabase/migrations/0034_personality_assessment.sql", import.meta.url),
);
const sql = readFileSync(migrationPath, "utf8");

function policyMatches(): Array<{ name: string; table: string; command: string }> {
  // The migration writes each policy across two lines; normalise whitespace so
  // the test is about the policy, not about formatting.
  const flat = sql.replace(/\s+/g, " ");
  return [...flat.matchAll(/create policy (\w+) on public\.(\w+) for (select|insert|update|delete)/g)].map(
    (match) => ({ name: match[1]!, table: match[2]!, command: match[3]! }),
  );
}

describe("assessment migration and catalogue agree", () => {
  it("mirrors every question id in the responses constraint", () => {
    const start = sql.indexOf("constraint assessment_responses_question_valid");
    const end = sql.indexOf("constraint assessment_responses_options_count", start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);

    const block = sql.slice(start, end);
    const values = [...block.matchAll(/'([a-z_]+)'/g)].map((match) => match[1]!).sort();
    expect(values).toEqual([...ASSESSMENT_QUESTION_IDS].sort());
  });

  it("requires the same seven answers as the application", () => {
    for (const questionId of ASSESSMENT_REQUIRED_IDS) {
      expect(sql, `completion does not check ${questionId}`).toContain(
        `r.question_id = '${questionId}'`,
      );
    }
    expect(sql).toContain("r.question_id = 'interests' and cardinality(r.option_values) >= 3");
    expect(sql).toContain("if v_answered < 7 then");
  });

  it("keeps every assessment table behind row-level security", () => {
    expect(sql).toContain("alter table public.assessment_attempts enable row level security");
    expect(sql).toContain("alter table public.assessment_responses enable row level security");

    const policies = policyMatches();
    expect(policies).toEqual([
      { name: "assessment_attempts_select_own", table: "assessment_attempts", command: "select" },
      { name: "assessment_responses_select_own", table: "assessment_responses", command: "select" },
    ]);
    expect(policies.every((policy) => policy.command === "select")).toBe(true);
  });

  it("restricts attempts to the caller and responses to the caller's attempts", () => {
    expect(sql.replace(/\s+/g, " ")).toContain("using (user_id = auth.uid())");
    const responsePolicyStart = sql.indexOf("create policy assessment_responses_select_own");
    const responsePolicyEnd = sql.indexOf("-- No insert/update/delete policies", responsePolicyStart);
    const responsePolicy = sql.slice(responsePolicyStart, responsePolicyEnd);
    expect(responsePolicy).toMatch(/a\.id = assessment_responses\.attempt_id/);
    expect(responsePolicy).toMatch(/a\.user_id = auth\.uid\(\)/);
  });

  it("writes only through security-definer functions that re-derive the caller", () => {
    for (const functionName of [
      "assessment_replace_responses",
      "start_assessment_attempt",
      "retake_assessment",
      "edit_assessment_answers",
      "save_assessment_progress",
      "complete_assessment_attempt",
    ]) {
      expect(sql).toContain(`create or replace function public.${functionName}`);
    }

    expect(sql).toContain("security definer");
    expect(sql).toContain("set search_path = ''");
    expect(sql).toContain("v_user_id uuid := auth.uid()");
    expect(sql).not.toMatch(/service_role/i);
  });

  it("does not accept a caller-supplied user id", () => {
    const flat = sql.replace(/\s+/g, " ");
    expect(flat).toContain("create or replace function public.start_assessment_attempt()");
    expect(flat).toContain("create or replace function public.retake_assessment()");
    expect(flat).toContain("create or replace function public.edit_assessment_answers()");
    expect(flat).toContain(
      "create or replace function public.save_assessment_progress( p_attempt_id uuid, p_responses jsonb )",
    );
    expect(sql).not.toMatch(/p_user_id|p_owner_id/);
  });

  it("grants reads but not direct writes to members", () => {
    expect(sql).toContain("grant select on public.assessment_attempts to authenticated");
    expect(sql).toContain("grant select on public.assessment_responses to authenticated");
    expect(sql).toContain("revoke insert, update, delete on public.assessment_attempts from authenticated");
    expect(sql).toContain("revoke insert, update, delete on public.assessment_responses from authenticated");
    expect(sql).toContain("revoke all on public.assessment_attempts from anon");
    expect(sql).toContain("revoke all on public.assessment_responses from anon");
    expect(sql).not.toContain("grant insert");
    expect(sql).not.toContain("grant update");
    expect(sql).not.toContain("grant delete");
  });

  it("keeps one open and one current completed attempt per member", () => {
    expect(sql).toContain("create unique index assessment_attempts_one_open_idx");
    expect(sql).toContain("where status = 'in_progress'");
    expect(sql).toContain("create unique index assessment_attempts_one_completed_idx");
    expect(sql).toContain("where status = 'completed'");
    expect(sql).toContain("create index assessment_attempts_user_started_idx");
  });

  it("stores a question-set version with every attempt", () => {
    expect(sql).toContain("version integer not null default 1");
    expect(sql).toContain("check (version between 1 and 1000)");
  });

  it("reserves the assessment route in both the database and the app", () => {
    expect(RESERVED_USERNAMES.has("assessment")).toBe(true);
    const functionStart = sql.indexOf("create or replace function public.is_reserved_username");
    expect(functionStart).toBeGreaterThan(-1);
    expect(sql.slice(functionStart)).toContain("'assessment'");
  });
});
