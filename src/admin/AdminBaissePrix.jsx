// Baisser d'un montant fixe (en $) tous les articles d'un type, dans toutes les boutiques. Aperçu avant, annulation après.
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
  const r = await fetch(`${API_URL}/api/admin-baisse-prix${chemin}`, { ...options, headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Erreur ${r.status}`);
  return d;
}
const usd = (n) => `${Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} $`;

export default function AdminBaissePrix() {
  const [types, setTypes] = useState(null);
  const [dernier, setDernier] = useState(null);
  const [filtre, setFiltre] = useState("");
  const [typeId, setTypeId] = useState("");
  const [montant, setMontant] = useState("10");
  const [apercu, setApercu] = useState(null);
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);

  async function charger() {
    try { setTypes(await api("/types")); setDernier(await api("/dernier").catch(() => null)); } catch (e) { setErreur(e.message); }
  }
  useEffect(() => { charger(); }, []);

  const corps = () => JSON.stringify({ sous_categorie_id: typeId, montant: Number(montant) });
  const reinit = () => { setApercu(null); setMessage(""); setErreur(""); };

  async function voirApercu() {
    reinit(); setOccupe(true);
    try { setApercu(await api("/apercu", { method: "POST", body: corps() })); } catch (e) { setErreur(e.message); }
    setOccupe(false);
  }
  async function appliquer() {
    if (!window.confirm(`Baisser de ${usd(montant)} le prix de ${apercu.a_modifier} article(s) dans ${apercu.boutiques} boutique(s) ?\n\nType : ${apercu.type}\nVous pourrez annuler juste après.`)) return;
    setOccupe(true); setErreur("");
    try {
      const r = await api("/appliquer", { method: "POST", body: corps() });
      setMessage(`✅ ${r.modifies} article(s) baissé(s) de ${usd(montant)}${r.echecs ? ` — ${r.echecs} échec(s)` : ""}.`);
      setApercu(null); await charger();
    } catch (e) { setErreur(e.message); }
    setOccupe(false);
  }
  async function annuler() {
    if (!window.confirm("Remettre les anciens prix de cette dernière baisse ?")) return;
    setOccupe(true); setErreur("");
    try {
      const r = await api("/annuler", { method: "POST", body: JSON.stringify({ batch_id: dernier.batch_id }) });
      setMessage(`↩️ ${r.restaures} prix remis comme avant.${r.deja_modifies ? ` ${r.deja_modifies} article(s) n'ont pas été touchés car leur prix avait changé depuis.` : ""}`);
      setApercu(null); await charger();
    } catch (e) { setErreur(e.message); }
    setOccupe(false);
  }

  const visibles = (types || []).filter((t) => t.chemin.toLowerCase().includes(filtre.trim().toLowerCase()));
  const choisi = types?.find((t) => t.id === typeId);

  return (
    <div style={{ padding: 16, maxWidth: 760 }}>
      <h2 style={{ margin: "0 0 4px" }}>Baisse de prix par type d'article</h2>
      <p style={{ margin: "0 0 14px", color: "#666", fontSize: 13 }}>
        Choisissez un type (ex. « Costumes complets ») et un montant en $ : le prix de tous les articles de ce type baisse de ce montant, dans toutes les boutiques.
        Vous voyez un aperçu avant, et vous pouvez annuler après.
      </p>
      {erreur && <p style={{ color: "#c62828", fontSize: 13, fontWeight: 600 }}>{erreur}</p>}
      {message && <p style={{ color: "#2e7d32", fontSize: 13, fontWeight: 600 }}>{message}</p>}

      {dernier && (
        <div style={{ ...carte, background: "#FFF8F0" }}>
          <div style={{ fontSize: 13 }}>Dernière baisse : <b>{dernier.type}</b> — −{usd(dernier.montant)} — {dernier.nb} article(s) — {new Date(dernier.date).toLocaleString("fr-FR")}</div>
          <button style={{ ...bouton(!occupe, false, "#c62828"), marginTop: 8 }} disabled={occupe} onClick={annuler}>Annuler cette baisse</button>
        </div>
      )}

      <div style={carte}>
        {!types && !erreur && <p>Chargement…</p>}
        {types && types.length === 0 && <p style={{ color: "#888", fontSize: 13 }}>Aucun article rangé dans un type pour l'instant.</p>}
        {types && types.length > 0 && (
          <>
            <label style={{ fontSize: 13 }}>Type d'article<br />
              <input style={{ ...champ, width: "100%", marginBottom: 6 }} placeholder="Chercher : costume, robe, chemise…" value={filtre} onChange={(e) => setFiltre(e.target.value)} />
              <select style={{ ...champ, width: "100%" }} value={typeId} onChange={(e) => { setTypeId(e.target.value); reinit(); }}>
                <option value="">— Choisir ({visibles.length} type{visibles.length > 1 ? "s" : ""}) —</option>
                {visibles.map((t) => <option key={t.id} value={t.id}>{t.chemin} ({t.nb} article{t.nb > 1 ? "s" : ""})</option>)}
              </select>
            </label>
            {choisi && choisi.nb_usd < choisi.nb && <p style={{ fontSize: 12, color: "#C9560A", margin: "6px 0 0" }}>{choisi.nb - choisi.nb_usd} article(s) de ce type sont en francs (CDF) : ils ne seront pas touchés.</p>}

            <label style={{ fontSize: 13, display: "block", marginTop: 12 }}>Baisser chaque article de<br />
              <input type="number" min="0.5" step="0.5" inputMode="decimal" style={{ ...champ, width: 110 }} value={montant} onChange={(e) => { setMontant(e.target.value); reinit(); }} /> <b>$</b>
            </label>
            <p style={{ fontSize: 11, color: "#888", margin: "6px 0 0" }}>
              Sécurité : un article ne perd jamais plus de la moitié de son prix (ni ne passe sous 0,50 $). Ceux-là sont ignorés. Le prix en gros reste toujours en dessous du prix normal.
            </p>
            <button style={{ ...bouton(!!typeId && !occupe), marginTop: 12 }} disabled={!typeId || occupe} onClick={voirApercu}>Voir l'aperçu</button>
          </>
        )}
      </div>

      {apercu && (
        <div style={carte}>
          <p style={{ margin: "0 0 8px", fontSize: 14 }}><b>{apercu.type}</b> : <b>{apercu.a_modifier}</b> article(s) baisseront de <b>{usd(apercu.montant)}</b>, dans {apercu.boutiques} boutique(s).</p>
          {apercu.ignores_cdf > 0 && <p style={{ fontSize: 12, color: "#C9560A", margin: "0 0 6px" }}>{apercu.ignores_cdf} article(s) en francs (CDF) ignorés.</p>}
          {apercu.ignores_bas > 0 && (
            <p style={{ fontSize: 12, color: "#C9560A", margin: "0 0 6px" }}>
              {apercu.ignores_bas} article(s) ignorés car la baisse serait trop forte{apercu.exemples_ignores.length ? ` (ex. ${apercu.exemples_ignores.map((l) => `${l.nom} ${usd(l.prix)}`).join(", ")})` : ""}.
            </p>
          )}
          {apercu.gros_ajustes > 0 && <p style={{ fontSize: 12, color: "#666", margin: "0 0 6px" }}>{apercu.gros_ajustes} prix en gros ajusté(s) pour rester sous le nouveau prix.</p>}
          {apercu.exemples.length > 0 && (
            <table style={{ width: "100%", fontSize: 12, borderCollapse: "collapse" }}>
              <thead><tr style={{ textAlign: "left", color: "#888" }}><th style={{ padding: 4 }}>Article</th><th>Boutique</th><th>Avant</th><th>Après</th></tr></thead>
              <tbody>
                {apercu.exemples.map((l) => (
                  <tr key={l.id} style={{ borderTop: "1px solid #f0f0f0" }}>
                    <td style={{ padding: 4, maxWidth: 150, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.nom}</td>
                    <td style={{ maxWidth: 110, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{l.boutique}</td>
                    <td style={{ color: "#c62828" }}>{usd(l.prix)}</td><td style={{ color: "#2e7d32", fontWeight: 700 }}>{usd(l.nouveau)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {apercu.a_modifier > apercu.exemples.length && <p style={{ fontSize: 11, color: "#888" }}>… et {apercu.a_modifier - apercu.exemples.length} autre(s).</p>}
          {apercu.a_modifier > 0
            ? <button style={{ ...bouton(!occupe), marginTop: 10 }} disabled={occupe} onClick={appliquer}>Appliquer à {apercu.a_modifier} article(s)</button>
            : <p style={{ fontSize: 13, color: "#888" }}>Aucun article à modifier avec ce montant.</p>}
        </div>
      )}
    </div>
  );
}
