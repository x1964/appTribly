import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal-page";
import { APP_NAME } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Terms | Tribly",
  description:
    "The short terms that apply while Tribly is in early access: the service, your account, what you post, and how it ends.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms"
      lead={`These are the terms that apply while ${APP_NAME} is in early access.`}
      sections={[
        {
          heading: "The service",
          body: "Tribly is provided as it is while in early access. Features can change, pause or disappear, and there is no guarantee of availability or of any particular feature remaining.",
        },
        {
          heading: "Your account",
          body: "Give accurate details, keep your password to yourself, and use one account per person. You are responsible for what happens while signed in to your account.",
        },
        {
          heading: "What you post",
          body: "Post only what you have the right to share. Harassment, impersonation, spam and illegal content are not allowed. Content that breaks these rules can be removed, and an account can be closed.",
        },
        {
          heading: "Ending it",
          body: "You can stop using Tribly at any time. To have your account removed, sign in and send the request through Feedback.",
        },
        {
          heading: "Changes",
          body: "When these terms change materially, the new version replaces this page.",
        },
      ]}
    />
  );
}
