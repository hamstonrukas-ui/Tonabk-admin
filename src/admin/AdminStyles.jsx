// Styles : validation des publications, réglage, catégories et publication de styles officiels TonaBk.
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { API_URL } from "../lib/api";

const ORANGE = "#F5720C";
const champ = { padding: 9, borderRadius: 6, border: "1px solid #ddd", boxSizing: "border-box", fontSize: 14, width: "100%" };
const bouton = (plein = true, couleur = ORANGE) => ({
  padding: "8px 13px", borderRadius: 6, fontWeight: 600, fontSize: 13, cursor: "pointer",
  border: `1px solid ${couleur}`, background: plein ? couleur : "#fff", color: plein ? "#fff" : couleur,
});
const carte = { background: "#fff", border: "1px solid #eee", borderRadius: 10, padding: 14, marginBottom: 14 };

async function api(chemin, options = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  const entetes = { Authorization: `Bearer ${session?.access_token}` };
  if (!(options.body instanceof FormData)) entetes["Content-Type"] = "application/json";
  const r = await fetch(`${API_URL}/api/styles${chemin}`, { ...options, headers: entetes });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Erreur ${r.status}`);
  return d;
}

function Media({ m }) {
  return m.type === "video"
    ? <video src={m.url} controls playsInline preload="metadata" style={{ width: 110, height: 140, objectFit: "cover", borderRadius: 6, background: "#000" }} />
    : <img src={m.url} alt="" style={{ width: 110, height: 140, objectFit: "cover", borderRadius: 6 }} />;
}

export default function AdminStyles() {
  const [file, setFile] = useState(null);
  const [categories, setCategories] = useState([]);
  const [erreur, setErreur] = useState("");
  const [info, setInfo] = useState("");
  const [nouvelle, setNouvelle] = useState({ nom: "", emoji: "👗", description: "" });
  // style officiel
  const [off, setOff] = useState({ categorie_id: "", description: "", provenance: "", prix_info: "" });
  const [offFichiers, setOffFichiers] = useState([]);
  const [recherche, setRecherche] = useState("");
  const [resultats, setResultats] = useState([]);
  const [offProduits, setOffProduits] = useState([]);
  const [occupe, setOccupe] = useState(false);

  async function charger() {
    try {
      const [f, c] = await Promise.all([api("/admin/file"), api("/admin/categories")]);
      setFile(f); setCategories(c);
    } catch (e) { setErreur(e.message); }
  }
  useEffect(() => { charger(); }, []);
  useEffect(() => {
    if (recherche.trim().length < 2) { setResultats([]); return; }
    const t = setTimeout(() => api(`/produits?q=${encodeURIComponent(recherche.trim())}`).then(setResultats).catch(() => {}), 350);
    return () => clearTimeout(t);
  }, [recherche]);

  const faire = async (fn, ok) => {
    setErreur(""); setInfo("");
    try { await fn(); if (ok) setInfo(ok); await charger(); } catch (e) { setErreur(e.message); }
  };
  const statut = (id, s, motif) => faire(() => api(`/admin/posts/${id}/statut`, { method: "PUT", body: JSON.stringify({ statut: s, motif }) }));
  const refuser = (id) => { const m = window.prompt("Motif du refus (visible par l'auteur) :", "Photo non conforme"); if (m !== null) statut(id, "refuse", m); };

  async function publierOfficiel() {
    if (!off.categorie_id) return setErreur("Choisissez un style");
    if (!offFichiers.length) return setErreur("Ajoutez au moins une photo ou vidéo");
    setOccupe(true); setErreur(""); setInfo("");
    try {
      const medias = [];
      for (const f of offFichiers) {
        const fd = new FormData(); fd.append("fichier", f);
        medias.push(await api("/upload", { method: "POST", body: fd }));
      }
      await api("/posts", { method: "POST", body: JSON.stringify({ ...off, medias, officiel: true, produit_ids: offProduits.map((p) => p.id) }) });
      setOff({ categorie_id: off.categorie_id, description: "", provenance: "", prix_info: "" });
      setOffFichiers([]); setOffProduits([]); setInfo("✅ Style TonaBk publié");
      await charger();
    } catch (e) { setErreur(e.message); }
    setOccupe(false);
  }

  const att = (file?.publications || []).filter((p) => p.statut === "en_attente");
  const autres = (file?.publications || []).filter((p) => p.statut !== "en_attente");

  function Ligne({ p }) {
    return (
      <div style={{ display: "flex", gap: 10, padding: "10px 0", borderTop: "1px solid #f0f0f0", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 6, overflowX: "auto", maxWidth: "100%" }}>{(p.medias || []).map((m, i) => <Media key={i} m={m} />)}</div>
        <div style={{ flex: 1, minWidth: 200, fontSize: 13 }}>
          <b>@{p.auteur?.pseudo}</b> · {p.categorie ? `${p.categorie.emoji} ${p.categorie.nom}` : "—"} · <i>{p.statut}</i>
          {p.description && <p style={{ margin: "4px 0" }}>{p.description}</p>}
          {p.signalements?.length > 0 && <p style={{ color: "#c00", margin: "4px 0" }}>⚠ {p.signalements.length} signalement(s) : {[...new Set(p.signalements.map((s) => s.motif))].join(", ")}</p>}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 6 }}>
            {p.statut !== "actif" && <button style={bouton(true, "#16a34a")} onClick={() => statut(p.id, "actif")}>Valider</button>}
            {p.statut !== "refuse" && <button style={bouton(false, "#c00")} onClick={() => refuser(p.id)}>Refuser</button>}
            {p.statut !== "masque" && <button style={bouton(false, "#666")} onClick={() => statut(p.id, "masque")}>Masquer</button>}
            <button style={bouton(false, "#c00")} onClick={() => window.confirm("Supprimer définitivement ?") && faire(() => api(`/posts/${p.id}`, { method: "DELETE" }), "Supprimé")}>Supprimer</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 900 }}>
      <h2 style={{ marginTop: 0 }}>Styles</h2>
      {erreur && <p style={{ color: "#c00", fontWeight: 600 }}>{erreur}</p>}
      {info && <p style={{ color: "#16a34a", fontWeight: 600 }}>{info}</p>}

      <div style={carte}>
        <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 14 }}>
          <input type="checkbox" checked={!!file?.validation} onChange={(e) => faire(() => api("/admin/reglages", { method: "PUT", body: JSON.stringify({ validation: e.target.checked }) }), "Réglage enregistré")} />
          <b>Validation avant affichage</b> (les styles des membres n'apparaissent qu'après votre accord)
        </label>
      </div>

      <div style={carte}>
        <h3 style={{ marginTop: 0 }}>En attente de validation ({att.length})</h3>
        {!file && !erreur && <p>Chargement…</p>}
        {file && att.length === 0 && <p style={{ color: "#888", fontSize: 13 }}>Rien à valider 👍</p>}
        {att.map((p) => <Ligne key={p.id} p={p} />)}
        {(file?.commentaires || []).length > 0 && (
          <>
            <h4>Commentaires signalés</h4>
            {file.commentaires.map((c) => (
              <div key={c.id} style={{ fontSize: 13, padding: "6px 0", borderTop: "1px solid #f0f0f0" }}>
                « {c.texte} » — {c.signalements.length} signalement(s)
                <span style={{ marginLeft: 8, display: "inline-flex", gap: 6 }}>
                  <button style={bouton(false)} onClick={() => faire(() => api(`/admin/commentaires/${c.id}/classer`, { method: "PUT" }))}>Ignorer</button>
                  <button style={bouton(false, "#c00")} onClick={() => faire(() => api(`/commentaires/${c.id}`, { method: "DELETE" }))}>Supprimer</button>
                </span>
              </div>
            ))}
          </>
        )}
      </div>

      <div style={carte}>
        <h3 style={{ marginTop: 0 }}>Publier un style TonaBk (officiel)</h3>
        <div style={{ display: "grid", gap: 8 }}>
          <select style={champ} value={off.categorie_id} onChange={(e) => setOff({ ...off, categorie_id: e.target.value })}>
            <option value="">— Choisir le style —</option>
            {categories.filter((c) => c.actif).map((c) => <option key={c.id} value={c.id}>{c.emoji} {c.nom}</option>)}
          </select>
          <input type="file" accept="image/*,video/*" multiple onChange={(e) => setOffFichiers(Array.from(e.target.files).slice(0, 5))} />
          {offFichiers.length > 0 && <small>{offFichiers.length} fichier(s) choisi(s)</small>}
          <textarea style={champ} rows={2} placeholder="Description (ex : Look fac : jean + top + sneakers)" value={off.description} onChange={(e) => setOff({ ...off, description: e.target.value })} />
          <input style={champ} placeholder="Prix indicatif (facultatif)" value={off.prix_info} onChange={(e) => setOff({ ...off, prix_info: e.target.value })} />
          <input style={champ} placeholder="Rechercher un produit TonaBk à identifier" value={recherche} onChange={(e) => setRecherche(e.target.value)} />
          {resultats.filter((r) => !offProduits.some((p) => p.id === r.id)).map((r) => (
            <button key={r.id} style={{ ...bouton(false), textAlign: "left" }} onClick={() => { setOffProduits([...offProduits, r].slice(0, 6)); setRecherche(""); setResultats([]); }}>+ {r.nom} ({r.boutique})</button>
          ))}
          {offProduits.length > 0 && <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>{offProduits.map((p) => <span key={p.id} style={{ background: "#fff3e8", color: ORANGE, borderRadius: 14, padding: "4px 10px", fontSize: 12 }}>{p.nom} <a onClick={() => setOffProduits(offProduits.filter((x) => x.id !== p.id))} style={{ cursor: "pointer" }}>✕</a></span>)}</div>}
          <button style={{ ...bouton(), opacity: occupe ? 0.6 : 1 }} disabled={occupe} onClick={publierOfficiel}>{occupe ? "Envoi…" : "Publier au nom de TonaBk"}</button>
        </div>
      </div>

      <div style={carte}>
        <h3 style={{ marginTop: 0 }}>Catégories de styles</h3>
        {categories.map((c) => (
          <div key={c.id} style={{ display: "flex", gap: 8, alignItems: "center", padding: "6px 0", borderTop: "1px solid #f0f0f0", fontSize: 14 }}>
            <span style={{ flex: 1 }}>{c.emoji} {c.nom} {!c.actif && <i style={{ color: "#999" }}>(désactivée)</i>}</span>
            <button style={bouton(false)} onClick={() => faire(() => api(`/admin/categories/${c.id}`, { method: "PUT", body: JSON.stringify({ ...c, actif: !c.actif }) }))}>{c.actif ? "Désactiver" : "Activer"}</button>
            <button style={bouton(false, "#c00")} onClick={() => window.confirm("Supprimer cette catégorie ?") && faire(() => api(`/admin/categories/${c.id}`, { method: "DELETE" }))}>Supprimer</button>
          </div>
        ))}
        <div style={{ display: "flex", gap: 8, marginTop: 10, flexWrap: "wrap" }}>
          <input style={{ ...champ, width: 70 }} value={nouvelle.emoji} onChange={(e) => setNouvelle({ ...nouvelle, emoji: e.target.value })} />
          <input style={{ ...champ, flex: 1, minWidth: 160, width: "auto" }} placeholder="Nouveau style (ex : Style Noël)" value={nouvelle.nom} onChange={(e) => setNouvelle({ ...nouvelle, nom: e.target.value })} />
          <button style={bouton()} onClick={() => faire(async () => { await api("/admin/categories", { method: "POST", body: JSON.stringify({ ...nouvelle, ordre: categories.length + 1 }) }); setNouvelle({ nom: "", emoji: "👗", description: "" }); }, "Catégorie créée")}>Ajouter</button>
        </div>
      </div>

      {autres.length > 0 && (
        <div style={carte}>
          <h3 style={{ marginTop: 0 }}>Signalés, masqués ou refusés</h3>
          {autres.map((p) => <Ligne key={p.id} p={p} />)}
        </div>
      )}
    </div>
  );
}
