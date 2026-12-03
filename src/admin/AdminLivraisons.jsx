import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { API_URL } from "../lib/api";
import { useRole } from "./RoleContext";

async function authHeaders() {
  const { data: { session } } = await supabase.auth.getSession();
  return { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` };
}

const fmt = (n, devise = "USD") => Number(n).toLocaleString("fr-FR") + " " + devise;
const LIBELLES = { en_attente: "En attente", acceptee: "Assignée", en_route: "En route", livree: "Livrée", annulee: "Annulée" };

export default function AdminLivraisons() {
  const complet = useRole() === "admin";
  const [livraisons, setLivraisons] = useState([]);
  const [personnel, setPersonnel] = useState([]);
  const [erreur, setErreur] = useState("");
  const [partage, setPartage] = useState(false);
  const [choix, setChoix] = useState({}); // livreur choisi (pas encore validé) pour chaque commande
  const [enCours, setEnCours] = useState(null); // commande en cours d'assignation
  const [message, setMessage] = useState("");
  const [recherche, setRecherche] = useState("");
  const [onglet, setOnglet] = useState("commandes"); // "commandes" | "demandes"
  const [demandes, setDemandes] = useState([]);
  const [resultatsRef, setResultatsRef] = useState([]);
  const [ouverte, setOuverte] = useState(null); // demande dont on saisit les infos client
  const [formClient, setFormClient] = useState({ client_nom: "", client_telephone: "", client_adresse: "" });
  const watchId = useRef(null);
  const dernierEnvoi = useRef(0);
  const livraisonsRef = useRef([]);
  livraisonsRef.current = livraisons;

  async function charger() {
    setErreur("");
    try {
      const headers = await authHeaders();
      const url = complet ? `${API_URL}/api/livraisons` : `${API_URL}/api/livraisons/livreur/mes-livraisons`;
      const res = await fetch(url, { headers });
      if (res.ok) setLivraisons(await res.json());
      else setErreur((await res.json().catch(() => ({}))).error || `Erreur ${res.status}`);

      if (complet) {
        const resD = await fetch(`${API_URL}/api/livraisons/demandes`, { headers });
        if (resD.ok) setDemandes(await resD.json());
        const resP = await fetch(`${API_URL}/api/personnel`, { headers });
        if (resP.ok) setPersonnel(await resP.json());
      }
    } catch {
      setErreur("Impossible de contacter le serveur");
    }
  }

  useEffect(() => {
    charger();
    const t = setInterval(charger, 15000);
    return () => { clearInterval(t); arreterPartage(); };
  }, []);

  const assigner = async (id) => {
    const livreur_id = choix[id];
    if (!livreur_id) return;
    setEnCours(id);
    setMessage("");
    try {
      const headers = await authHeaders();
      const res = await fetch(`${API_URL}/api/livraisons/${id}/assigner`, {
        method: "PUT", headers, body: JSON.stringify({ livreur_id }),
      });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Erreur ${res.status}`);
      setChoix((c) => { const n = { ...c }; delete n[id]; return n; });
      await charger();
      setMessage("Livreur assigné.");
    } catch (e) {
      setErreur(e.message);
    } finally {
      setEnCours(null);
    }
  };

  const changerStatut = async (id, statut) => {
    const headers = await authHeaders();
    await fetch(`${API_URL}/api/livraisons/${id}/statut`, { method: "PUT", headers, body: JSON.stringify({ statut }) });
    if (statut === "en_route") demarrerPartage();
    charger();
  };

  // Position GPS en direct : envoyée toutes les ~8 s pour chaque course "en route"
  function demarrerPartage() {
    if (watchId.current != null || !navigator.geolocation) return;
    watchId.current = navigator.geolocation.watchPosition(
      async (pos) => {
        const maintenant = Date.now();
        if (maintenant - dernierEnvoi.current < 8000) return;
        dernierEnvoi.current = maintenant;
        const headers = await authHeaders();
        const enRoute = livraisonsRef.current.filter((l) => l.statut === "en_route");
        enRoute.forEach((l) =>
          fetch(`${API_URL}/api/livraisons/${l.id}/position`, {
            method: "PUT", headers,
            body: JSON.stringify({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
          })
        );
      },
      () => setErreur("Position refusée — autorisez la géolocalisation pour être suivi par le client"),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
    setPartage(true);
  }
  function arreterPartage() {
    if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current);
    watchId.current = null;
    setPartage(false);
  }

  useEffect(() => {
    if (!complet && livraisons.some((l) => l.statut === "en_route")) demarrerPartage();
    if (!livraisons.some((l) => l.statut === "en_route")) arreterPartage();
  }, [livraisons]);

  const q = recherche.trim().toLowerCase();
  const refSaisie = /^[0-9a-f]{8}$/.test(q) ? q : "";
  useEffect(() => {
    let annule = false;
    if (!complet || !refSaisie) { setResultatsRef([]); return; }
    (async () => {
      try {
        const res = await fetch(`${API_URL}/api/livraisons/ref/${refSaisie}`, { headers: await authHeaders() });
        if (!annule) setResultatsRef(res.ok ? await res.json() : []);
      } catch { if (!annule) setResultatsRef([]); }
    })();
    return () => { annule = true; };
  }, [refSaisie, complet]);

  const lancer = async (id) => {
    setErreur(""); setMessage("");
    try {
      const res = await fetch(`${API_URL}/api/livraisons/${id}/lancer`, { method: "PUT", headers: await authHeaders(), body: JSON.stringify(formClient) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Erreur ${res.status}`);
      setOuverte(null); setFormClient({ client_nom: "", client_telephone: "", client_adresse: "" });
      setMessage("Livraison lancée : elle apparaît dans l'onglet Commandes, vous pouvez assigner un livreur.");
      setOnglet("commandes");
      await charger();
    } catch (e) { setErreur(e.message); }
  };
  const ignorer = async (id) => {
    if (!window.confirm("Ignorer cette demande ? Elle sera marquée annulée.")) return;
    await changerStatut(id, "annulee");
  };
  const demandesFiltrees = !q ? demandes : demandes.filter((d) =>
    [d.ref, d.nom_produit, d.boutique?.nom, d.boutique?.telephone].some((v) => String(v || "").toLowerCase().includes(q)));

  const fmtDate = (iso) => new Date(iso).toLocaleString("fr-FR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
  const carteDemande = (d, avecActions = true) => (
    <div key={d.id} style={{ background: "#fff", borderRadius: 10, padding: 12, marginBottom: 12, border: "1px solid #F5D2B3" }}>
      <div style={{ display: "flex", gap: 10 }}>
        {d.photo && <img src={d.photo} alt="" loading="lazy" style={{ width: 64, height: 64, objectFit: "cover", borderRadius: 8 }} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
            <strong>{d.nom_produit}</strong>
            <span style={{ fontSize: 11, fontWeight: 700, color: d.statut === "brouillon" ? "#B26A00" : "#F5720C", whiteSpace: "nowrap" }}>{d.statut === "brouillon" ? "Demande WhatsApp" : LIBELLES[d.statut]}</span>
          </div>
          <p style={{ margin: "2px 0", fontSize: 12 }}>{fmt(d.prix, d.devise)} · Réf. <strong>{d.ref}</strong></p>
          <p style={{ margin: "2px 0", fontSize: 11, color: "#999" }}>{fmtDate(d.created_at)}</p>
        </div>
      </div>
      {d.boutique ? (
        <p style={{ margin: "8px 0 0", fontSize: 12, color: "#444" }}>
          🏪 <strong>{d.boutique.nom}</strong>{d.boutique.quartier ? ` · ${d.boutique.quartier}` : ""}{d.boutique.commune ? ` (${d.boutique.commune})` : ""}
          {d.boutique.telephone && <> · <a href={`https://wa.me/${String(d.boutique.telephone).replace(/\D/g, "")}`} target="_blank" rel="noreferrer" style={{ color: "#F5720C" }}>{d.boutique.telephone}</a></>}
        </p>
      ) : <p style={{ margin: "8px 0 0", fontSize: 12, color: "#999" }}>Boutique non identifiée (article venu d'une offre ou supprimé).</p>}
      {d.client_nom && <p style={{ margin: "4px 0 0", fontSize: 12, color: "#666" }}>👤 {d.client_nom} · 📞 {d.client_telephone} · 📍 {d.client_adresse}</p>}
      {avecActions && d.statut === "brouillon" && (
        ouverte === d.id ? (
          <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 6 }}>
            <input placeholder="Nom du client" value={formClient.client_nom} onChange={(e) => setFormClient({ ...formClient, client_nom: e.target.value })} style={{ padding: 8, border: "1px solid #ddd", borderRadius: 6 }} />
            <input placeholder="Téléphone du client" value={formClient.client_telephone} onChange={(e) => setFormClient({ ...formClient, client_telephone: e.target.value })} style={{ padding: 8, border: "1px solid #ddd", borderRadius: 6 }} />
            <input placeholder="Adresse de livraison" value={formClient.client_adresse} onChange={(e) => setFormClient({ ...formClient, client_adresse: e.target.value })} style={{ padding: 8, border: "1px solid #ddd", borderRadius: 6 }} />
            <div style={{ display: "flex", gap: 8 }}>
              <button onClick={() => lancer(d.id)} style={{ flex: 1, background: "#F5720C", color: "#fff", border: "none", borderRadius: 6, padding: "9px 0", fontWeight: 700 }}>Lancer la livraison</button>
              <button onClick={() => setOuverte(null)} style={{ background: "none", border: "1px solid #ccc", borderRadius: 6, padding: "9px 12px" }}>Annuler</button>
            </div>
          </div>
        ) : (
          <div style={{ marginTop: 10, display: "flex", gap: 8 }}>
            <button onClick={() => { setOuverte(d.id); setFormClient({ client_nom: "", client_telephone: "", client_adresse: "" }); }} style={{ flex: 1, background: "#F5720C", color: "#fff", border: "none", borderRadius: 6, padding: "9px 0", fontWeight: 700 }}>Le client a confirmé : lancer</button>
            <button onClick={() => ignorer(d.id)} style={{ background: "none", border: "none", color: "red", fontSize: 12 }}>Ignorer</button>
          </div>
        )
      )}
    </div>
  );
  const listeFiltree = !q ? livraisons : livraisons.filter((l) =>
    [String(l.id).slice(0, 8), l.nom_produit, l.client_nom, l.client_telephone, l.client_adresse]
      .some((v) => String(v || "").toLowerCase().includes(q))
  );

  return (
    <div style={{ maxWidth: 560 }}>
      <h1>{complet ? "Livraisons" : "Mes livraisons"}</h1>
      {erreur && <p style={{ color: "red", fontSize: 13 }}>{erreur}</p>}
      {message && <p style={{ color: "#2E7D32", fontSize: 13 }}>{message}</p>}
      {!complet && partage && (
        <p style={{ background: "#E8F5E9", color: "#2E7D32", fontSize: 12, padding: 10, borderRadius: 8 }}>
          📍 Votre position est partagée en direct avec le client. Gardez cette page ouverte et l'écran allumé.
        </p>
      )}

      <input
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
        placeholder="🔍 Référence, nom, téléphone ou produit"
        style={{ width: "100%", boxSizing: "border-box", padding: 10, marginBottom: 12, border: "1px solid #ddd", borderRadius: 8, fontSize: 14 }}
      />

      {complet && refSaisie && resultatsRef.length > 0 && (
        <div style={{ marginBottom: 12 }}>
          <p style={{ fontSize: 12, fontWeight: 700, color: "#B26A00", margin: "0 0 6px" }}>Résultat pour la référence {refSaisie} :</p>
          {resultatsRef.map((d) => carteDemande(d))}
        </div>
      )}
      {complet && refSaisie && resultatsRef.length === 0 && <p style={{ fontSize: 12, color: "#999" }}>Aucune commande trouvée pour la référence {refSaisie}.</p>}

      {complet && (
        <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
          <button onClick={() => setOnglet("commandes")} style={{ flex: 1, padding: "9px 0", borderRadius: 6, fontWeight: 700, border: "1px solid #F5720C", background: onglet === "commandes" ? "#F5720C" : "#fff", color: onglet === "commandes" ? "#fff" : "#F5720C" }}>Commandes</button>
          <button onClick={() => setOnglet("demandes")} style={{ flex: 1, padding: "9px 0", borderRadius: 6, fontWeight: 700, border: "1px solid #F5720C", background: onglet === "demandes" ? "#F5720C" : "#fff", color: onglet === "demandes" ? "#fff" : "#F5720C" }}>Demandes « Livre-moi » ({demandes.length})</button>
        </div>
      )}

      {complet && onglet === "demandes" && (
        <>
          <p style={{ fontSize: 12, color: "#666" }}>Clients qui ont cliqué sur « Livre-moi » et écrit sur WhatsApp, mais dont la livraison n'est pas encore lancée. La référence du message WhatsApp se retrouve ici.</p>
          {demandesFiltrees.length === 0 && <p style={{ color: "#999" }}>Aucune demande{q ? ` pour « ${recherche} »` : ""}.</p>}
          {demandesFiltrees.map((d) => carteDemande(d))}
        </>
      )}

      {(!complet || onglet === "commandes") && livraisons.length === 0 && !erreur && (
        <p style={{ color: "#999" }}>{complet ? "Aucune commande de livraison." : "Aucune livraison assignée pour l'instant."}</p>
      )}

      {(!complet || onglet === "commandes") && recherche.trim() && listeFiltree.length === 0 && livraisons.length > 0 && (
        <p style={{ color: "#999" }}>Aucune livraison ne correspond à « {recherche} ».</p>
      )}

      {(!complet || onglet === "commandes") && listeFiltree.map((l) => (
        <div key={l.id} style={{ background: "#fff", borderRadius: 10, padding: 14, marginBottom: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <strong>{l.nom_produit}</strong>
            <span style={{ fontSize: 12, color: "#F5720C", fontWeight: 700 }}>{LIBELLES[l.statut]}</span>
          </div>
          <p style={{ margin: "2px 0", fontSize: 11, color: "#999" }}>Réf. {String(l.id).slice(0, 8)}</p>
          <p style={{ margin: "4px 0", fontSize: 13 }}>{fmt(l.prix, l.devise)} — à encaisser à la livraison</p>
          <p style={{ margin: "4px 0", fontSize: 12, color: "#666" }}>👤 {l.client_nom} · 📞 {l.client_telephone}</p>
          <p style={{ margin: "4px 0", fontSize: 12, color: "#666" }}>📍 {l.client_adresse}</p>

          {complet && (l.statut === "en_attente" || l.statut === "acceptee") && (
            <div style={{ marginTop: 10, borderTop: "1px solid #eee", paddingTop: 10 }}>
              <p style={{ fontSize: 12, color: "#666", margin: "0 0 6px" }}>
                {l.livreur_id
                  ? <>Livreur : <strong>{personnel.find((p) => p.id === l.livreur_id)?.nom || "—"}</strong></>
                  : "Aucun livreur assigné"}
              </p>
              {personnel.length === 0 ? (
                <p style={{ fontSize: 12, color: "#999", margin: 0 }}>Aucun livreur : créez d'abord un compte dans « Personnel ».</p>
              ) : (
                <div style={{ display: "flex", gap: 8 }}>
                  <select
                    value={choix[l.id] ?? l.livreur_id ?? ""}
                    onChange={(e) => setChoix((c) => ({ ...c, [l.id]: e.target.value }))}
                    style={{ flex: 1, minWidth: 0, padding: 8 }}
                  >
                    <option value="">— Choisir un livreur —</option>
                    {personnel.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
                  </select>
                  <button
                    onClick={() => assigner(l.id)}
                    disabled={enCours === l.id || !choix[l.id] || choix[l.id] === l.livreur_id}
                    style={{ background: "#F5720C", color: "#fff", border: "none", borderRadius: 6, padding: "0 14px", fontWeight: 700, opacity: (!choix[l.id] || choix[l.id] === l.livreur_id) ? 0.4 : 1 }}
                  >
                    {enCours === l.id ? "..." : l.livreur_id ? "Changer" : "Assigner"}
                  </button>
                </div>
              )}
            </div>
          )}

          {!complet && l.statut === "acceptee" && (
            <button onClick={() => changerStatut(l.id, "en_route")} style={{ marginTop: 8, width: "100%", background: "#F5720C", color: "#fff", border: "none", borderRadius: 6, padding: "10px 0", fontWeight: 700 }}>
              Démarrer la course
            </button>
          )}
          {!complet && l.statut === "en_route" && (
            <button onClick={() => changerStatut(l.id, "livree")} style={{ marginTop: 8, width: "100%", background: "#2E7D32", color: "#fff", border: "none", borderRadius: 6, padding: "10px 0", fontWeight: 700 }}>
              Marquer comme livrée (argent encaissé)
            </button>
          )}
          {complet && l.statut !== "livree" && l.statut !== "annulee" && (
            <button onClick={() => changerStatut(l.id, "annulee")} style={{ marginTop: 8, color: "red", background: "none", border: "none", fontSize: 12 }}>
              Annuler cette commande
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
