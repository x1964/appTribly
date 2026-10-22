import { Search } from "lucide-react";

export function ActivityTab() {
  return (
    <div className="py-12 text-center">
      <Search className="mx-auto h-12 w-12 text-slate-300" />
      <h3 className="mt-3 text-lg font-medium text-slate-900">Activity feed</h3>
      <p className="mt-1 text-slate-500">
        Recent likes, comments, tribe joins, and session RSVPs will appear here.
      </p>
    </div>
  );
}