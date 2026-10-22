import { redirect } from "next/navigation";

/**
 * The old waiting-screen address, kept as a redirect.
 *
 * The waiting screen now lives with the rest of the line flow, at
 * `/irl/meetups/line`, so one folder holds the whole journey.
 */
export default function IrlLineAliasPage() {
  redirect("/irl/meetups/line");
}
