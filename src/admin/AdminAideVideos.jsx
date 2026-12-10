// Vidéos d'aide : on envoie une courte vidéo et on choisit la page où elle s'affiche (bouton « Aide ▶ » du site).
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { API_URL } from "../lib/api";

const ORANGE = "#F5720C";
const PAGES = [
  ["accueil", "🏠 Accueil"], ["rayon", "👕 Un rayon (ex. Chemises)"], ["produit", "📦 Fiche d'un produit"],
  ["boutiques", "🏬 Liste des boutiques"], ["boutique", "🏪 Une boutique"], ["panier", "🧺 Panier / commande"],
  ["creer_boutique", "➕ Créer ma boutique"], ["gerer_boutique", "🛠️ Gérer ma boutique"],
  ["soldes", "🔥 Soldes"], ["mali_mupya", "✨ Mali mupya"], ["kisakoshi", "💼 Kisakoshi"],
  ["styles", "👗 Styles"], ["publier_style", "📸 Publier un style"], ["mes_styles", "🙋 Mon espace Styles"],
  ["requete", "🔎 Requêtes"], ["location", "🏠 Location de maisons"], ["commandes", "🚚 Mes commandes"], ["expeditions", "📦 Expédition de colis"],
];
const nomPage = (id) => (PAGES.find((p) => p[0] === id) || [id, id])[1];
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
  const r = await fetch(`${API_URL}/api/aide-videos${chemin}`, { ...options, headers: entetes });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Erreur ${r.status}`);
  return d;
}

export default function AdminAideVideos() {
  const [liste, setListe] = useState(null);
  const [page, setPage] = useState("");
  const [titre, setTitre] = useState("");
  const [fichier, setFichier] = useState(null);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState("");
  const [info, setInfo] = useState("");

  async function charger() {
    try { setListe(await api("/admin")); } catch (e) { setErreur(e.message); }
  }
  useEffect(() => { charger(); }, []);

  async function ajouter() {
    setErreur(""); setInfo("");
    if (!page) return setErreur("Choisissez la page où la vidéo doit apparaître");
    if (!titre.trim()) return setErreur("Donnez un titre à la vidéo");
    if (!fichier) return setErreur("Choisissez la vidéo");
    if (fichier.size > 50 * 1048576) return setErreur("Vidéo trop lourde (50 Mo maximum)");
    setOccupe(true);
    try {
      const type = fichier.type || "video/mp4";
      // On lit d'abord le fichier en mémoire : sur Android, un fichier venu de WhatsApp/Gmail/Drive peut devenir illisible pendant l'envoi.
      let donnees;
      try { donnees = new Blob([await fichier.arrayBuffer()], { type }); }
      catch { throw new Error("Impossible de lire ce fichier. Enregistrez-le d'abord dans « Téléchargements » du téléphone, puis choisissez-le depuis là."); }
      const { path, token, url } = await api("/upload-url", { method: "POST", body: JSON.stringify({ type }) });
      const { error: errUp } = await supabase.storage.from("aide-videos").uploadToSignedUrl(path, token, donnees, { contentType: type });
      if (errUp) throw new Error(`Envoi impossible : ${errUp.message}. Vérifiez votre connexion, puis réessayez (de préférence en Wi-Fi).`);
      await api("/", { method: "POST", body: JSON.stringify({ page_id: page, titre, url, ordre: (liste || []).filter((v) => v.page_id === page).length }) });
      setTitre(""); setFichier(null); setInfo("✅ Vidéo ajoutée : elle apparaît déjà sur le site");
      await charger();
    } catch (e) { setErreur(e.message); }
    setOccupe(false);
  }
  const modifier = async (v, changes) => {
    setErreur(""); setInfo("");
    try { await api(`/${v.id}`, { method: "PUT", body: JSON.stringify({ ...v, ...changes }) }); await charger(); } catch (e) { setErreur(e.message); }
  };
  const supprimer = async (v) => {
    if (!window.confirm(`Supprimer la vidéo « ${v.titre} » ?`)) return;
    try { await api(`/${v.id}`, { method: "DELETE" }); await charger(); } catch (e) { setErreur(e.message); }
  };

  return (
    <div style={{ maxWidth: 800 }}>
      <h2 style={{ marginTop: 0 }}>Vidéos d'aide</h2>
      <p style={{ fontSize: 13, color: "#666" }}>
        Sur chaque page du site, un bouton « Aide ▶ » est visible. S'il y a une vidéo pour cette page, elle y est proposée.
        Conseil : 20 à 45 secondes, une seule action par vidéo, 50 Mo maximum (MP4).
      </p>
      {erreur && <p style={{ color: "#c00", fontWeight: 600 }}>{erreur}</p>}
      {info && <p style={{ color: "#16a34a", fontWeight: 600 }}>{info}</p>}

      <div style={carte}>
        <h3 style={{ marginTop: 0 }}>Ajouter une vidéo</h3>
        <div style={{ display: "grid", gap: 8 }}>
          <select style={champ} value={page} onChange={(e) => setPage(e.target.value)}>
            <option value="">— Sur quelle page ? —</option>
            {PAGES.map(([id, nom]) => <option key={id} value={id}>{nom}</option>)}
          </select>
          <input style={champ} placeholder="Titre (ex : Comment commander en 30 secondes)" maxLength={80} value={titre} onChange={(e) => setTitre(e.target.value)} />
          <input type="file" accept="video/mp4,video/webm,video/quicktime" onChange={(e) => setFichier(e.target.files?.[0] || null)} />
          {fichier && <small>{fichier.name} · {(fichier.size / 1048576).toFixed(1)} Mo</small>}
          <button style={{ ...bouton(), opacity: occupe ? 0.6 : 1 }} disabled={occupe} onClick={ajouter}>{occupe ? "Envoi en cours…" : "Ajouter la vidéo"}</button>
        </div>
      </div>

      <div style={carte}>
        <h3 style={{ marginTop: 0 }}>Vidéos en ligne ({liste?.length ?? "…"})</h3>
        {liste && liste.length === 0 && <p style={{ color: "#888", fontSize: 13 }}>Aucune vidéo pour l'instant.</p>}
        {(liste || []).map((v) => (
          <div key={v.id} style={{ display: "flex", gap: 10, padding: "10px 0", borderTop: "1px solid #f0f0f0", flexWrap: "wrap", alignItems: "center" }}>
            <video src={v.url} controls preload="metadata" playsInline style={{ width: 120, height: 90, background: "#000", borderRadius: 6 }} />
            <div style={{ flex: 1, minWidth: 180, fontSize: 13 }}>
              <b>{v.titre}</b>{!v.actif && <i style={{ color: "#999" }}> (masquée)</i>}<br />
              {nomPage(v.page_id)} · {v.vues} vue(s)
            </div>
            <button style={bouton(false)} onClick={() => modifier(v, { actif: !v.actif })}>{v.actif ? "Masquer" : "Afficher"}</button>
            <button style={bouton(false, "#c00")} onClick={() => supprimer(v)}>Supprimer</button>
          </div>
        ))}
      </div>
    </div>
  );
}
