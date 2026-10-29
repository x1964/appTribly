import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal-page";
import { APP_NAME } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Privacy | Tribly",
  description:
    "What Tribly stores while it is in early access, who can see it, and the controls a member has over their own profile.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy"
      lead={`${APP_NAME} stores only what it needs to run. This page lists what that is while the product is in early access.`}
      sections={[
        {
          heading: "What is stored",
          body: "Your email address, the display name and username you choose, the interests you select, and anything you write or upload: posts, replies, messages, events and profile pictures. Signing up with Google also shares your name, email address and Google account identifier with the authentication provider.",
        },
        {
          heading: "Who can see it",
          body: "Your profile is private by default. You appear in discovery only after you choose to, and your email address is never shown to another member. What you post inside a tribe, a circle or an event is visible to the people who can see that space.",
        },
        {
          heading: "Where it lives",
          body: "Data is stored in Supabase (Postgres and file storage) and the site is served by Vercel. Access is enforced in the database with row level security, so a row is not returned just because a page asks for it.",
        },
        {
          heading: "Your controls",
          body: "You can edit your profile and your visibility in Account settings, and delete what you own from the interface: posts, comments, messages, projects, tasks and circles each have their own delete control. Accounts are currently removed by the operator rather than by a self-service button; ask through Feedback inside the app and the request is handled deliberately.",
        },
        {
          heading: "Requests",
          body: "For a privacy question or an account-removal request, sign in and use Feedback in the app. It is the only support channel while the product is this small.",
        },
      ]}
    />
  );
}
