"use client";

import { track } from "@vercel/analytics";

/**
 * The product's analytics vocabulary, in one thin wrapper.
 *
 * The project already ships Vercel Web Analytics (mounted once in the root
 * layout), so there is no new third-party script here and no second provider.
 * `track` is a queueing no-op when the script is absent — in development, in a
 * self-hosted build or behind a privacy tool — so a missing endpoint can never
 * throw inside a click handler.
 *
 * Events are named in snake_case because that is the convention the Vercel
 * dashboard groups by. Properties carry only coarse marketing context (which
 * button, which section); nothing about a member, a session or an account is
 * sent from these helpers.
 */

export type AnalyticsEvent = "cta_click" | "signup_start" | "signup_complete";

export type AnalyticsProperties = Record<
  string,
  string | number | boolean | null | undefined
>;

export function trackEvent(
  event: AnalyticsEvent,
  properties: AnalyticsProperties = {},
): void {
  try {
    track(event, properties);
  } catch {
    // Analytics is observability, not behaviour: a blocked or failed beacon
    // must never stop the click that produced it.
  }
}
