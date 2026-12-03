// Mali mupya automatique : réglages, planning du jour et journal des publications faites par le système.
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { API_URL } from "../lib/api";

const ORANGE = "#F5720C";
const champ = { padding: 8, borderRadius: 6, border: "1px solid #ddd", boxSizing: "border-box", fontSize: 14, width: 80 };
const bouton = (actif = true, plein = true, couleur = ORANGE) => ({
  padding: "9px 14px", borderRadius: 6, fontWeight: 600, fontSize: 13, cursor: actif ? "pointer" : "default",
  border: `1px solid ${couleur}`, background: plein ? couleur : "#fff", color: plein ? "#fff" : couleur, opacity: actif ? 1 : 0.5,
});
const heureLocale = (ms) => new Date(ms + 2 * 3600e3).toISOString().slice(11, 16);
const heureISO = (iso) => heureLocale(new Date(iso).getTime());

async function api(chemin, options = {}) {
  const { data: { session } } = await supabase.auth.getSession();
  const r = await fetch(`${API_URL}/api/${chemin}`, { ...options, headers: { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || `Erreur ${r.status}`);
  return d;
}

export default function AdminMaliAuto() {
  const [cfg, setCfg] = useState(null);
  const [planning, setPlanning] = useState([]);
  const [journal, setJournal] = useState([]);
  const [message, setMessage] = useState("");
  const [occupe, setOccupe] = useState(false);

  async function charger() {
    try {
      const d = await api("mali-auto");
      setCfg(d.config); setPlanning(d.planning); setJournal(d.journal);
    } catch (e) { setMessage(e.message); }
  }
  useEffect(() => { charger(); }, []);

  const maj = (patch) => setCfg((c) => ({ ...c, ...patch }));

  async function enregistrer(patch = {}) {
    setOccupe(true); setMessage("");
    try {
      const corps = { ...cfg, ...patch };
      await api("mali-auto/config", { method: "PUT", body: JSON.stringify(corps) });
      setMessage(corps.actif ? "Enregistré : l'automatique est ACTIVÉ." : "Enregistré : l'automatique est désactivé.");
      await charger();
    } catch (e) { setMessage(e.message); }
    setOccupe(false);
  }

  async function publierMaintenant() {
    setOccupe(true); setMessage("");
    try {
      const d = await api("mali-auto/publier-maintenant", { method: "POST" });
      setMessage(`Publié maintenant : ${d.boutique}.`);
      await charger();
    } catch (e) { setMessage(e.message); }
    setOccupe(false);
  }

  async function retirer(j) {
    if (!j.nouveaute_id || !window.confirm("Retirer cette publication de Mali mupya ?")) return;
    try { await api(`nouveautes/${j.nouveaute_id}`, { method: "DELETE" }); await charger(); } catch (e) { setMessage(e.message); }
  }

  if (!cfg) return <p>{message || "Chargement…"}</p>;
  const maintenant = Date.now();
  const faites = journal.length;

  return (
    <div style={{ maxWidth: 760 }}>
      <h2>Mali mupya automatique</h2>
      <p style={{ color: "#666", fontSize: 13, marginTop: 0 }}>Chaque jour, l'application publie toute seule dans Mali mupya, à des heures différentes : une boutique active tirée au hasard, avec quelques photos prises au hasard parmi ses articles.</p>

      <div style={{ background: cfg.actif ? "#EAF7EA" : "#FFF4EA", border: `1px solid ${cfg.actif ? "#9C9" : "#F5C49A"}`, borderRadius: 10, padding: 12, marginBottom: 14, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <strong>{cfg.actif ? "Automatique ACTIVÉ" : "Automatique désactivé"}</strong>
        <button onClick={() => enregistrer({ actif: !cfg.actif })} disabled={occupe} style={bouton(!occupe, true, cfg.actif ? "#B00" : "#2A8A2A")}>{cfg.actif ? "Désactiver" : "Activer"}</button>
      </div>

      <div style={{ background: "#fff", border: "1px solid #eee", borderRadius: 10, padding: 14, marginBottom: 14, display: "flex", flexDirection: "column", gap: 10 }}>
        <strong style={{ fontSize: 14 }}>Réglages</strong>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap", alignItems: "end" }}>
          <label style={{ fontSize: 12 }}>Publications par jour<br /><input type="number" min={1} max={30} value={cfg.publications_par_jour} onChange={(e) => maj({ publications_par_jour: e.target.value })} style={champ} /></label>
          <label style={{ fontSize: 12 }}>Photos par publication<br /><input type="number" min={1} max={5} value={cfg.photos_par_publication} onChange={(e) => maj({ photos_par_publication: e.target.value })} style={champ} /></label>
          <label style={{ fontSize: 12 }}>À partir de (heure)<br /><input type="number" min={0} max={23} value={cfg.heure_debut} onChange={(e) => maj({ heure_debut: e.target.value })} style={champ} /></label>
          <label style={{ fontSize: 12 }}>Jusqu'à (heure)<br /><input type="number" min={1} max={24} value={cfg.heure_fin} onChange={(e) => maj({ heure_fin: e.target.value })} style={champ} /></label>
        </div>
        <label style={{ fontSize: 13 }}><input type="checkbox" checked={cfg.legende_auto} onChange={(e) => maj({ legende_auto: e.target.checked })} /> Écrire une légende avec les noms des articles</label>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button onClick={() => enregistrer()} disabled={occupe} style={bouton(!occupe)}>Enregistrer</button>
          <button onClick={publierMaintenant} disabled={occupe} style={bouton(!occupe, false)}>Publier une fois maintenant (test)</button>
        </div>
        {message && <p style={{ fontSize: 13, margin: 0, color: message.startsWith("Enregistré") || message.startsWith("Publié") ? "#080" : "#B00" }}>{message}</p>}
      </div>

      <div style={{ background: "#fff", border: "1px solid #eee", borderRadius: 10, padding: 14, marginBottom: 14 }}>
        <strong style={{ fontSize: 14 }}>Planning d'aujourd'hui ({faites}/{cfg.publications_par_jour} faites)</strong>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 8 }}>
          {planning.map((t, i) => (
            <span key={i} style={{ padding: "4px 10px", borderRadius: 14, fontSize: 13, background: i < faites ? "#EAF7EA" : t <= maintenant ? "#FFF4EA" : "#F3F3F3", color: i < faites ? "#2A8A2A" : "#555" }}>
              {heureLocale(t)} {i < faites ? "✓" : ""}
            </span>
          ))}
        </div>
        <p style={{ fontSize: 11, color: "#888", marginBottom: 0 }}>Heures de Bukavu. Elles changent chaque jour. Une publication ne part que si elle est due et si la précédente date de plus de 20 minutes.</p>
      </div>

      <div style={{ background: "#fff", border: "1px solid #eee", borderRadius: 10, padding: 14 }}>
        <strong style={{ fontSize: 14 }}>Publications automatiques du jour</strong>
        {journal.length === 0 && <p style={{ color: "#888", fontSize: 13 }}>Aucune pour l'instant.</p>}
        {journal.map((j) => (
          <div key={j.id} style={{ display: "flex", gap: 10, alignItems: "center", padding: "8px 0", borderBottom: "1px solid #f0f0f0" }}>
            <div style={{ display: "flex", gap: 3 }}>
              {(j.nouveaute?.photos || []).slice(0, 3).map((p, k) => <img key={k} src={p} alt="" loading="lazy" style={{ width: 44, height: 44, objectFit: "cover", borderRadius: 6 }} />)}
            </div>
            <div style={{ flex: 1, fontSize: 13 }}>
              <strong>{j.boutiques?.nom || "Boutique"}</strong> · {heureISO(j.created_at)}
              {j.nouveaute?.texte && <div style={{ fontSize: 11, color: "#777" }}>{j.nouveaute.texte}</div>}
              {!j.nouveaute && <div style={{ fontSize: 11, color: "#999" }}>Déjà expirée ou retirée</div>}
            </div>
            {j.nouveaute && <button onClick={() => retirer(j)} style={bouton(true, false, "#B00")}>Retirer</button>}
          </div>
        ))}
      </div>
    </div>
  );
}
