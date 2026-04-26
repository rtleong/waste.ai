import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api.js";

const CATS = [
  { key: "heavy",    label: "Heavy industry",     hint: "slag, fly ash, scrap, mill scale", default: "Steel slag" },
  { key: "chemical", label: "Chemical / solvents", hint: "spent solvents, acids, glycols",  default: "Spent solvents" },
  { key: "plastics", label: "Plastics / polymers", hint: "regrind, off-spec resin, purge",  default: "PP regrind" },
  { key: "agri",     label: "Food & agricultural", hint: "spent grain, whey, pomace",       default: "Brewery spent grain" },
];

const WASTE_BY_CAT = {
  heavy:    ["Steel slag", "Fly ash", "Mill scale"],
  chemical: ["Spent solvents", "Spent sulfuric acid"],
  plastics: ["PP regrind", "HDPE flake"],
  agri:     ["Brewery spent grain", "Whey permeate"],
};

const EMPTY = {
  company: "", location: "", category: "heavy", waste: "Steel slag",
  grade: "", contaminants: "",
  tons: 1000, frequency: "monthly", disposal_cost: 20,
  floor_price: 8, target_price: 14, min_volume: 800,
  term_months: 12, payment_days: 30,
};

export default function ListStream() {
  const nav = useNavigate();
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => { window.lucide?.createIcons(); });

  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    if (!f.company || !f.location) return;
    setBusy(true); setErr("");
    try {
      const s = await api.createStream({
        ...f,
        tons: +f.tons, disposal_cost: +f.disposal_cost,
        floor_price: +f.floor_price, target_price: +f.target_price,
        min_volume: +f.min_volume, term_months: +f.term_months, payment_days: +f.payment_days,
      });
      nav(`/streams/${s.id}`);
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="space-y-4 fade-in max-w-3xl">
      <div className="bg-white rounded-2xl ring-1 ring-slate-200 p-6">
        <h2 className="text-lg font-semibold text-slate-800">List a waste stream</h2>
        <p className="text-sm text-slate-500">
          Your AI agent will negotiate using the policy you set below. Buyers chat with the agent — you review the resulting contracts.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-4">
          <div className="col-span-2">
            <Label>Category</Label>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {CATS.map((c) => (
                <button type="button" key={c.key}
                  onClick={() => { set("category", c.key); set("waste", c.default); }}
                  className={`text-left p-3 rounded-xl ring-1 transition ${
                    f.category === c.key
                      ? "ring-emerald-500 bg-emerald-50"
                      : "ring-slate-200 bg-white hover:bg-slate-50"
                  }`}>
                  <div className="text-sm font-medium text-slate-800">{c.label}</div>
                  <div className="text-xs text-slate-500 mt-0.5">{c.hint}</div>
                </button>
              ))}
            </div>
          </div>

          <Field label="Company / facility *">
            <input value={f.company} onChange={(e) => set("company", e.target.value)} className={inp} />
          </Field>
          <Field label="Location *">
            <input value={f.location} onChange={(e) => set("location", e.target.value)} className={inp} />
          </Field>

          <Field label="Waste type">
            <select value={f.waste} onChange={(e) => set("waste", e.target.value)} className={inp}>
              {WASTE_BY_CAT[f.category].map((w) => <option key={w}>{w}</option>)}
            </select>
          </Field>
          <Field label="Grade / spec">
            <input value={f.grade} onChange={(e) => set("grade", e.target.value)} className={inp} />
          </Field>

          <Field label="Volume (tons)">
            <input type="number" value={f.tons} onChange={(e) => set("tons", e.target.value)} className={inp} />
          </Field>
          <Field label="Frequency">
            <select value={f.frequency} onChange={(e) => set("frequency", e.target.value)} className={inp}>
              <option>weekly</option><option>monthly</option><option>quarterly</option><option>one-off</option>
            </select>
          </Field>

          <Field label="Contaminants / notes" full>
            <input value={f.contaminants} onChange={(e) => set("contaminants", e.target.value)} className={inp} />
          </Field>

          <Field label="Current disposal cost ($/t)">
            <input type="number" value={f.disposal_cost} onChange={(e) => set("disposal_cost", e.target.value)} className={inp} />
          </Field>
        </div>
      </div>

      <div className="bg-white rounded-2xl ring-1 ring-slate-200 p-6">
        <h3 className="text-base font-semibold text-slate-800 flex items-center gap-2">
          <i data-lucide="shield-check" className="w-4 h-4 text-emerald-600"></i> Negotiation policy
        </h3>
        <p className="text-xs text-slate-500 mt-1">The AI agent will never reveal these numbers and never agree below your floor.</p>
        <div className="mt-4 grid grid-cols-2 gap-4">
          <Field label="Floor price ($/t)">
            <input type="number" value={f.floor_price} onChange={(e) => set("floor_price", e.target.value)} className={inp} />
          </Field>
          <Field label="Target price ($/t)">
            <input type="number" value={f.target_price} onChange={(e) => set("target_price", e.target.value)} className={inp} />
          </Field>
          <Field label="Minimum volume / cycle (t)">
            <input type="number" value={f.min_volume} onChange={(e) => set("min_volume", e.target.value)} className={inp} />
          </Field>
          <Field label="Preferred term (months)">
            <input type="number" value={f.term_months} onChange={(e) => set("term_months", e.target.value)} className={inp} />
          </Field>
          <Field label="Preferred payment (Net days)">
            <input type="number" value={f.payment_days} onChange={(e) => set("payment_days", e.target.value)} className={inp} />
          </Field>
        </div>
      </div>

      {err && <div className="bg-rose-50 ring-1 ring-rose-200 text-rose-700 px-4 py-3 rounded-xl text-sm">{err}</div>}

      <div className="flex justify-end">
        <button disabled={busy}
          className="px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-medium flex items-center gap-2">
          <i data-lucide="upload-cloud" className="w-4 h-4"></i>
          {busy ? "Listing…" : "List stream & activate AI agent"}
        </button>
      </div>
    </form>
  );
}

const inp = "w-full px-3 py-2 rounded-lg ring-1 ring-slate-200 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm";
function Label({ children }) { return <div className="text-xs font-medium text-slate-600 mb-1">{children}</div>; }
function Field({ label, children, full }) {
  return <div className={full ? "col-span-2" : ""}><Label>{label}</Label>{children}</div>;
}
