import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL("../../supabase/migrations/0053_set_post_like.sql", import.meta.url),
  "utf8",
);
const actions = readFileSync(
  new URL("../../src/features/feed/actions.ts", import.meta.url),
  "utf8",
);

describe("post like mutation", () => {
  it("uses one authenticated RPC for both like and unlike", () => {
    expect(actions).toContain('supabase.rpc("set_post_like"');
    expect(actions).not.toMatch(/setPostLikeAction[\s\S]*?\.from\("post_likes"\)/);
  });

  it("re-derives the member and returns the authoritative state and count", () => {
    expect(migration).toContain("v_member uuid := auth.uid()");
    expect(migration).toContain("on conflict (post_id, user_id) do nothing");
    expect(migration).toContain("public.post_is_liked_by(p_post_id, v_member)");
    expect(migration).toContain("public.post_like_count(p_post_id)");
    expect(migration).toContain("security definer");
    expect(migration).toContain("set search_path = ''");
  });
});
