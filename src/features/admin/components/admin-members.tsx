"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import {
  ArrowUpRight,
  BadgeCheck,
  Ban,
  MessageSquareWarning,
  Search,
  ShieldCheck,
  Undo2,
  UserRoundSearch,
} from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { SubmitButton } from "@/components/ui/submit-button";
import {
  setAdminMemberSuspensionAction,
  setAdminProfileVerificationAction,
} from "@/features/admin/actions";
import { adminHref, type AdminFilters } from "@/features/admin/filters";
import type { AdminConsole } from "@/features/admin/queries";
import { formatLocalDateTime } from "@/lib/datetime";
import { profileLocation } from "@/lib/location";
import { profileHref } from "@/lib/username";
import type { ActionState } from "@/types/domain";

type AdminData = Extract<AdminConsole, { status: "authorized" }>;
const INITIAL_STATE: ActionState = { status: "idle" };

function ProfileVerificationAction({
  profileId,
  isVerified,
  username,
}: {
  profileId: string;
  isVerified: boolean;
  username: string;
}) {
  const [state, action] = useActionState(setAdminProfileVerificationAction, INITIAL_STATE);
  const nextVerified = !isVerified;

  return (
    <form action={action} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="profileId" value={profileId} />
      <input type="hidden" name="verified" value={String(nextVerified)} />
      <SubmitButton
        size="sm"
        variant={isVerified ? "outline" : "primary"}
        pendingLabel={isVerified ? "Removing…" : "Approving…"}
      >
        {isVerified ? "Remove verification" : "Verify account"}
      </SubmitButton>
      {state.status !== "idle" ? (
        <span
          role="status"
          className={state.status === "error" ? "text-xs text-red-700" : "text-xs text-brand-800"}
        >
          {state.message}
        </span>
      ) : (
        <span className="sr-only">Verification for @{username}</span>
      )}
    </form>
  );
}

/**
 * Suspend/restore control for one member.
 *
 * Suspending asks for a reason first — it is written to the audit log, not to
 * the member's profile. Restoring is one click. Rendered only when the
 * deployment has 0058 (`isSuspended` is null on older schemas).
 */
function MemberSuspensionAction({
  profileId,
  isSuspended,
  username,
}: {
  profileId: string;
  isSuspended: boolean;
  username: string;
}) {
  const [state, action] = useActionState(setAdminMemberSuspensionAction, INITIAL_STATE);
  const [asking, setAsking] = useState(false);

  if (isSuspended) {
    return (
      <form action={action} className="flex flex-wrap items-center gap-2">
        <input type="hidden" name="profileId" value={profileId} />
        <input type="hidden" name="suspend" value="false" />
        <SubmitButton size="sm" variant="outline" pendingLabel="Restoring…">
          <Undo2 aria-hidden="true" className="size-3.5" /> Restore
        </SubmitButton>
        {state.status !== "idle" ? (
          <span
            role="status"
            className={state.status === "error" ? "text-xs text-red-700" : "text-xs text-brand-800"}
          >
            {state.message}
          </span>
        ) : null}
      </form>
    );
  }

  if (!asking) {
    return (
      <button
        type="button"
        onClick={() => setAsking(true)}
        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-700 transition-colors hover:bg-red-50"
      >
        <Ban aria-hidden="true" className="size-3.5" /> Suspend
      </button>
    );
  }

  return (
    <form action={action} className="flex w-full flex-col gap-2 rounded-lg border border-red-200 bg-red-50/50 p-3 sm:w-auto sm:min-w-72">
      <input type="hidden" name="profileId" value={profileId} />
      <input type="hidden" name="suspend" value="true" />
      <label htmlFor={`suspend-reason-${profileId}`} className="text-xs font-medium text-red-900">
        Reason for suspending @{username} (kept in the audit log)
      </label>
      <input
        id={`suspend-reason-${profileId}`}
        name="reason"
        type="text"
        required
        minLength={5}
        maxLength={500}
        placeholder="e.g. Repeated spam after two warnings"
        className="h-9 rounded-lg border border-red-200 bg-white px-3 text-sm"
      />
      <div className="flex items-center gap-2">
        <SubmitButton size="sm" variant="outline" pendingLabel="Suspending…">
          Confirm suspension
        </SubmitButton>
        <button
          type="button"
          onClick={() => setAsking(false)}
          className="text-xs font-medium text-slate-500 hover:text-slate-700"
        >
          Cancel
        </button>
        {state.status !== "idle" ? (
          <span
            role="status"
            className={state.status === "error" ? "text-xs text-red-700" : "text-xs text-brand-800"}
          >
            {state.message}
          </span>
        ) : null}
      </div>
    </form>
  );
}

