import React, { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { api, fmt } from "../api.js";

export default function Contract() {
  const { id } = useParams();
  const [contract, setContract] = useState(null);
  const [neg, setNeg] = useState(null);
  const [stream, setStream] = useState(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const c = await api.getContract(id);
        setContract(c);
        const n = await api.getNegotiation(id);
        setNeg(n);
        const s = await api.getStream(n.stream_id);
        setStream(s);
      } catch (e) { setErr(e.message); }
    })();
  }, [id]);

  useEffect(() => { window.lucide?.createIcons(); });

  if (err) return <div className="bg-rose-50 ring-1 ring-rose-200 text-rose-700 p-4 rounded-xl">{err}</div>;
  if (!contract || !neg || !stream) return <div className="text-slate-500">Loading contract…</div>;

  const t = contract.terms || {};
  const cycles = ({ weekly: 52, monthly: 12, quarterly: 4, "one-off": 1 }[stream.frequency] || 12);
  const annualCO2 = contract.co2e_avoided_tons * cycles;

  return (
    <div className="grid lg:grid-cols-3 gap-4 fade-in">
      <article className="lg:col-span-2 bg-white rounded-2xl ring-1 ring-slate-200 p-8">
        <Link to={`/negotiations/${id}`} className="text-xs text-slate-500 hover:text-slate-700 flex items-center gap-1">
          <i data-lucide="arrow-left" className="w-3 h-3"></i> Back to negotiation
        </Link>
        <div className="text-xs uppercase tracking-widest text-emerald-700 font-semibold mt-2">
          Reuse offtake agreement · drafted by Waste.ai
        </div>
        <pre className="prose prose-slate mt-4 whitespace-pre-wrap font-sans text-[14px] leading-relaxed text-slate-800">
{contract.body_markdown}
        </pre>
        <div className="mt-6 flex flex-wrap gap-2">
          <button onClick={() => copyText(contract.body_markdown)}
            className="px-3 py-2 rounded-lg ring-1 ring-slate-200 text-slate-700 text-sm flex items-center gap-2 hover:bg-slate-50">
            <i data-lucide="copy" className="w-4 h-4"></i> Copy markdown
          </button>
          <button onClick={() => downloadText(`waste-ai-contract-${id}.md`, contract.body_markdown)}
            className="px-3 py-2 rounded-lg ring-1 ring-slate-200 text-slate-700 text-sm flex items-center gap-2 hover:bg-slate-50">
            <i data-lucide="download" className="w-4 h-4"></i> Download .md
          </button>
        </div>
      </article>

      <aside className="space-y-4">
        <div className="bg-emerald-600 text-white rounded-2xl p-5">
          <div className="text-emerald-100 text-xs uppercase tracking-wide">Deal value · per cycle</div>
          <div className="text-3xl font-bold mt-1">${fmt((t.price_per_ton || 0) * (t.volume_tons || 0))}</div>
          <div className="text-emerald-100 text-xs mt-1">${t.price_per_ton}/t × {fmt(t.volume_tons)} t</div>
        </div>
        <div className="bg-white rounded-2xl ring-1 ring-slate-200 p-5">
          <div className="text-xs uppercase tracking-wide text-slate-500">CO₂e avoided</div>
          <div className="text-3xl font-bold text-emerald-700 mt-1">{fmt(contract.co2e_avoided_tons)} t / cycle</div>
          <div className="text-xs text-slate-500">≈ {fmt(annualCO2)} t / year</div>
        </div>
        <div className="bg-white rounded-2xl ring-1 ring-slate-200 p-4">
          <div className="text-xs uppercase tracking-wide text-slate-500 mb-2">Final terms</div>
          <Row k="Price"   v={`$${t.price_per_ton}/t`} bold />
          <Row k="Volume"  v={`${fmt(t.volume_tons)} t`} />
          <Row k="Term"    v={`${t.term_months} months`} />
          <Row k="Payment" v={`Net ${t.payment_days}`} />
        </div>
      </aside>
    </div>
  );
}

function Row({ k, v, bold }) {
  return (
    <div className="flex items-center justify-between text-sm py-0.5">
      <span className="text-slate-500">{k}</span>
      <span className={bold ? "font-semibold text-slate-900" : "text-slate-800"}>{v}</span>
    </div>
  );
}

function copyText(t) {
  navigator.clipboard?.writeText(t);
}

function downloadText(filename, text) {
  const blob = new Blob([text], { type: "text/markdown" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
