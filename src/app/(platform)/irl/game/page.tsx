import { redirect } from "next/navigation";

/** The game's previous address. `/irl/connection-game` is the canonical one. */
export default function IrlGameAliasPage() {
  redirect("/irl/connection-game");
}
