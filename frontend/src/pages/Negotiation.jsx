import React, { useEffect, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { api, fmt } from "../api.js";

export default function Negotiation() {
  const { id } = useParams();
  const nav = useNavigate();
  const [neg, setNeg] = useState(null);
  const [stream, setStream] = useState(null);
  const [err, setErr] = useState("");
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [genContract, setGenContract] = useState(false);
  const scrollRef = useRef(null);

  const load = async () => {
    try {
      const n = await api.getNegotiation(id);
      setNeg(n);
      const s = await api.getStream(n.stream_id);
      setStream(s);
    } catch (e) { setErr(e.message); }
  };

  useEffect(() => { load(); /* eslint-disable-next-line */ }, [id]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    window.lucide?.createIcons();
  }, [neg?.messages?.length, sending]);

  if (err) return <div className="bg-rose-50 ring-1 ring-rose-200 text-rose-700 p-4 rounded-xl">{err}</div>;
  if (!neg || !stream) return <div className="text-slate-500">Loading…</div>;

  const send = async (e) => {
    e?.preventDefault?.();
    const text = draft.trim();
    if (!text || sending) return;
    setSending(true);
    setDraft("");
    // Optimistic append
    setNeg((n) => ({ ...n, messages: [...n.messages, { id: -1, role: "buyer", text, move: "", proposed_terms: null, created_at: new Date().toISOString() }] }));
    try {
      const r = await api.sendMessage(id, text);
      setNeg(r.negotiation);
    } catch (e) {
      setErr(e.message);
    } finally { setSending(false); }
  };

  const goContract = async () => {
    setGenContract(true);
    try {
      await api.generateContract(id);
      nav(`/negotiations/${id}/contract`);
    } catch (e) { setErr(e.message); }
    finally { setGenContract(false); }
  };

  const co2 = stream.co2e_per_ton * (neg.current_offer?.volume_tons || stream.tons);
  const isClosed = neg.status !== "open";

  return (
    <div className="grid lg:grid-cols-3 gap-4 fade-in">
      <div className="lg:col-span-2 bg-white rounded-2xl ring-1 ring-slate-200 flex flex-col" style={{ height: "75vh" }}>
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <Link to={`/streams/${stream.id}`} className="text-[11px] text-slate-500 hover:text-slate-700 flex items-center gap-1">
              <i data-lucide="arrow-left" className="w-3 h-3"></i> {stream.waste} · {stream.company}
            </Link>
            <div className="font-semibold text-slate-800 mt-0.5">
              You ⇄ <span className="text-emerald-700">AI agent for {stream.company}</span>
            </div>
          </div>
          <StatusBadge status={neg.status} />
        </div>
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-4 space-y-3 scroll-thin">
          {neg.messages.map((m, i) => <Message key={i} m={m} />)}
          {sending && <TypingBubble />}
        </div>
        <form onSubmit={send} className="px-4 py-3 border-t border-slate-100 flex items-end gap-2">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }}
            disabled={isClosed}
            placeholder={isClosed ? "Negotiation closed." : "Make an offer, ask about specs, push on price…"}
            rows={2}
            className="flex-1 px-3 py-2 rounded-lg ring-1 ring-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm resize-none disabled:bg-slate-50 disabled:text-slate-400"
          />
          <button type="submit" disabled={isClosed || sending || !draft.trim()}
            className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-medium flex items-center gap-2 self-stretch">
            <i data-lucide="send" className="w-4 h-4"></i> Send
          </button>
        </form>
      </div>

      <aside className="space-y-4">
        <div className="bg-white rounded-2xl ring-1 ring-slate-200 p-5">
          <div className="text-xs uppercase tracking-wide text-slate-500">Latest proposed terms</div>
          {neg.current_offer && Object.keys(neg.current_offer).length > 0 ? (
            <div className="mt-2 space-y-2 text-sm">
              <Row k="Price"   v={`$${neg.current_offer.price_per_ton}/t`} bold />
              <Row k="Volume"  v={`${fmt(neg.current_offer.volume_tons || stream.tons)} t / ${stream.frequency}`} />
              <Row k="Term"    v={`${neg.current_offer.term_months || stream.term_months} months`} />
              <Row k="Payment" v={`Net ${neg.current_offer.payment_days || stream.payment_days}`} />
              {neg.current_offer.notes && (
                <Row k="Notes" v={neg.current_offer.notes} />
              )}
            </div>
          ) : (
            <div className="mt-2 text-sm text-slate-400">No concrete offer on the table yet.</div>
          )}
        </div>

        <div className="bg-emerald-50 rounded-2xl ring-1 ring-emerald-200 p-5">
          <div className="flex items-center gap-2 text-emerald-800 font-semibold">
            <i data-lucide="leaf" className="w-4 h-4"></i> Climate impact (per cycle)
          </div>
          <div className="mt-2 text-3xl font-bold text-emerald-700">{fmt(co2)} t CO₂e</div>
          <div className="text-xs text-emerald-900/70">avoided vs. {stream.baseline_disposal}</div>
        </div>

        {neg.status === "accepted" && (
          <button onClick={goContract} disabled={genContract}
            className="w-full px-4 py-3 rounded-xl bg-slate-900 text-white font-medium flex items-center justify-center gap-2 hover:bg-slate-800 disabled:opacity-50">
            <i data-lucide="file-signature" className="w-4 h-4"></i>
            {genContract ? "Drafting contract…" : "Generate reuse contract"}
          </button>
        )}
        {neg.status === "rejected" && (
          <div className="bg-rose-50 ring-1 ring-rose-200 text-rose-700 p-4 rounded-xl text-sm">
            The seller's AI agent walked away. You can try again from the marketplace.
          </div>
        )}
      </aside>
    </div>
  );
}

