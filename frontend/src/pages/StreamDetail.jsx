import React, { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { api, fmt } from "../api.js";

export default function StreamDetail() {
  const { id } = useParams();
  const nav = useNavigate();
  const [stream, setStream] = useState(null);
  const [err, setErr] = useState("");
  const [form, setForm] = useState({ buyer_name: "", buyer_company: "", buyer_use_case: "" });
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    api.getStream(id).then(setStream).catch((e) => setErr(e.message));
  }, [id]);

  useEffect(() => { window.lucide?.createIcons(); });

  if (err) return <div className="bg-rose-50 ring-1 ring-rose-200 text-rose-700 p-4 rounded-xl">{err}</div>;
  if (!stream) return <div className="text-slate-500">Loading…</div>;

  const submit = async (e) => {
    e.preventDefault();
    if (!form.buyer_name) return;
    setStarting(true);
    try {
      const n = await api.createNegotiation({ stream_id: stream.id, ...form });
      nav(`/negotiations/${n.id}`);
    } catch (e) { setErr(e.message); }
    finally { setStarting(false); }
  };

  const annualCO2 = stream.co2e_per_ton * stream.tons * (
    stream.frequency === "weekly" ? 52 : stream.frequency === "monthly" ? 12 : stream.frequency === "quarterly" ? 4 : 1
  );

  return (
    <div className="grid lg:grid-cols-3 gap-4 fade-in">
      <div className="lg:col-span-2 bg-white rounded-2xl ring-1 ring-slate-200 p-6">
        <Link to="/marketplace" className="text-xs text-slate-500 hover:text-slate-700 flex items-center gap-1">
          <i data-lucide="arrow-left" className="w-3 h-3"></i> Back to marketplace
        </Link>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">{stream.waste}</h1>
        <div className="text-sm text-slate-500">{stream.grade || "standard grade"}</div>

        <div className="mt-5 grid grid-cols-2 gap-4 text-sm">
          <Field k="Seller"        v={stream.company} />
          <Field k="Location"      v={stream.location} />
          <Field k="Volume"        v={`${fmt(stream.tons)} t / ${stream.frequency}`} />
          <Field k="Contaminants"  v={stream.contaminants || "within published spec"} />
          <Field k="Term offered"  v={`${stream.term_months} months`} />
          <Field k="Payment terms" v={`Net ${stream.payment_days} days`} />
        </div>

        <div className="mt-6 p-4 bg-emerald-50 ring-1 ring-emerald-200 rounded-xl">
          <div className="flex items-center gap-2 text-emerald-800 font-semibold">
            <i data-lucide="leaf" className="w-4 h-4"></i> Climate impact
          </div>
          <div className="mt-1 text-sm text-emerald-900/80">
            <b>{stream.co2e_per_ton} t CO₂e</b> avoided per ton of reuse vs.{" "}
            <i>{stream.baseline_disposal}</i>. Annualized at this volume: <b>{fmt(annualCO2)} t CO₂e</b>.
          </div>
        </div>
      </div>

      <aside className="bg-white rounded-2xl ring-1 ring-slate-200 p-6 h-fit">
        <h2 className="font-semibold text-slate-800">Open a negotiation</h2>
        <p className="text-xs text-slate-500 mt-1">
          You'll chat with the seller's AI agent. It knows the seller's policy and will negotiate price + terms with you.
        </p>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <Input label="Your name *" value={form.buyer_name}
            onChange={(v) => setForm({ ...form, buyer_name: v })} />
          <Input label="Your company" value={form.buyer_company}
            onChange={(v) => setForm({ ...form, buyer_company: v })} />
          <Input label="What will you use it for?" value={form.buyer_use_case}
            onChange={(v) => setForm({ ...form, buyer_use_case: v })}
            placeholder="e.g. PPC clinker substitute" />
          <button disabled={starting || !form.buyer_name}
            className="w-full px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium flex items-center justify-center gap-2">
            <i data-lucide="messages-square" className="w-4 h-4"></i>
            {starting ? "Opening chat…" : "Start negotiation"}
          </button>
        </form>
      </aside>
    </div>
  );
}

function Field({ k, v }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{k}</div>
      <div className="text-slate-800">{v}</div>
    </div>
  );
}

function Input({ label, value, onChange, placeholder }) {
  return (
    <label className="block">
      <div className="text-xs font-medium text-slate-600 mb-1">{label}</div>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder}
        className="w-full px-3 py-2 rounded-lg ring-1 ring-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm" />
    </label>
  );
}
