"use client";

import Link from "next/link";
import { useActionState } from "react";
import { Building2, Trash2, Users } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import { adminDeleteCommunityAction } from "@/features/admin/actions";
import type { AdminConsole } from "@/features/admin/queries";
import { formatLocalDateTime } from "@/lib/datetime";
import { profileHref } from "@/lib/username";
import type { ActionState } from "@/types/domain";

type AdminData = Extract<AdminConsole, { status: "authorized" }>;
const INITIAL_STATE: ActionState = { status: "idle" };

function DeleteCommunityButton({
  tribeId,
  name,
}: {
  tribeId: string;
  name: string;
}) {
  const [state, action] = useActionState(adminDeleteCommunityAction, INITIAL_STATE);
  return (
    <form action={action} className="flex items-center gap-2">
      <input type="hidden" name="tribeId" value={tribeId} />
      <SubmitButton
        size="sm"
        variant="outline"
        pendingLabel="Deleting…"
        className="text-red-700 hover:border-red-300 hover:bg-red-50"
      >
        <Trash2 aria-hidden="true" className="size-3.5" />
        Delete
      </SubmitButton>
      <span className="sr-only">Delete community {name}</span>
      {state.status === "error" ? (
        <span role="alert" className="text-xs text-red-700">{state.message}</span>
      ) : null}
    </form>
  );
}

/**
 * The communities tab: every tribe with its owner, visibility and activity
 * counts, plus an admin delete that runs the same cleanup as the owner-only
 * `delete_community`.
 */
export function AdminCommunities({ controls }: AdminData) {
  if (!controls) {
    return (
      <Alert tone="info" title="Community management needs the latest migration">
        <p>
          Apply{" "}
          <code className="break-all font-mono text-xs">
            supabase/migrations/0058_admin_controls.sql
          </code>{" "}
          to manage communities from the console. Every other section keeps
          working.
        </p>
      </Alert>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Building2 aria-hidden="true" className="size-4 text-slate-400" />
          All communities
        </CardTitle>
        <p className="text-sm text-slate-600">
          {controls.communities.length} communit
          {controls.communities.length === 1 ? "y" : "ies"}, newest first. Deleting a
          community removes its posts, memberships, chat, projects and tasks —
          events are detached, not deleted.
        </p>
      </CardHeader>
      <CardContent>
        {controls.communities.length === 0 ? (
          <p className="rounded-lg border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-600">
            No communities yet.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {controls.communities.map((community) => (
              <li
                key={community.id}
                className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/tribes/${community.slug}`}
                      className="font-medium text-slate-900 hover:text-brand-800"
                    >
                      {community.name}
                    </Link>
                    <Badge tone={community.visibility === "public" ? "brand" : "neutral"}>
                      {community.visibility}
                    </Badge>
                  </div>
                  <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                    <Link
                      href={profileHref(community.ownerUsername)}
                      className="hover:text-brand-800"
                    >
                      by {community.ownerDisplayName}
                    </Link>
                    <span className="inline-flex items-center gap-1">
                      <Users aria-hidden="true" className="size-3" />
                      {community.memberCount} member{community.memberCount === 1 ? "" : "s"}
                    </span>
                    <span>{community.postCount} post{community.postCount === 1 ? "" : "s"}</span>
                    <span>Created {formatLocalDateTime(community.createdAt, "en-US")}</span>
                  </p>
                </div>
                <DeleteCommunityButton tribeId={community.id} name={community.name} />
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
