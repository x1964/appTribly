/**
 * The product's screen transition.
 *
 * A `template` remounts on every client-side navigation inside `(platform)` —
 * unlike a layout, which persists — so this wrapper is the one place a
 * "screen change" can be animated without touching every page. `screen-in` is
 * a quarter-second fade-and-settle: enough to read as a native push, short
 * enough that it never feels like waiting. The global reduced-motion rule
 * already collapses it for anyone who asked for less motion.
 */
export default function PlatformTemplate({ children }: { children: React.ReactNode }) {
  return <div className="animate-screen-in">{children}</div>;
}
