import React, { useEffect, useState } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import Layout from "./components/Layout.jsx";
import Marketplace from "./pages/Marketplace.jsx";
import ListStream from "./pages/ListStream.jsx";
import StreamDetail from "./pages/StreamDetail.jsx";
import Negotiation from "./pages/Negotiation.jsx";
import Contract from "./pages/Contract.jsx";
import SellerDashboard from "./pages/SellerDashboard.jsx";
import { api } from "./api.js";

export default function App() {
  const [llmMode, setLlmMode] = useState("…");
  useEffect(() => {
    api.health().then((h) => setLlmMode(h.llm_mode)).catch(() => setLlmMode("offline"));
  }, []);

  return (
    <Layout llmMode={llmMode}>
      <Routes>
        <Route path="/" element={<Navigate to="/marketplace" replace />} />
        <Route path="/marketplace" element={<Marketplace />} />
        <Route path="/list" element={<ListStream />} />
        <Route path="/streams/:id" element={<StreamDetail />} />
        <Route path="/negotiations/:id" element={<Negotiation />} />
        <Route path="/negotiations/:id/contract" element={<Contract />} />
        <Route path="/seller" element={<SellerDashboard />} />
        <Route path="*" element={<Navigate to="/marketplace" replace />} />
      </Routes>
    </Layout>
  );
}
