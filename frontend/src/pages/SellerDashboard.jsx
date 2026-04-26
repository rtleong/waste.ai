import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, fmt } from "../api.js";

export default function SellerDashboard() {
  const [streams, setStreams] = useState([]);
  const [neg, setNeg] = useState([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    Promise.all([api.listStreams(), api.listNegotiations()])
      .then(([s, n]) => { setStreams(s); setNeg(n); })
      .catch((e) => setErr(e.message));
  }, []);

  useEffect(() => { window.lucide?.createIcons(); });

  if (err) return <div className="bg-rose-50 ring-1 ring-rose-200 text-rose-700 p-4 rounded-xl">{err}</div>;

  const byStream = (sid) => neg.filter((n) => n.stream_id === sid);
  const accepted = neg.filter((n) => n.status === "accepted");
  const open = neg.filter((n) => n.status === "open");

  return (
    <div className="space-y-6 fade-in">
      <section className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Stat icon="layers"   k="Listed streams"      v={streams.length} tone="slate" />
        <Stat icon="messages-square" k="Open negotiations" v={open.length} tone="amber" />
        <Stat icon="handshake" k="Deals closed"        v={accepted.length} tone="emerald" />
        <Stat icon="leaf"      k="CO₂e committed (t)"  v={fmt(accepted.reduce((s, n) => {
          const stream = streams.find((x) => x.id === n.stream_id);
          if (!stream || !n.final_terms) return s;
          return s + stream.co2e_per_ton * (n.final_terms.volume_tons || stream.tons);
        }, 0))} tone="emerald" />
      </section>

      <section className="bg-white rounded-2xl ring-1 ring-slate-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-slate-800">Your streams</h2>
          <Link to="/list" className="text-sm text-emerald-700 hover:underline flex items-center gap-1">
            <i data-lucide="plus" className="w-4 h-4"></i> New listing
          </Link>
        </div>
        <div className="divide-y divide-slate-100">
          {streams.map((s) => {
            const ns = byStream(s.id);
            return (
              <div key={s.id} className="py-3 flex items-center gap-4">
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-slate-800 truncate">{s.waste} · {s.grade || "std grade"}</div>
                  <div className="text-xs text-slate-500">{s.company} · {s.location} · {fmt(s.tons)} t / {s.frequency}</div>
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Policy: floor ${s.floor_price}/t · target ${s.target_price}/t · {s.term_months}mo · Net {s.payment_days}
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1 text-xs">
                  <span className="text-slate-500">{ns.length} chats</span>
                  <span className="text-emerald-700">{ns.filter((n) => n.status === "accepted").length} closed</span>
                </div>
                <Link to={`/streams/${s.id}`} className="text-emerald-700 text-sm hover:underline flex items-center gap-1">
                  Open <i data-lucide="arrow-right" className="w-3 h-3"></i>
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      <section className="bg-white rounded-2xl ring-1 ring-slate-200 p-6">
        <h2 className="font-semibold text-slate-800 mb-4">Recent buyer chats</h2>
        {neg.length === 0 ? (
          <div className="text-sm text-slate-500">No negotiations yet — buyers can find your listings on the marketplace.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {neg.slice(0, 10).map((n) => {
              const stream = streams.find((x) => x.id === n.stream_id);
              const last = n.messages[n.messages.length - 1];
              return (
                <Link key={n.id} to={`/negotiations/${n.id}`} className="py-3 flex items-center gap-4 hover:bg-slate-50 -mx-2 px-2 rounded-lg">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-slate-800">
                      {n.buyer_name}{n.buyer_company ? ` · ${n.buyer_company}` : ""} on <i>{stream?.waste || "?"}</i>
                    </div>
                    <div className="text-xs text-slate-500 truncate">{last?.text || "—"}</div>
                  </div>
                  <span className={`text-[11px] px-2 py-0.5 rounded-full ring-1 ${
                    n.status === "open" ? "bg-amber-50 text-amber-700 ring-amber-200"
                    : n.status === "accepted" ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                    : "bg-rose-50 text-rose-700 ring-rose-200"
                  }`}>{n.status}</span>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

function Stat({ icon, k, v, tone }) {
  return (
    <div className="bg-white rounded-2xl p-5 ring-1 ring-slate-200">
      <div className={`w-9 h-9 rounded-lg grid place-items-center bg-${tone}-50 text-${tone}-700`}>
        <i data-lucide={icon} className="w-4 h-4"></i>
      </div>
      <div className="mt-3 text-2xl font-semibold text-slate-900">{v}</div>
      <div className="text-xs text-slate-500 mt-0.5">{k}</div>
    </div>
  );
}
