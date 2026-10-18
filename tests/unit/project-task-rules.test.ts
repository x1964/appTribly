import { describe, expect, it } from "vitest";
import { canManageProject, countProjectsByStatus, repoHost } from "@/features/projects/rules";
import { canDeleteTask, groupTasksByStatus, isOverdue, taskColumns } from "@/features/tasks/rules";
import type { TribeProject, TribeTask } from "@/types/domain";

/**
 * Project and task rules.
 *
 * The board's shape and its two permission answers. The third rule — that a task
 * may only point at a project of its own tribe, and only be assigned to a member
 * of it — cannot be decided from a form and is enforced by the
 * `tribe_tasks_validate_references` trigger, which no test here executes.
 */

const VIEWER = "11111111-1111-4111-8111-111111111111";
const OTHER = "22222222-2222-4222-8222-222222222222";

function project(overrides: Partial<TribeProject> = {}): TribeProject {
  return {
    id: "p-1",
    tribeId: "tribe-1",
    title: "Tribly mobile",
    summary: "A mobile client.",
    status: "planning",
    repoUrl: null,
    techTags: [],
    ownerId: VIEWER,
    ownerUsername: "kareem",
    ownerDisplayName: "Kareem",
    ownerAvatarUrl: null,
    createdBy: VIEWER,
    isOwner: true,
    createdAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-10-01T00:00:00.000Z",
    ...overrides,
  };
}

function task(overrides: Partial<TribeTask> = {}): TribeTask {
  return {
    id: "t-1",
    tribeId: "tribe-1",
    projectId: null,
    projectTitle: null,
    title: "Write the copy",
    details: null,
    status: "todo",
    assigneeId: null,
    assigneeUsername: null,
    assigneeDisplayName: null,
    assigneeAvatarUrl: null,
    createdBy: VIEWER,
    dueOn: null,
    createdAt: "2026-10-01T00:00:00.000Z",
    updatedAt: "2026-10-01T00:00:00.000Z",
    isCreator: true,
    isAssignedToViewer: false,
    ...overrides,
  };
}

describe("canManageProject", () => {
  it("lets the owner of the project edit it", () => {
    expect(
      canManageProject({ viewerId: VIEWER, ownerId: VIEWER, createdBy: OTHER, canModerate: false }),
    ).toBe(true);
  });

  it("lets the member who added it edit it, even after handing ownership over", () => {
    expect(
      canManageProject({ viewerId: VIEWER, ownerId: OTHER, createdBy: VIEWER, canModerate: false }),
    ).toBe(true);
  });

  it("lets a moderator edit anything in the tribe", () => {
    expect(
      canManageProject({ viewerId: OTHER, ownerId: VIEWER, createdBy: VIEWER, canModerate: true }),
    ).toBe(true);
  });

  it("refuses an unrelated plain member", () => {
    expect(
      canManageProject({
        viewerId: OTHER,
        ownerId: VIEWER,
        createdBy: VIEWER,
        canModerate: false,
      }),
    ).toBe(false);
  });
});

describe("repoHost", () => {
  it("reads the host without the www prefix", () => {
    expect(repoHost("https://www.github.com/x/y")).toBe("github.com");
    expect(repoHost("https://gitlab.com/x/y")).toBe("gitlab.com");
  });

  it("returns null for nothing and for a link that does not parse", () => {
    expect(repoHost(null)).toBeNull();
    expect(repoHost("")).toBeNull();
    expect(repoHost("not a url")).toBeNull();
  });
});

describe("countProjectsByStatus", () => {
  it("counts only what is there", () => {
    expect(countProjectsByStatus([])).toEqual({});
    expect(
      countProjectsByStatus([
        project({ id: "a", status: "active" }),
        project({ id: "b", status: "active" }),
        project({ id: "c", status: "shipped" }),
      ]),
    ).toEqual({ active: 2, shipped: 1 });
  });
});

describe("task board", () => {
  it("offers the three workflow columns", () => {
    expect(taskColumns().map((column) => column.status)).toEqual(["todo", "in_progress", "done"]);
  });

  it("groups tasks into their columns and keeps empty columns", () => {
    const groups = groupTasksByStatus([
      task({ id: "a", status: "todo" }),
      task({ id: "b", status: "done" }),
      task({ id: "c", status: "todo" }),
    ]);

    expect(groups.map((group) => group.status)).toEqual(["todo", "in_progress", "done"]);
    expect(groups[0].tasks.map((entry) => entry.id)).toEqual(["a", "c"]);
    expect(groups[1].tasks).toEqual([]);
    expect(groups[2].tasks.map((entry) => entry.id)).toEqual(["b"]);
  });
});

describe("canDeleteTask", () => {
  it("lets the member who created it delete it", () => {
    expect(canDeleteTask({ viewerId: VIEWER, createdBy: VIEWER, canModerate: false })).toBe(true);
  });

  it("lets a moderator delete any task", () => {
    expect(canDeleteTask({ viewerId: OTHER, createdBy: VIEWER, canModerate: true })).toBe(true);
  });

  it("refuses a plain member who did not create it", () => {
    expect(canDeleteTask({ viewerId: OTHER, createdBy: VIEWER, canModerate: false })).toBe(false);
  });
});

describe("isOverdue", () => {
  const now = new Date("2026-10-18T09:00:00.000Z");

  it("is false without a due date", () => {
    expect(isOverdue(null, now)).toBe(false);
    expect(isOverdue(undefined, now)).toBe(false);
  });

  it("compares calendar days, so the due day itself is not overdue", () => {
    expect(isOverdue("2026-10-18", now)).toBe(false);
    expect(isOverdue("2026-10-19", now)).toBe(false);
    expect(isOverdue("2026-10-17", now)).toBe(true);
  });
});
