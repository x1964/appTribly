"use client";

import { Building2, MessageCircle, Search, Users } from "lucide-react";
import { cn } from "@/lib/utils";

type ProfileTab = "posts" | "about" | "tribes" | "activity";

const TABS = [
  { id: "posts" as ProfileTab, label: "Posts", icon: <MessageCircle aria-hidden="true" className="size-4" /> },
  { id: "about" as ProfileTab, label: "About", icon: <Users aria-hidden="true" className="size-4" /> },
  { id: "tribes" as ProfileTab, label: "Tribes", icon: <Building2 aria-hidden="true" className="size-4" /> },
  { id: "activity" as ProfileTab, label: "Activity", icon: <Search aria-hidden="true" className="size-4" /> },
] as const;

interface ProfileTabsProps {
  activeTab: ProfileTab;
  onTabChange: (tab: ProfileTab) => void;
}

export function ProfileTabs({ activeTab, onTabChange }: ProfileTabsProps) {
  return (
    <nav
      className="flex flex-wrap items-center gap-1 border-t border-slate-100 pt-4"
      role="tablist"
      aria-label="Profile sections"
    >
      {TABS.map((tab) => (
        <button
          key={tab.id}
          role="tab"
          aria-selected={activeTab === tab.id}
          aria-controls={`panel-${tab.id}`}
          id={`tab-${tab.id}`}
          onClick={() => onTabChange(tab.id)}
          className={cn(
            "relative flex items-center gap-1.5 py-3 px-2 text-sm font-medium transition-colors rounded-lg",
            activeTab === tab.id
              ? "text-brand-700 bg-brand-50/50"
              : "text-slate-500 hover:text-slate-700 hover:bg-slate-50",
          )}
        >
          <span aria-hidden="true">{tab.icon}</span>
          {tab.label}
        </button>
      ))}
    </nav>
  );
}