// Kisakoshi automatique : réglages, recettes par genre (Femme, Homme…) et valises publiées aujourd'hui au nom de TonaBk.
import { Component, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { API_URL } from "../lib/api";

const ORANGE = "#F5720C";
const champ = { padding: 8, borderRadius: 6, border: "1px solid #ddd", boxSizing: "border-box", fontSize: 14 };
const bouton = (actif = true, plein = true, couleur = ORANGE) => ({
  padding: "8px 13px", borderRadius: 6, fontWeight: 600, fontSize: 13, cursor: actif ? "pointer" : "default",
  border: `1px solid ${couleur}`, background: plein ? couleur : "#fff", color: plein ? "#fff" : couleur, opacity: actif ? 1 : 0.5,
});
const carte = { background: "#fff", border: "1px solid #eee", borderRadius: 10, padding: 14, marginBottom: 14 };
const heureLocale = (ms) => { const t = Number(ms) + 2 * 3600e3; return Number.isFinite(t) ? new Date(t).toISOString().slice(11, 16) : "--:--"; };

async function api(chemin, options = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  const r = await fetch(`${API_URL}/api/kisakoshi-auto${chemin}`, { ...options, headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Erreur ${r.status}`);
  return d;
}

const GENRES = ["Femme", "Homme", "Enfant", "Mixte"];
const recetteVide = () => ({ nom: "", genre: "Femme", actif: true, creneaux: [{ label: "", qte: 1, sous_categorie_ids: [] }] });

function PageKisakoshiAuto() {
  const [d, setD] = useState(null);
  const [cfg, setCfg] = useState(null);
  const [edition, setEdition] = useState(null); // recette en cours d'édition
  const [ouvert, setOuvert] = useState(null);   // index du créneau dont on choisit les rubriques
  const [message, setMessage] = useState("");
  const [occupe, setOccupe] = useState(false);

  async function charger() {
    try { const r = await api(""); setD({ ...r, recettes: r.recettes || [], arbre: r.arbre || [], planning: r.planning || [], journal: r.journal || [] }); setCfg(r.config); } catch (e) { setMessage(e.message); }
  }
  useEffect(() => { charger(); }, []);

  // Arbre des rubriques à plat, avec indentation
  const lignes = useMemo(() => {
    if (!d) return [];
    const enfants = new Map();
    for (const n of d.arbre) { const k = n.parent_id || "racine"; if (!enfants.has(k)) enfants.set(k, []); enfants.get(k).push(n); }
    const res = [];
    const parcourir = (cle, niveau) => (enfants.get(cle) || []).sort((a, b) => String(a.nom || "").localeCompare(String(b.nom || ""))).forEach((n) => { res.push({ ...n, niveau }); parcourir(n.id, niveau + 1); });
    const ids = new Set(d.arbre.map((n) => n.id));
    // racines : sans parent, ou dont le parent n'est pas dans la liste
    for (const n of d.arbre.filter((x) => !x.parent_id || !ids.has(x.parent_id)).sort((a, b) => String(a.nom || "").localeCompare(String(b.nom || "")))) { res.push({ ...n, niveau: 0 }); parcourir(n.id, 1); }
    return res;
  }, [d]);
  const nomRubrique = (id) => d?.arbre.find((n) => n.id === id)?.nom || "?";

  const exec = async (fn, ok) => {
    setOccupe(true); setMessage("");
    try { await fn(); if (ok) setMessage(ok); await charger(); } catch (e) { setMessage(e.message); }
    setOccupe(false);
  };

  const enregistrerCfg = (patch = {}) => exec(() => api("/config", { method: "PUT", body: JSON.stringify({ ...cfg, ...patch }) }), "Réglages enregistrés ✅");
  const tester = (recetteId) => exec(async () => { const r = await api("/publier-maintenant", { method: "POST", body: JSON.stringify({ recette_id: recetteId }) }); setMessage(`Valise publiée : ${r.contenu} — ${r.prix} ${r.devise}`); }, null);
  const proposer = async (genre) => {
    setOccupe(true); setMessage("");
    try {
      const r = await api("/suggerer", { method: "POST", body: JSON.stringify({ genre }) });
      if (!r.creneaux.length) setMessage(`Aucune rubrique reconnue pour « ${genre} » : composez la recette à la main.`);
      setEdition({ ...recetteVide(), nom: `Valise ${genre}`, genre, creneaux: r.creneaux.length ? r.creneaux : recetteVide().creneaux });
    } catch (e) { setMessage(e.message); }
    setOccupe(false);
  };
  const sauverRecette = () => exec(async () => {
    const corps = JSON.stringify(edition);
    if (edition.id) await api(`/recettes/${edition.id}`, { method: "PUT", body: corps }); else await api("/recettes", { method: "POST", body: corps });
    setEdition(null); setOuvert(null);
  }, "Recette enregistrée ✅");

  const majCreneau = (i, patch) => setEdition((e) => ({ ...e, creneaux: e.creneaux.map((c, k) => (k === i ? { ...c, ...patch } : c)) }));
  const basculerRubrique = (i, id) => {
    const c = edition.creneaux[i];
    majCreneau(i, { sous_categorie_ids: c.sous_categorie_ids.includes(id) ? c.sous_categorie_ids.filter((x) => x !== id) : [...c.sous_categorie_ids, id] });
  };

  if (!cfg) return <div style={{ padding: 16 }}>{message || "Chargement…"}</div>;

  return (
    <div style={{ padding: 16, maxWidth: 820 }}>
      <h2 style={{ margin: "0 0 4px" }}>Kisakoshi automatique</h2>
      <p style={{ margin: "0 0 14px", color: "#666", fontSize: 13 }}>
        Le système compose des valises avec de vrais articles des boutiques (par genre) et les publie au nom de TonaBk. Les clients commandent via « Livre-moi » (WhatsApp TonaBk).
      </p>
      {message && <p style={{ color: message.includes("✅") || message.startsWith("Valise") ? "#2e7d32" : "#c62828", fontSize: 13, margin: "0 0 10px" }}>{message}</p>}

      <div style={carte}>
        <h3 style={{ margin: "0 0 10px", fontSize: 15 }}>Réglages</h3>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", fontSize: 13 }}>
          {[["valises_par_jour", "Valises / jour", 1, 30], ["reduction_pct", "Réduction (%)", 0, 60], ["duree_jours", "Durée (jours)", 1, 14], ["max_actives", "Max actives", 1, 60], ["heure_debut", "De (h)", 0, 23], ["heure_fin", "À (h)", 1, 24]].map(([k, nom, mn, mx]) => (
            <label key={k}>{nom}<br /><input type="number" min={mn} max={mx} style={{ ...champ, width: 84 }} value={cfg[k]} onChange={(e) => setCfg({ ...cfg, [k]: e.target.value })} /></label>
          ))}
        </div>
        <label style={{ display: "block", marginTop: 10, fontSize: 13 }}>
          <input type="checkbox" checked={!!cfg.meme_boutique} onChange={(e) => setCfg({ ...cfg, meme_boutique: e.target.checked })} /> Tous les articles d'une valise viennent de la même boutique
        </label>
        <div style={{ display: "flex", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
          <button style={bouton(!occupe)} disabled={occupe} onClick={() => enregistrerCfg()}>Enregistrer</button>
          <button style={bouton(!occupe, true, cfg.actif ? "#c62828" : "#2e7d32")} disabled={occupe} onClick={() => enregistrerCfg({ actif: !cfg.actif })}>{cfg.actif ? "Désactiver l'automatique" : "Activer l'automatique"}</button>
          <button style={bouton(!occupe, false)} disabled={occupe} onClick={() => tester()}>Publier une valise maintenant (test)</button>
        </div>
        <p style={{ fontSize: 12, color: cfg.actif ? "#2e7d32" : "#888", margin: "8px 0 0" }}>{cfg.actif ? "● Actif" : "○ Désactivé"}{d.planning.length ? ` — heures prévues aujourd'hui : ${d.planning.map(heureLocale).join(" · ")}` : ""}</p>
      </div>

      <div style={carte}>
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
          <h3 style={{ margin: 0, fontSize: 15, flex: 1 }}>Recettes (ce qui compose une valise)</h3>
          {GENRES.slice(0, 3).map((g) => (<button key={g} style={bouton(!occupe, false)} disabled={occupe} onClick={() => proposer(g)}>Proposer « {g} »</button>))}
          <button style={bouton(!occupe)} disabled={occupe} onClick={() => setEdition(recetteVide())}>+ Nouvelle</button>
        </div>
        {d.recettes.length === 0 && !edition && <p style={{ color: "#888", fontSize: 13 }}>Aucune recette. Touchez « Proposer Femme » pour en pré-remplir une, vérifiez-la, puis enregistrez.</p>}
        {d.recettes.map((r) => (
          <div key={r.id} style={{ borderTop: "1px solid #f0f0f0", padding: "10px 0", opacity: r.actif ? 1 : 0.5 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <b style={{ fontSize: 14 }}>{r.nom}</b> <span style={{ fontSize: 11, background: "#FFF1E4", color: "#C9560A", borderRadius: 10, padding: "2px 8px" }}>{r.genre}</span>
              <span style={{ flex: 1 }} />
              <button style={bouton(!occupe, false)} disabled={occupe} onClick={() => tester(r.id)}>Tester</button>
              <button style={bouton(!occupe, false)} onClick={() => { setEdition(r); setOuvert(null); }}>Modifier</button>
              <button style={bouton(!occupe, false, "#888")} disabled={occupe} onClick={() => exec(() => api(`/recettes/${r.id}/actif`, { method: "PUT", body: JSON.stringify({ actif: !r.actif }) }))}>{r.actif ? "Désactiver" : "Activer"}</button>
              <button style={bouton(!occupe, false, "#c62828")} disabled={occupe} onClick={() => window.confirm("Supprimer cette recette ?") && exec(() => api(`/recettes/${r.id}`, { method: "DELETE" }))}>Supprimer</button>
            </div>
            <div style={{ fontSize: 12, color: "#555", marginTop: 4 }}>
              {(r.creneaux || []).map((c) => `${c.qte > 1 ? c.qte + " × " : ""}${c.label} (${(c.sous_categorie_ids || []).length} rubrique${(c.sous_categorie_ids || []).length > 1 ? "s" : ""})`).join("  +  ")}
            </div>
          </div>
        ))}

        {edition && (
          <div style={{ marginTop: 10, padding: 12, background: "#FAFAFA", border: "1px dashed #ddd", borderRadius: 8 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
              <label style={{ fontSize: 12 }}>Nom<br /><input style={{ ...champ, width: 200 }} value={edition.nom} onChange={(e) => setEdition({ ...edition, nom: e.target.value })} /></label>
              <label style={{ fontSize: 12 }}>Genre<br /><select style={champ} value={edition.genre} onChange={(e) => setEdition({ ...edition, genre: e.target.value })}>{GENRES.map((g) => <option key={g}>{g}</option>)}</select></label>
            </div>
            {edition.creneaux.map((c, i) => (
              <div key={i} style={{ background: "#fff", border: "1px solid #eee", borderRadius: 8, padding: 10, marginBottom: 8 }}>
                <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
                  <label style={{ fontSize: 12 }}>Article<br /><input style={{ ...champ, width: 170 }} placeholder="ex. Sac à main" value={c.label} onChange={(e) => majCreneau(i, { label: e.target.value })} /></label>
                  <label style={{ fontSize: 12 }}>Quantité<br /><input type="number" min={1} max={5} style={{ ...champ, width: 64 }} value={c.qte} onChange={(e) => majCreneau(i, { qte: e.target.value })} /></label>
                  <button style={bouton(true, false)} onClick={() => setOuvert(ouvert === i ? null : i)}>Rubriques ({(c.sous_categorie_ids || []).length}) {ouvert === i ? "▲" : "▼"}</button>
                  {edition.creneaux.length > 1 && <button style={bouton(true, false, "#c62828")} onClick={() => { setEdition({ ...edition, creneaux: edition.creneaux.filter((_, k) => k !== i) }); setOuvert(null); }}>Retirer</button>}
                </div>
                {(c.sous_categorie_ids || []).length > 0 && <div style={{ fontSize: 11, color: "#666", marginTop: 6 }}>{c.sous_categorie_ids.map(nomRubrique).join(", ")}</div>}
                {ouvert === i && (
                  <div style={{ maxHeight: 240, overflow: "auto", border: "1px solid #eee", borderRadius: 6, marginTop: 8, padding: 6 }}>
                    <p style={{ margin: "0 0 6px", fontSize: 11, color: "#888" }}>Cocher une rubrique inclut toutes ses sous-rubriques.</p>
                    {lignes.map((n) => (
                      <label key={n.id} style={{ display: "block", fontSize: 13, padding: "3px 0", paddingLeft: n.niveau * 16 }}>
                        <input type="checkbox" checked={c.sous_categorie_ids.includes(n.id)} onChange={() => basculerRubrique(i, n.id)} /> {n.nom || "(sans nom)"}
                      </label>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {edition.creneaux.length < 8 && <button style={bouton(true, false)} onClick={() => setEdition({ ...edition, creneaux: [...edition.creneaux, { label: "", qte: 1, sous_categorie_ids: [] }] })}>+ Ajouter un article</button>}
              <span style={{ flex: 1 }} />
              <button style={bouton(true, false, "#888")} onClick={() => { setEdition(null); setOuvert(null); }}>Annuler</button>
              <button style={bouton(!occupe)} disabled={occupe} onClick={sauverRecette}>Enregistrer la recette</button>
            </div>
          </div>
        )}
      </div>

      <div style={carte}>
        <h3 style={{ margin: "0 0 8px", fontSize: 15 }}>Valises publiées aujourd'hui ({d.journal.length}/{cfg.valises_par_jour})</h3>
        {d.journal.length === 0 && <p style={{ color: "#888", fontSize: 13, margin: 0 }}>Aucune pour l'instant.</p>}
        {d.journal.map((j) => (
          <div key={j.id} style={{ display: "flex", gap: 10, borderTop: "1px solid #f0f0f0", padding: "8px 0" }}>
            <div style={{ display: "flex", gap: 3 }}>{(j.valise?.photos || []).slice(0, 3).map((p) => <img key={p} src={p} alt="" style={{ width: 44, height: 44, borderRadius: 6, objectFit: "cover" }} />)}</div>
            <div style={{ flex: 1, fontSize: 13 }}>
              <div><b>{heureLocale(new Date(j.created_at).getTime())}</b> · {j.valise ? `${j.valise.contenu} — ${j.valise.prix} ${j.valise.devise}` : "(retirée)"}</div>
              {j.valise?.sources && <div style={{ fontSize: 11, color: "#777" }}>À réunir : {j.valise.sources.map((s) => `${s.nom} (${s.boutique || "?"})`).join(" · ")}</div>}
            </div>
          </div>
        ))}
        <p style={{ fontSize: 11, color: "#999", margin: "8px 0 0" }}>« À réunir » indique les articles et boutiques à contacter quand un client commande la valise.</p>
      </div>
    </div>
  );
}

// Si un souci survient, on affiche le message au lieu d'une page blanche
class Garde extends Component {
  state = { erreur: null };
  static getDerivedStateFromError(erreur) { return { erreur }; }
  render() {
    if (this.state.erreur) {
      return (
        <div style={{ padding: 16 }}>
          <h3>Kisakoshi automatique — erreur d'affichage</h3>
          <p style={{ color: "#c62828", fontSize: 13, wordBreak: "break-word" }}>{String(this.state.erreur?.message || this.state.erreur)}</p>
          <button style={bouton()} onClick={() => this.setState({ erreur: null })}>Réessayer</button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function AdminKisakoshiAuto() {
  return <Garde><PageKisakoshiAuto /></Garde>;
}
