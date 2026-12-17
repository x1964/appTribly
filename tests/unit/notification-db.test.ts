import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { NOTIFICATION_KINDS } from "@/lib/constants";

/**
 * Static checks that the notification migrations, the application catalogue and
 * the client contract describe the same inbox.
 *
 * This reads SQL; it does not execute it. A local Postgres is still needed to
 * prove RLS, Realtime delivery and the triggers behave as written. What these
 * checks can prove is that the two halves have not drifted — and that the
 * migration publishing the table did not quietly replace the write rules.
 */

function sqlFor(name: string): string {
  return readFileSync(
    fileURLToPath(new URL(`../../supabase/migrations/${name}`, import.meta.url)),
    "utf8",
  );
}

const base = sqlFor("0010_notifications.sql");
const friendship = sqlFor("0011_friendship.sql");
const circles = sqlFor("0022_circles_workspace.sql");
const directMessages = sqlFor("0035_direct_message_notifications.sql");
const realtime = sqlFor("0036_notifications_realtime.sql");
const warningDismissal = sqlFor("0057_member_warning_dismissal.sql");
const eventApproval = sqlFor("0072_event_approval.sql");
const communityActivity = sqlFor("0075_community_post_activity.sql");
const memberLocale = sqlFor("0078_member_locale_and_push.sql");

describe("the kind catalogue matches the database", () => {
  it("lists every kind the latest constraint allows", () => {
    const start = memberLocale.indexOf("constraint notifications_kind_valid");
    const end = memberLocale.indexOf(");", start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);

    const allowed = [
      ...memberLocale.slice(start, end).matchAll(/'([a-z_]+)'/g),
    ].map((match) => match[1]!);

    expect(allowed.sort()).toEqual([...NOTIFICATION_KINDS].sort());
    expect(allowed).toContain("admin_warning");
    expect(allowed).toContain("event_live");
    expect(allowed).toContain("event_rejected");
    expect(allowed).toContain("community_post");
  });

  it("keeps the kind constraint in every migration that widens it", () => {
    for (const sql of [friendship, circles, directMessages, warningDismissal, eventApproval, communityActivity, memberLocale]) {
      expect(sql).toContain("drop constraint notifications_kind_valid");
      expect(sql).toContain("add constraint notifications_kind_valid");
    }
  });
});

describe("who may write a notification", () => {
  it("has no INSERT or DELETE policy on the inbox", () => {
    const all = `${base}\n${friendship}\n${circles}\n${directMessages}\n${realtime}`;
    expect(all).not.toMatch(/create policy \w+ on public\.notifications for insert/i);
    expect(all).not.toMatch(/create policy \w+ on public\.notifications for delete/i);
    expect(all).not.toContain("grant insert on public.notifications");
    expect(all).not.toContain("grant delete on public.notifications");
  });

  it("limits the caller to their own rows and to read_at", () => {
    expect(base).toContain("create policy notifications_select_own on public.notifications");
    expect(base).toContain("using (recipient_id = auth.uid())");
    expect(base).toContain("create policy notifications_update_own on public.notifications");
    expect(base).toContain("grant update (read_at) on public.notifications to authenticated");
    expect(base).not.toContain("grant update on public.notifications");
  });

  it("keeps the trigger writer internal", () => {
    expect(base).toContain("security definer");
    expect(base).toContain("where p_recipient is not null");
    expect(base).toContain("and p_recipient <> p_actor");
    expect(base).toContain("revoke execute on function public.create_notification");
  });
});

describe("the duplicate rule", () => {
  it("collapses repeated unread acts by the same actor on the same subject", () => {
    expect(base).toContain("create unique index notifications_unread_actor_subject_idx");
    expect(base).toContain("where read_at is null");
    expect(base).toContain("on conflict do nothing");
  });
});

