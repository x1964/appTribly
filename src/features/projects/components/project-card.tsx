import Link from "next/link";
import { ExternalLink, Pencil, Trash2, Users } from "lucide-react";
import { deleteTribeProjectAction } from "@/features/projects/actions";
import { ProjectForm } from "@/features/projects/components/project-form";
import { repoHost } from "@/features/projects/rules";
import { projectStatusLabel } from "@/lib/labels";
import { Avatar } from "@/components/ui/avatar";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { LocalDateTime } from "@/components/shared/local-date-time";
import type { TribeProject } from "@/types/domain";
import type { ProjectFormDefaults } from "@/features/projects/schemas";
import type { SkillCategoryGroup } from "@/features/skills/types";

/**
 * One project on the board.
 *
 * The owner is drawn from a *left* join, so a project whose owner has since
 * hidden their profile still shows its title and description — only the name is
 * withheld. Editing happens in place, behind a disclosure, so the board does not
 * need a modal or a second route per project.
 */

const STATUS_TONES: Record<string, BadgeTone> = {
  planning: "neutral",
  active: "brand",
  shipped: "info",
  paused: "warning",
};

export function ProjectCard({
  project,
  tribeId,
  owners,
  tagGroups,
  maxTags,
  techNames,
  canManage,
}: {
  project: TribeProject;
  tribeId: string;
  owners: { userId: string; displayName: string; username: string }[];
  tagGroups: SkillCategoryGroup[];
  maxTags: number;
  /** Catalogue slug → display name, resolved on the server from one lookup. */
  techNames: Map<string, string>;
  canManage: boolean;
}) {
  const host = repoHost(project.repoUrl);
  const defaults: ProjectFormDefaults = {
    title: project.title,
    summary: project.summary,
    status: project.status,
    repoUrl: project.repoUrl,
    techTags: project.techTags,
    ownerId: project.ownerId,
  };

  return (
    <Card>
      <CardContent className="flex flex-col gap-3 pt-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <h3 className="break-words text-base font-semibold text-slate-900">{project.title}</h3>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={STATUS_TONES[project.status] ?? "neutral"}>
                {projectStatusLabel(project.status)}
              </Badge>
              <span className="flex items-center gap-1.5 text-xs text-slate-500">
                <Avatar name={project.ownerDisplayName ?? "Member"} src={project.ownerAvatarUrl} size="sm" />
                {project.ownerUsername ? (
                  <Link href={`/members/${project.ownerUsername}`} className="hover:text-brand-800">
                    {project.ownerDisplayName ?? project.ownerUsername}
                  </Link>
                ) : (
                  <span>Member</span>
                )}
              </span>
            </div>
          </div>

          <span className="text-xs text-slate-500">
            Updated <LocalDateTime value={project.updatedAt} mode="relative" />
          </span>
        </div>

        <p className="text-sm leading-relaxed whitespace-pre-line text-slate-700">
          {project.summary}
        </p>

        {project.techTags.length > 0 ? (
          <ul className="flex flex-wrap gap-1.5">
            {project.techTags.map((tag) => (
              <li key={tag}>
                <Badge tone="outline">{techNames.get(tag) ?? tag}</Badge>
              </li>
            ))}
          </ul>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          {project.repoUrl ? (
            <a
              href={project.repoUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-brand-700 hover:text-brand-800"
            >
              <ExternalLink aria-hidden="true" className="size-3.5" />
              {host ?? "Repository"}
            </a>
          ) : null}

          <span className="flex items-center gap-1.5 text-xs text-slate-400">
            <Users aria-hidden="true" className="size-3.5" />
            Added <LocalDateTime value={project.createdAt} mode="date" />
          </span>
        </div>

        {canManage ? (
          <details className="rounded-lg border border-slate-200 bg-slate-50/60 p-3">
            <summary className="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
              <Pencil aria-hidden="true" className="size-3.5" />
              Edit this project
            </summary>
            <div className="pt-4">
              <ProjectForm
                mode="edit"
                tribeId={tribeId}
                projectId={project.id}
                defaults={defaults}
                owners={owners}
                tagGroups={tagGroups}
                maxTags={maxTags}
                submitLabel="Save project"
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <p className="text-xs text-slate-500">
                Deleting a project unlinks its tasks; the tasks themselves stay.
              </p>
              <ConfirmDialog
                trigger="Delete project"
                icon={<Trash2 aria-hidden="true" className="size-4" />}
                title={`Delete ${project.title}?`}
                description="The project disappears for everyone. Tasks that pointed at it are kept and simply lose the link."
                confirmLabel="Delete project"
                pendingLabel="Deleting…"
                action={deleteTribeProjectAction}
                hiddenFields={{ tribeId, projectId: project.id }}
              />
            </div>
          </details>
        ) : null}
      </CardContent>
    </Card>
  );
}