export function AdminMembers({
  filters,
  members,
  compatibility,
}: AdminData & { filters: AdminFilters }) {
  const query = filters.memberQuery;
  const tooShort = query.length === 1;
  const searching = query.length >= 2;
  const hasFullDirectory = compatibility === null;

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <CardHeader>
          <CardTitle>Member directory</CardTitle>
          <p className="text-sm text-slate-600">
            Search by username or display name to approve verification, review
            activity, or start a warning. Search results exclude your own account.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <form action="/admin" method="get" className="flex flex-col gap-2 sm:flex-row">
            <input type="hidden" name="tab" value="members" />
            <label className="sr-only" htmlFor="member-search">
              Member username or display name
            </label>
            <input
              id="member-search"
              name="member"
              type="search"
              minLength={2}
              maxLength={80}
              defaultValue={query}
              placeholder="Search members"
              className="h-10 min-w-0 flex-1 rounded-lg border border-slate-300 px-3 text-sm"
            />
            <SubmitButton variant="outline" pendingLabel="Searching…">
              <Search aria-hidden="true" className="size-4" />
              Search members
            </SubmitButton>
            {query.length > 0 ? (
              <ButtonLink href={adminHref(filters, { tab: "members", memberQuery: "" })} variant="ghost">
                Clear
              </ButtonLink>
            ) : null}
          </form>

          {!hasFullDirectory ? (
            <Alert tone="info">
              Joined dates, post and warning counts and open reports per member
              need the upgraded console. Verification below already works.
            </Alert>
          ) : null}

          {tooShort ? (
            <p className="text-sm text-slate-500">Enter at least 2 characters to find a member.</p>
          ) : members.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-600">
              {searching
                ? "No matching members were found."
                : compatibility !== null
                  ? "Search for a member to see their verification state."
                  : "No members have joined yet."}
            </p>
          ) : (
            <>
              <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                <UserRoundSearch aria-hidden="true" className="size-3.5" />
                {searching ? `${members.length} matching members` : "Newest members"}
              </p>
              <ul className="divide-y divide-slate-100">
                {members.map((member) => (
                  <li key={member.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Link
                            href={profileHref(member.username)}
                            className="truncate font-medium text-slate-900 hover:text-brand-800"
                          >
                            {member.displayName}
                          </Link>
                          {member.isAdmin ? (
                            <Badge tone="brand">
                              <ShieldCheck aria-hidden="true" className="size-3" /> Admin
                            </Badge>
                          ) : null}
                          {member.isVerified ? (
                            <Badge tone="info">
                              <BadgeCheck aria-hidden="true" className="size-3" /> Verified
                            </Badge>
                          ) : null}
                          {member.isSuspended ? (
                            <Badge tone="danger">
                              <Ban aria-hidden="true" className="size-3" /> Suspended
                            </Badge>
                          ) : null}
                          {member.openReportCount !== null && member.openReportCount > 0 ? (
                            <Badge tone="danger">
                              {member.openReportCount} open report
                              {member.openReportCount === 1 ? "" : "s"}
                            </Badge>
                          ) : null}
                        </div>
                        <p className="mt-0.5 truncate text-sm text-slate-500">
                          @{member.username}
                          {profileLocation(member.country, member.city)
                            ? ` · ${profileLocation(member.country, member.city)}`
                            : ""}
                        </p>
                        <p className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-500">
                          {member.joinedAt ? (
                            <span>Joined {formatLocalDateTime(member.joinedAt, "en-US")}</span>
                          ) : null}
                          {member.postCount !== null ? <span>{member.postCount} posts</span> : null}
                          {member.warningCount !== null ? (
                            <span>
                              {member.warningCount} warning{member.warningCount === 1 ? "" : "s"}
                            </span>
                          ) : null}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <ButtonLink
                          href={profileHref(member.username)}
                          variant="ghost"
                          size="sm"
                          className="gap-1"
                        >
                          Profile <ArrowUpRight aria-hidden="true" className="size-3.5" />
                        </ButtonLink>
                        <ButtonLink
                          href={adminHref(filters, {
                            tab: "warnings",
                            memberQuery: member.username,
                          })}
                          variant="ghost"
                          size="sm"
                          className="gap-1"
                        >
                          <MessageSquareWarning aria-hidden="true" className="size-3.5" />
                          Warn
                        </ButtonLink>
                        <ProfileVerificationAction
                          profileId={member.id}
                          isVerified={member.isVerified}
                          username={member.username}
                        />
                        {member.isSuspended !== null && !member.isAdmin ? (
                          <MemberSuspensionAction
                            profileId={member.id}
                            isSuspended={member.isSuspended === true}
                            username={member.username}
                          />
                        ) : null}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