describe("direct-message notifications", () => {
  it("writes the recipient and actor from the message and conversation rows", () => {
    expect(directMessages).toContain("create or replace function public.notify_on_direct_message()");
    expect(directMessages).toContain("after insert on public.direct_messages");
    expect(directMessages).toContain("case when v_a = new.sender_id then v_b else v_a end");
    expect(directMessages).toContain("new.sender_id");
    expect(directMessages).not.toContain("new.recipient_id");
  });

  it("marks only the reader's own notification when the conversation is read", () => {
    expect(directMessages).toContain(
      "create or replace function public.mark_direct_message_notifications_read()",
    );
    expect(directMessages).toContain("recipient_id = new.member_a");
    expect(directMessages).toContain("recipient_id = new.member_b");
    expect(directMessages).toContain("and read_at is null");
  });

  it("drops a conversation subject the viewer can no longer open", () => {
    expect(directMessages).toContain(
      "left join public.direct_conversations dc",
    );
    expect(directMessages).toContain(
      "public.is_direct_conversation_participant(n.subject_id)",
    );
    expect(directMessages).toContain("n.subject_type = 'conversation'");
  });
});

describe("member-warning dismissal", () => {
  it("lets only the recipient acknowledge, through a definer function", () => {
    expect(warningDismissal).toContain(
      "create or replace function public.acknowledge_member_warning(p_warning uuid)",
    );
    expect(warningDismissal).toContain("security definer");
    expect(warningDismissal).toContain("and recipient_id = v_user");
    expect(warningDismissal).toContain("grant execute on function public.acknowledge_member_warning(uuid) to authenticated");
    // Nobody may delete a warning row directly: expiry is the definer's job.
    expect(warningDismissal).not.toContain("grant delete on public.member_warnings");
    expect(warningDismissal).not.toMatch(/create policy \w+ on public\.member_warnings for delete/i);
  });

  it("purges dismissed warnings after a day and schedules it when pg_cron exists", () => {
    expect(warningDismissal).toContain("interval '24 hours'");
    expect(warningDismissal).toContain("acknowledged_at is not null");
    expect(warningDismissal).toContain("pg_cron");
    expect(warningDismissal).toContain("tribly-member-warning-purge");
  });

  it("files the warning in the inbox from the issuer, never from the member", () => {
    expect(warningDismissal).toContain("perform public.create_notification(v_recipient, v_admin, 'admin_warning')");
    expect(warningDismissal).toContain("if not public.is_platform_admin()");
  });
});

describe("live delivery", () => {
  it("publishes notifications and gives Realtime a full row to evaluate", () => {
    expect(realtime).toContain("alter table public.notifications replica identity full");
    expect(realtime).toContain("alter publication supabase_realtime add table public.notifications");
    expect(realtime).toContain("pg_publication_tables");
    expect(realtime).toContain("notifications_recipient_unread_created_idx");
  });

  it("does not widen the table while publishing it", () => {
    expect(realtime).not.toContain("create policy");
    expect(realtime).not.toContain("grant select");
    expect(realtime).not.toContain("grant update");
  });
});

describe("the read model stays caller-scoped", () => {
  it("is a security_invoker view over the RLS-protected table", () => {
    for (const sql of [base, directMessages, eventApproval]) {
      expect(sql).toContain("create or replace view public.v_notification_list");
      expect(sql).toContain("with (security_invoker = true)");
    }
  });

  it("re-checks friendship and visibility before returning a row", () => {
    const latest = directMessages;
    expect(latest).toContain("public.post_is_visible(n.subject_id)");
    expect(latest).toContain("public.is_active_tribe_member(n.subject_id, auth.uid())");
    expect(latest).toContain("public.is_invited_to_tribe(n.subject_id, auth.uid())");
    expect(latest).toContain("public.is_circle_member(c.id, auth.uid())");
    expect(latest).toContain("public.is_direct_conversation_participant(n.subject_id)");
    expect(latest).toContain("public.friendship_status(auth.uid(), n.actor_id)");
  });
});

describe("event approval notifications", () => {
  it("lets a session be a subject and keeps the row only while it is openable", () => {
    expect(eventApproval).toContain("'session'");
    expect(eventApproval).toContain("n.subject_type = 'session'");
    expect(eventApproval).toContain("s.status = 'scheduled'");
    expect(eventApproval).toContain("public.tribe_viewable_by(s.community_id, auth.uid())");
  });

  it("broadcasts the approval inside the review function, never from a member", () => {
    expect(eventApproval).toContain("insert into public.notifications");
    expect(eventApproval).toContain("'event_live'");
    expect(eventApproval).toContain("'event_rejected'");
    expect(eventApproval).toContain("p.suspended_at is null");
    expect(eventApproval).toContain("p.id <> v_host");
    expect(eventApproval).toContain("if not public.is_platform_admin()");
  });
});
