// Baisser d'un coup les prix en gros de tous les articles d'une boutique : aperçu, application, annulation.
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { API_URL } from "../lib/api";

const ORANGE = "#F5720C";
const champ = { padding: 9, borderRadius: 6, border: "1px solid #ddd", boxSizing: "border-box", fontSize: 14 };
const bouton = (actif = true, plein = true, couleur = ORANGE) => ({
  padding: "9px 14px", borderRadius: 6, fontWeight: 600, fontSize: 13, cursor: actif ? "pointer" : "default",
  border: `1px solid ${couleur}`, background: plein ? couleur : "#fff", color: plein ? "#fff" : couleur, opacity: actif ? 1 : 0.5,
});
const carte = { background: "#fff", border: "1px solid #eee", borderRadius: 10, padding: 14, marginBottom: 14 };

async function api(chemin, options = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  const r = await fetch(`${API_URL}/api/admin-prix-gros${chemin}`, { ...options, headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Erreur ${r.status}`);
  return d;
}

export default function AdminPrixGros() {
  const [boutiques, setBoutiques] = useState(null);
  const [dernier, setDernier] = useState(null);
  const [boutiqueId, setBoutiqueId] = useState("");
  const [mode, setMode] = useState("baisse");
  const [valeur, setValeur] = useState("30");
  const [apercu, setApercu] = useState(null);
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);

  async function charger() {
    try {
      setBoutiques(await api("/boutiques"));
      setDernier(await api("/dernier").catch(() => null));
    } catch (e) { setErreur(e.message); }
  }
  useEffect(() => { charger(); }, []);

  const corps = () => JSON.stringify({ boutique_id: boutiqueId, mode, valeur: Number(valeur) });
  const reinit = () => { setApercu(null); setMessage(""); setErreur(""); };

  async function voirApercu() {
    reinit(); setOccupe(true);
    try { setApercu(await api("/apercu", { method: "POST", body: corps() })); } catch (e) { setErreur(e.message); }
    setOccupe(false);
  }
  async function appliquer() {
    if (!window.confirm(`Modifier le prix en gros de ${apercu.a_modifier} article(s) ? Vous pourrez annuler juste après.`)) return;
    setOccupe(true); setErreur("");
    try {
      const r = await api("/appliquer", { method: "POST", body: corps() });
      setMessage(`✅ ${r.modifies} article(s) modifié(s)${r.echecs ? ` — ${r.echecs} échec(s)` : ""}.`);
      setApercu(null); await charger();
    } catch (e) { setErreur(e.message); }
    setOccupe(false);
  }
  async function annuler() {
    if (!window.confirm("Remettre les anciens prix en gros de cette dernière modification ?")) return;
    setOccupe(true); setErreur("");
    try { const r = await api("/annuler", { method: "POST", body: JSON.stringify({ batch_id: dernier.batch_id }) }); setMessage(`↩️ ${r.restaures} prix remis comme avant.`); setApercu(null); await charger(); }
    catch (e) { setErreur(e.message); }
    setOccupe(false);
  }

  const boutique = boutiques?.find((b) => b.id === boutiqueId);
  const fmt = (n, d) => `${Number(n).toLocaleString("fr-FR")} ${d}`;

  return (
    <div style={{ padding: 16, maxWidth: 760 }}>
      <h2 style={{ margin: "0 0 4px" }}>Prix en gros — baisse en masse</h2>
      <p style={{ margin: "0 0 14px", color: "#666", fontSize: 13 }}>Corrige d'un coup le prix en gros de tous les articles d'une boutique. Vous voyez un aperçu avant, et vous pouvez annuler après.</p>
      {erreur && <p style={{ color: "#c62828", fontSize: 13 }}>{erreur}</p>}
      {message && <p style={{ color: "#2e7d32", fontSize: 13 }}>{message}</p>}

      {dernier && (
        <div style={{ ...carte, background: "#FFF8F0" }}>
          <div style={{ fontSize: 13 }}>Dernière modification : <b>{dernier.boutique || "boutique"}</b> — {dernier.nb} article(s) — {new Date(dernier.date).toLocaleString("fr-FR")}</div>
          <button style={{ ...bouton(!occupe, false, "#c62828"), marginTop: 8 }} disabled={occupe} onClick={annuler}>Annuler cette modification</button>
        </div>
      )}

      <div style={carte}>
        {!boutiques && !erreur && <p>Chargement…</p>}
        {boutiques && boutiques.length === 0 && <p style={{ color: "#888", fontSize: 13 }}>Aucun article avec un prix en gros.</p>}
        {boutiques && boutiques.length > 0 && (
          <>
            <label style={{ fontSize: 13 }}>Boutique<br />
              <select style={{ ...champ, width: "100%" }} value={boutiqueId} onChange={(e) => { setBoutiqueId(e.target.value); reinit(); }}>
                <option value="">— Choisir —</option>
                {boutiques.map((b) => <option key={b.id} value={b.id}>{b.nom} ({b.nb} article{b.nb > 1 ? "s" : ""} avec prix en gros)</option>)}
              </select>
            </label>

            <div style={{ marginTop: 12, fontSize: 13 }}>
              <label style={{ display: "block", marginBottom: 6 }}><input type="radio" checked={mode === "baisse"} onChange={() => { setMode("baisse"); setValeur("30"); reinit(); }} /> <b>Baisser</b> le prix en gros actuel de <input type="number" style={{ ...champ, width: 70, padding: 5 }} value={mode === "baisse" ? valeur : ""} disabled={mode !== "baisse"} onChange={(e) => { setValeur(e.target.value); reinit(); }} /> %</label>
              <label style={{ display: "block" }}><input type="radio" checked={mode === "ratio"} onChange={() => { setMode("ratio"); setValeur("80"); reinit(); }} /> <b>Fixer</b> le prix en gros à <input type="number" style={{ ...champ, width: 70, padding: 5 }} value={mode === "ratio" ? valeur : ""} disabled={mode !== "ratio"} onChange={(e) => { setValeur(e.target.value); reinit(); }} /> % du prix normal</label>
              <p style={{ fontSize: 11, color: "#888", margin: "6px 0 0" }}>Le prix en gros ne dépasse jamais 90 % du prix normal.</p>
            </div>

            <button style={{ ...bouton(!!boutiqueId && !occupe), marginTop: 12 }} disabled={!boutiqueId || occupe} onClick={voirApercu}>Voir l'aperçu</button>
          </>
        )}
      </div>

      {apercu && (
        <div style={carte}>
          <p style={{ margin: "0 0 8px", fontSize: 14 }}><b>{boutique?.nom}</b> : {apercu.a_modifier} article(s) seront modifiés sur {apercu.total}.</p>
          {apercu.plafonnes > 0 && <p style={{ fontSize: 12, color: "#C9560A", margin: "0 0 8px" }}>{apercu.plafonnes} article(s) avaient un prix en gros égal ou supérieur au prix normal : ils seront ramenés à 90 % du prix normal.</p>}
          {apercu.exemples.length > 0 && (
            <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
              <thead><tr style={{ textAlign: "left", color: "#888" }}><th style={{ padding: 4 }}>Article</th><th>Prix normal</th><th>Gros avant</th><th>Gros après</th></tr></thead>
              <tbody>
                {apercu.exemples.map((l) => (
                  <tr key={l.id} style={{ borderTop: "1px solid #f0f0f0" }}>
                    <td style={{ padding: 4, maxWidth: 200, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.nom}</td>
                    <td>{fmt(l.prix, l.devise)}</td><td style={{ color: "#c62828" }}>{fmt(l.ancien, l.devise)}</td><td style={{ color: "#2e7d32", fontWeight: 700 }}>{fmt(l.nouveau, l.devise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {apercu.a_modifier > apercu.exemples.length && <p style={{ fontSize: 11, color: "#888" }}>… et {apercu.a_modifier - apercu.exemples.length} autre(s).</p>}
          {apercu.a_modifier > 0 && <button style={{ ...bouton(!occupe), marginTop: 10 }} disabled={occupe} onClick={appliquer}>Appliquer à {apercu.a_modifier} article(s)</button>}
        </div>
      )}
    </div>
  );
}
