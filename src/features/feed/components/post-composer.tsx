import { PostForm } from "@/features/feed/components/post-form";
import { emptyPostForm } from "@/features/feed/schemas";
import { Avatar } from "@/components/ui/avatar";
import { Card } from "@/components/ui/card";
import type { SkillCategoryGroup } from "@/features/skills/types";

/**
 * The composer at the top of the feed.
 *
 * It shows the signed-in member's real picture and name and nothing else — no
 * placeholder author, no invented reach numbers. Image attachments are still not
 * offered: the `avatars` bucket holds profile pictures only, and post images need
 * a bucket and policy set of their own first (documented as deferred in
 * docs/PRODUCT_SPEC.md). A preview that never uploaded anything would be a lie.
 */
export function PostComposer({
  viewer,
  tagGroups,
  tribeOptions,
}: {
  viewer: { displayName: string; username: string; avatarUrl: string | null };
  tagGroups: SkillCategoryGroup[];
  tribeOptions: Array<{ value: string; label: string }>;
}) {
  return (
    <Card
      id="composer"
      className="scroll-mt-24 p-4 transition-shadow focus-within:ring-2 focus-within:ring-brand-500/20 sm:p-5"
    >
      <div className="flex items-start gap-3.5">
        <Avatar
          name={viewer.displayName}
          src={viewer.avatarUrl}
          className="mt-0.5 ring-1 ring-slate-900/5"
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm text-slate-600">
            <span className="font-medium text-slate-900">{viewer.displayName}</span>, share what
            you are building, learning or stuck on.
          </p>
          <div className="mt-3">
            <PostForm
              mode="create"
              defaults={emptyPostForm()}
              tagGroups={tagGroups}
              tribeOptions={tribeOptions}
              compact
            />
          </div>
        </div>
      </div>
    </Card>
  );
}