function StatusBadge({ status }) {
  const map = {
    open:     { c: "bg-amber-50 text-amber-700 ring-amber-200", l: "Negotiating" },
    accepted: { c: "bg-emerald-50 text-emerald-700 ring-emerald-200", l: "Agreed" },
    rejected: { c: "bg-rose-50 text-rose-700 ring-rose-200", l: "Walked away" },
  }[status] || { c: "bg-slate-100 text-slate-700 ring-slate-200", l: status };
  return (
    <span className={`text-xs px-2 py-1 rounded-full ring-1 ${map.c}`}>{map.l}</span>
  );
}

function Message({ m }) {
  const isAgent = m.role === "agent";
  return (
    <div className={`flex ${isAgent ? "justify-start" : "justify-end"} fade-in`}>
      <div className={`max-w-[80%] ${isAgent ? "" : "text-right"}`}>
        <div className="text-[11px] text-slate-500 mb-1 flex items-center gap-1 justify-start">
          {isAgent ? (
            <>
              <span className="w-5 h-5 rounded-full bg-emerald-600 text-white grid place-items-center text-[9px] font-bold">AI</span>
              Seller agent
            </>
          ) : (
            <>
              <span className="ml-auto"></span>
              You
              <span className="w-5 h-5 rounded-full bg-slate-900 text-white grid place-items-center text-[9px] font-bold">U</span>
            </>
          )}
        </div>
        <div className={`px-4 py-2.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap ${
          isAgent
            ? "bg-slate-100 text-slate-800 rounded-tl-sm"
            : "bg-emerald-600 text-white rounded-tr-sm"
        }`}>
          {m.text}
        </div>
        {m.move && (
          <div className={`mt-1 text-[11px] text-slate-500 ${isAgent ? "" : "text-right"}`}>
            <i data-lucide="git-commit" className="w-3 h-3 inline -mt-0.5 mr-1"></i>{m.move}
          </div>
        )}
      </div>
    </div>
  );
}

function TypingBubble() {
  return (
    <div className="flex justify-start">
      <div className="px-4 py-3 rounded-2xl bg-slate-100 flex gap-1">
        {[0,1,2].map((i) => (
          <span key={i} className="w-1.5 h-1.5 rounded-full bg-slate-500 pulse-dot" style={{ animationDelay: `${i*200}ms` }} />
        ))}
      </div>
    </div>
  );
}

function Row({ k, v, bold }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-slate-500">{k}</span>
      <span className={bold ? "font-semibold text-slate-900" : "text-slate-800"}>{v}</span>
    </div>
  );
}
