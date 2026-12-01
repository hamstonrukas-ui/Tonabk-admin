import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { API_URL } from "../lib/api";

async function authHeaders() {
  const { data: { session } } = await supabase.auth.getSession();
  return { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` };
}

const LIENS = [["Accueil", "/"], ["Soldes", "/soldes"], ["Requêtes", "/requete"]];
const champ = { width: "100%", boxSizing: "border-box", padding: 10, border: "1px solid #ddd", borderRadius: 8, fontSize: 14, marginBottom: 10 };

export default function AdminNotifications() {
  const [stats, setStats] = useState(null);
  const [titre, setTitre] = useState("");
  const [message, setMessage] = useState("");
  const [url, setUrl] = useState("/");
  const [envoi, setEnvoi] = useState(false);
  const [retour, setRetour] = useState("");
  const [erreur, setErreur] = useState("");

  async function charger() {
    try {
      const r = await fetch(`${API_URL}/api/notifications/stats`, { headers: await authHeaders() });
      if (r.ok) setStats(await r.json()); else setErreur((await r.json().catch(() => ({}))).error || `Erreur ${r.status}`);
    } catch { setErreur("Impossible de contacter le serveur"); }
  }
  useEffect(() => { charger(); }, []);

  async function envoyer(test) {
    setErreur(""); setRetour("");
    if (!titre.trim() || !message.trim()) return setErreur("Écrivez un titre et un message.");
    if (!test && !window.confirm(`Envoyer cette notification à ${stats?.abonnes ?? "tous les"} abonnés ?`)) return;
    setEnvoi(true);
    try {
      const r = await fetch(`${API_URL}/api/notifications/envoyer`, {
        method: "POST", headers: await authHeaders(), body: JSON.stringify({ titre, message, url, test }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `Erreur ${r.status}`);
      setRetour(`${test ? "Test" : "Envoi"} terminé : ${d.envoyes} reçu(s), ${d.echecs} échec(s)${d.supprimes ? `, ${d.supprimes} abonné(s) inactif(s) retiré(s)` : ""}.`);
      if (!test) { setTitre(""); setMessage(""); }
      charger();
    } catch (e) { setErreur(e.message); } finally { setEnvoi(false); }
  }

  return (
    <div style={{ maxWidth: 560 }}>
      <h1>Notifications</h1>
      {stats && !stats.configure && <p style={{ color: "red", fontSize: 13 }}>Les clés VAPID ne sont pas configurées sur le serveur (Render).</p>}
      {stats && <p style={{ fontSize: 14 }}><strong>{stats.abonnes}</strong> abonné(s) · {stats.testeurs} appareil(s) de test</p>}
      {erreur && <p style={{ color: "red", fontSize: 13 }}>{erreur}</p>}
      {retour && <p style={{ color: "#2E7D32", fontSize: 13 }}>{retour}</p>}

      <div style={{ background: "#fff", borderRadius: 10, padding: 14, marginBottom: 16 }}>
        <input value={titre} onChange={(e) => setTitre(e.target.value)} maxLength={60} placeholder="Titre (60 caractères max)" style={champ} />
        <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={180} rows={3} placeholder="Message (180 caractères max)" style={{ ...champ, resize: "vertical" }} />
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Page à ouvrir au clic (ex. /soldes)" style={champ} />
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
          {LIENS.map(([n, u]) => (
            <button key={u} onClick={() => setUrl(u)} style={{ border: "1px solid #ddd", background: url === u ? "#FFE9D6" : "#fff", borderRadius: 14, padding: "4px 10px", fontSize: 12 }}>{n}</button>
          ))}
        </div>

        {(titre || message) && (
          <div style={{ background: "#F3F3F3", borderRadius: 10, padding: 10, marginBottom: 12, fontSize: 13 }}>
            <div style={{ fontSize: 11, color: "#999", marginBottom: 4 }}>Aperçu</div>
            <strong>{titre || "Titre"}</strong>
            <div style={{ color: "#555" }}>{message || "Message"}</div>
          </div>
        )}

        <div style={{ display: "flex", gap: 8 }}>
          <button onClick={() => envoyer(true)} disabled={envoi} style={{ flex: 1, border: "1px solid #F5720C", color: "#F5720C", background: "#fff", borderRadius: 6, padding: "10px 0", fontWeight: 700 }}>
            Envoyer un test
          </button>
          <button onClick={() => envoyer(false)} disabled={envoi} style={{ flex: 1, border: "none", background: "#F5720C", color: "#fff", borderRadius: 6, padding: "10px 0", fontWeight: 700, opacity: envoi ? 0.5 : 1 }}>
            {envoi ? "Envoi…" : "Envoyer à tous"}
          </button>
        </div>
        <p style={{ fontSize: 11, color: "#999", margin: "10px 0 0" }}>
          Le test n'est envoyé qu'aux appareils de test : ouvrez <strong>tonabk.com/?testeur=1</strong> sur votre téléphone, puis activez les notifications.
        </p>
      </div>

      <h3>Derniers envois</h3>
      {(!stats || stats.envois.length === 0) && <p style={{ color: "#999", fontSize: 13 }}>Aucun envoi pour l'instant.</p>}
      {stats?.envois.map((e) => (
        <div key={e.id} style={{ background: "#fff", borderRadius: 10, padding: 12, marginBottom: 8, fontSize: 13 }}>
          <strong>{e.titre}</strong>
          <div style={{ color: "#555" }}>{e.message}</div>
          <div style={{ color: "#999", fontSize: 11, marginTop: 4 }}>
            {new Date(e.created_at).toLocaleString("fr-FR")} · {e.envoyes} reçu(s) · {e.echecs} échec(s)
          </div>
        </div>
      ))}
    </div>
  );
}
