import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, fmt } from "../api.js";

const CAT = {
  heavy:    { c: "bg-slate-100 text-slate-700",   i: "factory" },
  chemical: { c: "bg-violet-100 text-violet-700", i: "flask-conical" },
  plastics: { c: "bg-sky-100 text-sky-700",       i: "package-2" },
  agri:     { c: "bg-amber-100 text-amber-800",   i: "wheat" },
};

export default function Marketplace() {
  const [streams, setStreams] = useState([]);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.listStreams()
      .then((s) => setStreams(s))
      .catch((e) => setErr(e.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { window.lucide?.createIcons(); });

  return (
    <div className="space-y-6 fade-in">
      <section className="relative overflow-hidden rounded-3xl bg-slate-900 text-white p-8 grid-bg">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 text-xs font-medium ring-1 ring-emerald-400/20">
            <i data-lucide="circle-dot" className="w-3 h-3"></i> Live · {streams.length} waste streams listed
          </div>
          <h1 className="mt-4 text-3xl md:text-4xl font-semibold leading-tight">
            Turn pollution into a marketplace.
          </h1>
          <p className="mt-3 text-slate-300">
            Browse industrial waste streams. Each listing has an AI agent waiting
            to negotiate on the seller's behalf — chat with it directly.
          </p>
          <div className="mt-6 flex gap-3">
            <Link to="/list" className="px-4 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-900 font-medium flex items-center gap-2">
              <i data-lucide="upload-cloud" className="w-4 h-4"></i>
              List your waste stream
            </Link>
          </div>
        </div>
      </section>

      {err && <div className="bg-rose-50 ring-1 ring-rose-200 text-rose-700 px-4 py-3 rounded-xl text-sm">{err}</div>}
      {loading && <div className="text-slate-500 text-sm">Loading streams…</div>}

      <section className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
        {streams.map((s) => {
          const cat = CAT[s.category] || CAT.heavy;
          const annualCO2 = s.co2e_per_ton * s.tons * (
            s.frequency === "weekly" ? 52 : s.frequency === "monthly" ? 12 : s.frequency === "quarterly" ? 4 : 1
          );
          return (
            <Link key={s.id} to={`/streams/${s.id}`}
              className="group bg-white rounded-2xl ring-1 ring-slate-200 hover:ring-emerald-300 hover:shadow-lg transition p-5 flex flex-col">
              <div className="flex items-start justify-between">
                <div className={`w-9 h-9 rounded-lg grid place-items-center ${cat.c}`}>
                  <i data-lucide={cat.i} className="w-4 h-4"></i>
                </div>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200">
                  {s.negotiation_count} chats
                </span>
              </div>
              <div className="mt-3 font-semibold text-slate-800">{s.waste}</div>
              <div className="text-xs text-slate-500">{s.grade || "standard grade"}</div>
              <div className="mt-3 text-xs text-slate-500">
                {s.company} · {s.location}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2 text-sm">
                <Mini label="Volume"     v={`${fmt(s.tons)} t / ${s.frequency}`} />
                <Mini label="Disposal"   v={`$${s.disposal_cost}/t`} />
                <Mini label="CO₂e / ton" v={`${s.co2e_per_ton} t`} accent />
                <Mini label="≈ annual"   v={`${fmt(annualCO2)} t CO₂e`} accent />
              </div>
              <div className="mt-4 flex items-center justify-end text-emerald-700 text-sm font-medium gap-1 group-hover:gap-2 transition-all">
                Negotiate <i data-lucide="arrow-right" className="w-4 h-4"></i>
              </div>
            </Link>
          );
        })}
      </section>
    </div>
  );
}

function Mini({ label, v, accent }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div>
      <div className={`font-semibold ${accent ? "text-emerald-700" : "text-slate-800"}`}>{v}</div>
    </div>
  );
}
