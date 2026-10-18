import { SettingsNav } from "@/features/profiles/components/settings-nav";

/**
 * Settings shell. Renders `children` outside any Suspense boundary so each
 * settings page owns its own data/loading state (Cache Components rule).
 */
export default function SettingsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-6 px-4 py-8 sm:px-6">
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">Settings</h1>
        <SettingsNav />
      </header>
      {children}
    </div>
  );
}
