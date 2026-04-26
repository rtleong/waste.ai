import React, { useEffect } from "react";
import { NavLink, useLocation } from "react-router-dom";

const NAV = [
  { to: "/marketplace", label: "Marketplace",  icon: "store" },
  { to: "/list",        label: "List a stream", icon: "upload-cloud" },
  { to: "/seller",      label: "Seller console", icon: "factory" },
];

export default function Layout({ children, llmMode }) {
  const loc = useLocation();
  useEffect(() => { window.lucide?.createIcons(); }, [loc.pathname, children]);

  return (
    <div className="min-h-full flex">
      <aside className="w-60 shrink-0 bg-white border-r border-slate-200 hidden md:flex flex-col">
        <div className="px-5 py-5 flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white grid place-items-center font-bold">W</div>
          <div>
            <div className="font-semibold leading-tight">Waste.ai</div>
            <div className="text-[11px] text-slate-500 leading-tight">
              AI negotiator · LLM: <span className={llmMode === "live" ? "text-emerald-700" : "text-amber-700"}>{llmMode}</span>
            </div>
          </div>
        </div>
        <nav className="px-3 py-2 space-y-1">
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              className={({ isActive }) =>
                `w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition ${
                  isActive
                    ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200"
                    : "text-slate-600 hover:bg-slate-50"
                }`
              }
            >
              <i data-lucide={n.icon} className="w-4 h-4"></i>
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto p-3">
          <div className="rounded-xl bg-slate-900 text-white p-4 text-xs leading-relaxed">
            <div className="flex items-center gap-2 font-semibold">
              <i data-lucide="leaf" className="w-4 h-4 text-emerald-300"></i>
              Live impact
            </div>
            <div className="mt-2">
              <div className="text-emerald-300 text-2xl font-bold">14,820 t</div>
              <div className="text-slate-400">CO₂e avoided this month</div>
            </div>
          </div>
        </div>
      </aside>
      <main className="flex-1 min-w-0">
        <header className="h-14 px-6 flex items-center justify-between border-b border-slate-200 bg-white sticky top-0 z-10">
          <div className="font-medium text-slate-700">Waste.ai marketplace</div>
          <div className="flex items-center gap-3">
            <span className="text-xs text-slate-500 hidden sm:inline">demo · no auth</span>
            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-emerald-700 text-white grid place-items-center text-xs font-semibold">RL</div>
          </div>
        </header>
        <div className="p-6 max-w-7xl mx-auto">{children}</div>
      </main>
    </div>
  );
}
