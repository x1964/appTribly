import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/legal-page";
import { ButtonLink } from "@/components/ui/button";
import { APP_NAME } from "@/lib/constants";

export const metadata: Metadata = {
  title: "Contact | Tribly",
  description:
    "How to reach the Tribly team while the product is in early access.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  return (
    <LegalPage
      title="Contact"
      lead={`${APP_NAME} is in early access, so support goes through one channel: Feedback inside the app. It reaches the team directly and keeps the conversation attached to your account.`}
      sections={[
        {
          heading: "Feedback",
          body: "Sign in, open Feedback from the navigation, and describe what you need. Bug reports, account questions and privacy requests all go there. Every note is read.",
        },
        {
          heading: "Privacy requests",
          body: "Ask for a copy of your data or for your account to be removed through Feedback. Accounts are removed by the operator rather than by a self-service button.",
        },
        {
          heading: "Safety",
          body: "Report harassment, impersonation or content that breaks the terms through Feedback. Include the profile or post link so the report can be acted on.",
        },
      ]}
    >
      <ButtonLink href="/feedback" size="md">
        Open Feedback
      </ButtonLink>
    </LegalPage>
  );
}
