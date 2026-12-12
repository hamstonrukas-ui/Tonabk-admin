import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { API_URL } from "../lib/api";

const OR = "#F5720C";
async function appel(chemin, options = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  const res = await fetch(`${API_URL}/api/admin-reductions${chemin}`, {
    ...options,
    headers: { Authorization: `Bearer ${session?.access_token}`, "Content-Type": "application/json" },
  });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(j.error || `Erreur ${res.status}`);
  return j;
}
const fmt = (n, d) => Number(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " " + d;
function nouveauPrix(a, mode, v) {
  const prix = Number(a.prix), val = Number(v);
  if (!(val > 0)) return null;
  let n = mode === "pourcent" ? prix * (1 - val / 100) : prix - val;
  if (mode === "montant" && a.devise === "CDF") return null;
  n = a.devise === "CDF" ? Math.round(n) : Math.round(n * 100) / 100;
  if (n < Math.max(a.devise === "CDF" ? 500 : 0.5, prix * 0.5)) return null;
  return n;
}

export default function AdminReductions() {
  const [filtres, setFiltres] = useState({ boutiques: [], sous_categories: [] });
  const [q, setQ] = useState("");
  const [boutique, setBoutique] = useState("");
  const [rayon, setRayon] = useState("");
  const [liste, setListe] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [charge, setCharge] = useState(false);
  const [coches, setCoches] = useState({}); // id -> article
  const [mode, setMode] = useState("montant");
  const [valeur, setValeur] = useState("");
  const [msg, setMsg] = useState(null); // {ok, texte}
  const [dernier, setDernier] = useState(null);
  const [occupe, setOccupe] = useState(false);
  const minuteur = useRef(null);

  useEffect(() => {
    appel("/filtres").then(setFiltres).catch((e) => setMsg({ ok: false, texte: e.message }));
    chargerDernier();
  }, []);
  function chargerDernier() { appel("/dernier").then(setDernier).catch(() => {}); }

  async function chercher(p = 0, ajouter = false) {
    setCharge(true);
    try {
      const params = new URLSearchParams({ page: p });
      if (q.trim()) params.set("q", q.trim());
      if (boutique) params.set("boutique_id", boutique);
      if (rayon) params.set("sous_categorie_id", rayon);
      const r = await appel(`/articles?${params}`);
      setListe((l) => (ajouter ? [...l, ...r.articles] : r.articles));
      setTotal(r.total || 0);
      setPage(p);
    } catch (e) { setMsg({ ok: false, texte: e.message }); }
    setCharge(false);
  }
  useEffect(() => {
    clearTimeout(minuteur.current);
    minuteur.current = setTimeout(() => chercher(0), 350);
    return () => clearTimeout(minuteur.current);
    // eslint-disable-next-line
  }, [q, boutique, rayon]);

  const nbCoches = Object.keys(coches).length;
  function basculer(a) {
    setCoches((c) => { const n = { ...c }; if (n[a.id]) delete n[a.id]; else n[a.id] = a; return n; });
  }
  function toutCocher() {
    setCoches((c) => { const n = { ...c }; liste.forEach((a) => (n[a.id] = a)); return n; });
  }
  const selection = Object.values(coches);
  const calcules = selection.map((a) => ({ a, n: nouveauPrix(a, mode, valeur) }));
  const modifiables = calcules.filter((x) => x.n != null).length;
  const valeurOk = Number(valeur) > 0;

  async function appliquer() {
    if (!valeurOk || modifiables === 0) return;
    const txt = mode === "montant" ? `−${valeur} $` : `−${valeur} %`;
    if (!window.confirm(`Baisser ${modifiables} article(s) de ${txt} ?\n(${selection.length - modifiables} seront ignorés)`)) return;
    setOccupe(true); setMsg(null);
    try {
      const r = await appel("/appliquer", { method: "POST", body: JSON.stringify({ ids: selection.map((a) => a.id), mode, valeur: Number(valeur) }) });
      setMsg({ ok: r.echecs === 0, texte: `✅ ${r.ok} article(s) modifié(s)${r.ignores ? `, ${r.ignores} ignoré(s)` : ""}${r.echecs ? `, ${r.echecs} échec(s)` : ""}.` });
      setCoches({}); setValeur("");
      chercher(0); chargerDernier();
    } catch (e) { setMsg({ ok: false, texte: e.message }); }
    setOccupe(false);
  }
  async function annuler() {
    if (!window.confirm("Annuler la dernière réduction ?")) return;
    setOccupe(true); setMsg(null);
    try {
      const r = await appel("/annuler", { method: "POST", body: "{}" });
      setMsg({ ok: true, texte: `↩️ ${r.restaures} prix restauré(s)${r.ignores ? ` (${r.ignores} déjà modifiés depuis, laissés tels quels)` : ""}.` });
      chercher(0); chargerDernier();
    } catch (e) { setMsg({ ok: false, texte: e.message }); }
    setOccupe(false);
  }

  const carte = { background: "#fff", borderRadius: 14, padding: 14, marginBottom: 14, boxShadow: "0 1px 4px rgba(0,0,0,.08)" };
  const champ = { width: "100%", padding: "10px 12px", border: "1px solid #ddd", borderRadius: 10, fontSize: 15, boxSizing: "border-box", marginBottom: 8, background: "#fff" };
  const bouton = (actif, plein = true) => ({ padding: "10px 14px", borderRadius: 10, border: plein ? "none" : `1px solid ${OR}`, background: plein ? (actif ? OR : "#ccc") : "#fff", color: plein ? "#fff" : OR, fontWeight: 700, fontSize: 14, cursor: actif ? "pointer" : "default" });

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", paddingBottom: 120 }}>
      <h2 style={{ margin: "4px 0 4px" }}>Réduire des prix</h2>
      <p style={{ color: "#666", fontSize: 14, marginTop: 0 }}>Cherchez, cochez les articles, choisissez la baisse. Maximum 50 % par article.</p>

      {msg && <div style={{ ...carte, background: msg.ok ? "#e8f7ec" : "#fdecec", color: msg.ok ? "#1b6b34" : "#b00020", fontWeight: 600 }}>{msg.texte}</div>}

      <div style={carte}>
        <input style={champ} placeholder="🔍 Nom de l'article (ex. costume)" value={q} onChange={(e) => setQ(e.target.value)} />
        <select style={champ} value={boutique} onChange={(e) => setBoutique(e.target.value)}>
          <option value="">Toutes les boutiques</option>
          {filtres.boutiques.map((b) => <option key={b.id} value={b.id}>{b.nom}</option>)}
        </select>
        <select style={champ} value={rayon} onChange={(e) => setRayon(e.target.value)}>
          <option value="">Tous les rayons</option>
          {filtres.sous_categories.map((s) => {
            const parent = filtres.sous_categories.find((x) => x.id === s.parent_id);
            return <option key={s.id} value={s.id}>{parent ? `${parent.nom} › ` : ""}{s.nom}</option>;
          })}
        </select>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button style={bouton(liste.length > 0, false)} onClick={toutCocher}>Tout cocher ({liste.length})</button>
          {nbCoches > 0 && <button style={bouton(true, false)} onClick={() => setCoches({})}>Tout décocher</button>}
          <span style={{ color: "#666", fontSize: 13 }}>{total} résultat(s)</span>
        </div>
      </div>

      <div style={carte}>
        {liste.length === 0 && !charge && <div style={{ color: "#888" }}>Aucun article.</div>}
        {liste.map((a) => {
          const coche = !!coches[a.id];
          const n = coche ? nouveauPrix(a, mode, valeur) : null;
          return (
            <label key={a.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 0", borderBottom: "1px solid #eee", cursor: "pointer", background: coche ? "#fff4ea" : "transparent" }}>
              <input type="checkbox" checked={coche} onChange={() => basculer(a)} style={{ width: 22, height: 22, accentColor: OR, flexShrink: 0 }} />
              {a.photo_thumb_url ? <img src={a.photo_thumb_url} alt="" style={{ width: 46, height: 46, objectFit: "cover", borderRadius: 8, flexShrink: 0 }} /> : <div style={{ width: 46, height: 46, background: "#eee", borderRadius: 8, flexShrink: 0 }} />}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 14, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{a.nom}</div>
                <div style={{ fontSize: 12, color: "#888" }}>{a.boutiques?.nom || "—"}</div>
              </div>
              <div style={{ textAlign: "right", fontSize: 14, fontWeight: 700, flexShrink: 0 }}>
                {n != null ? (<><span style={{ textDecoration: "line-through", color: "#999", fontWeight: 400, marginRight: 6 }}>{fmt(a.prix, a.devise)}</span><span style={{ color: "#1b8a3a" }}>{fmt(n, a.devise)}</span></>) : fmt(a.prix, a.devise)}
              </div>
            </label>
          );
        })}
        {charge && <div style={{ padding: 10, color: "#888" }}>Chargement…</div>}
        {!charge && liste.length < total && <button style={{ ...bouton(true, false), width: "100%", marginTop: 10 }} onClick={() => chercher(page + 1, true)}>Charger plus</button>}
      </div>

      {dernier && (
        <div style={{ ...carte, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 13, color: "#555" }}>Dernière réduction : {dernier.nb} article(s), {dernier.mode === "montant" ? `−${dernier.valeur} $` : `−${dernier.valeur} %`} ({new Date(dernier.created_at).toLocaleString("fr-FR")})</span>
          <button style={bouton(!occupe, false)} disabled={occupe} onClick={annuler}>Annuler</button>
        </div>
      )}

      {/* Barre d'action fixe */}
      <div style={{ position: "fixed", left: 0, right: 0, bottom: 0, background: "#fff", borderTop: "1px solid #ddd", padding: 12, boxShadow: "0 -2px 8px rgba(0,0,0,.08)", zIndex: 50 }}>
        <div style={{ maxWidth: 720, margin: "0 auto" }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
            <button style={{ ...bouton(true, mode !== "montant"), flex: 1, ...(mode === "montant" ? {} : {}) }} onClick={() => setMode("montant")}>− $ (montant)</button>
            <button style={{ ...bouton(true, mode !== "pourcent"), flex: 1 }} onClick={() => setMode("pourcent")}>− % (pourcentage)</button>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <input style={{ ...champ, marginBottom: 0, flex: 1 }} type="number" inputMode="decimal" min="0" placeholder={mode === "montant" ? "Ex. 5 (USD)" : "Ex. 10 (%)"} value={valeur} onChange={(e) => setValeur(e.target.value)} />
            <button style={bouton(valeurOk && modifiables > 0 && !occupe)} disabled={!valeurOk || modifiables === 0 || occupe} onClick={appliquer}>
              {occupe ? "…" : `Appliquer (${modifiables}/${nbCoches})`}
            </button>
          </div>
          {nbCoches > 0 && valeurOk && modifiables < nbCoches && <div style={{ fontSize: 12, color: "#b36b00", marginTop: 4 }}>{nbCoches - modifiables} article(s) seront ignorés (CDF avec montant fixe, ou baisse &gt; 50 %).</div>}
        </div>
      </div>
    </div>
  );
}
