// Base d'informations de Tona IA : prix, activités rentables, procédures, conseils + questions sans réponse.
import { useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { API_URL } from "../lib/api";

async function authHeaders() {
  const { data: { session } } = await supabase.auth.getSession();
  return { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` };
}

const TYPES = { prix: "Prix", activite: "Activité rentable", procedure: "Procédure", conseil: "Conseil", tonabk: "TonaBk (app et entreprise)", lieu: "Lieu / géographie de Bukavu" };
const aujourdhui = () => new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
const VIDE = { type: "prix", titre: "", categorie: "", contenu: "", source: "", date_releve: aujourdhui() };
const champ = { width: "100%", boxSizing: "border-box", padding: 10, border: "1px solid #ddd", borderRadius: 8, fontSize: 14, marginBottom: 10 };
const bouton = (fond) => ({ background: fond, color: "#fff", border: "none", borderRadius: 8, padding: "9px 14px", fontWeight: 700, cursor: "pointer", fontSize: 13 });

export default function AdminTonaIA() {
  const [onglet, setOnglet] = useState("infos");
  const [infos, setInfos] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [form, setForm] = useState(VIDE);
  const [edition, setEdition] = useState(null);
  const [filtre, setFiltre] = useState("");
  const [msg, setMsg] = useState("");
  const [erreur, setErreur] = useState("");

  async function charger() {
    try {
      const h = await authHeaders();
      const [a, b] = await Promise.all([fetch(`${API_URL}/api/tona-ia/infos`, { headers: h }), fetch(`${API_URL}/api/tona-ia/questions`, { headers: h })]);
      if (a.ok) setInfos(await a.json()); else setErreur((await a.json().catch(() => ({}))).error || `Erreur ${a.status}`);
      if (b.ok) setQuestions(await b.json());
    } catch { setErreur("Impossible de contacter le serveur"); }
  }
  useEffect(() => { charger(); }, []);

  async function enregistrer(e) {
    e.preventDefault();
    setErreur(""); setMsg("");
    const r = await fetch(`${API_URL}/api/tona-ia/infos${edition ? `/${edition}` : ""}`, { method: edition ? "PUT" : "POST", headers: await authHeaders(), body: JSON.stringify(form) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) return setErreur(d.error || `Erreur ${r.status}`);
    setMsg(edition ? "Information modifiée ✓" : "Information ajoutée ✓");
    setForm({ ...VIDE, type: form.type, categorie: form.categorie, source: form.source });
    setEdition(null);
    charger();
  }

  async function supprimer(id) {
    if (!confirm("Supprimer cette information ?")) return;
    await fetch(`${API_URL}/api/tona-ia/infos/${id}`, { method: "DELETE", headers: await authHeaders() });
    charger();
  }

  async function traiter(id) {
    await fetch(`${API_URL}/api/tona-ia/questions/${id}`, { method: "PATCH", headers: await authHeaders() });
    setQuestions((q) => q.filter((x) => x.id !== id));
  }

  function modifier(i) {
    setEdition(i.id);
    setForm({ type: i.type, titre: i.titre, categorie: i.categorie || "", contenu: i.contenu, source: i.source || "", date_releve: String(i.date_releve).slice(0, 10) });
    setOnglet("infos");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function repondreA(q) { // préremplit le formulaire avec le sujet manquant
    setForm({ ...VIDE, titre: q.sujet_manquant || q.question.slice(0, 100) });
    setEdition(null);
    setOnglet("infos");
    traiter(q.id);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  const sansReponse = questions.filter((q) => !q.repondue && !q.traitee);
  const [ouvertes, setOuvertes] = useState({});
  const [rechQ, setRechQ] = useState("");
  const jour = (n) => questions.filter((q) => Date.now() - new Date(q.created_at).getTime() < n * 86400e3).length;
  const toutesFiltrees = questions.filter((q) => !rechQ || `${q.question} ${q.reponse || ""}`.toLowerCase().includes(rechQ.toLowerCase()));
  const liste = infos.filter((i) => !filtre || `${i.titre} ${i.categorie || ""} ${i.contenu}`.toLowerCase().includes(filtre.toLowerCase()));
  const f = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <div style={{ maxWidth: 760 }}>
      <h2>Tona IA — informations commerciales</h2>
      <p style={{ color: "#666", fontSize: 13 }}>Tona IA répond uniquement avec ce qui est saisi ici. Chaque information porte une source et une date de relevé.</p>

      <div style={{ display: "flex", gap: 8, margin: "14px 0" }}>
        <button onClick={() => setOnglet("infos")} style={bouton(onglet === "infos" ? "#F5720C" : "#999")}>Informations ({infos.length})</button>
        <button onClick={() => setOnglet("questions")} style={bouton(onglet === "questions" ? "#F5720C" : "#999")}>Questions sans réponse ({sansReponse.length})</button>
        <button onClick={() => setOnglet("toutes")} style={bouton(onglet === "toutes" ? "#F5720C" : "#999")}>Toutes les questions ({questions.length})</button>
      </div>

      {erreur && <p style={{ color: "#c00" }}>{erreur}</p>}
      {msg && <p style={{ color: "#080" }}>{msg}</p>}

      {onglet === "infos" && (
        <>
          <form onSubmit={enregistrer} style={{ background: "#fff", border: "1px solid #eee", borderRadius: 10, padding: 14, marginBottom: 20 }}>
            <strong>{edition ? "Modifier l'information" : "Ajouter une information"}</strong>
            <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
              <select value={form.type} onChange={f("type")} style={{ ...champ, flex: 1 }}>{Object.entries(TYPES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
              <input type="date" value={form.date_releve} onChange={f("date_releve")} style={{ ...champ, flex: 1 }} />
            </div>
            <input placeholder="Sujet (ex. Sac de ciment 50 kg, Vente de crédit téléphonique…)" value={form.titre} onChange={f("titre")} maxLength={120} style={champ} required />
            <input placeholder="Catégorie (ex. Construction, Alimentation, Services…)" value={form.categorie} onChange={f("categorie")} maxLength={60} style={champ} />
            <textarea placeholder={form.type === "prix" ? "Ex. 28 à 32 USD selon le fournisseur. Plus cher en saison des pluies." : form.type === "activite" ? "Capital nécessaire, marge, clients, risques, où acheter…" : form.type === "procedure" ? "Étapes, services concernés, coûts, délais, documents…" : form.type === "lieu" ? "Commune, quartier, avenue, repère connu, ce qu'on y trouve, comment s'y rendre…" : form.type === "tonabk" ? "Fait sur TonaBk : tarif, commission, règle, nouveauté, réponse à une question fréquente…" : "Conseil pratique"} value={form.contenu} onChange={f("contenu")} rows={5} maxLength={2000} style={{ ...champ, fontFamily: "inherit" }} required />
            <input placeholder="Source (ex. Marché de Kadutu, grossiste X, mairie de Bukavu)" value={form.source} onChange={f("source")} maxLength={120} style={champ} />
            <div style={{ display: "flex", gap: 8 }}>
              <button type="submit" style={bouton("#F5720C")}>{edition ? "Enregistrer" : "Ajouter"}</button>
              {edition && <button type="button" onClick={() => { setEdition(null); setForm(VIDE); }} style={bouton("#999")}>Annuler</button>}
            </div>
          </form>

          <input placeholder="Rechercher dans les informations…" value={filtre} onChange={(e) => setFiltre(e.target.value)} style={champ} />
          {liste.length === 0 && <p style={{ color: "#888" }}>Aucune information pour l'instant.</p>}
          {liste.map((i) => (
            <div key={i.id} style={{ background: "#fff", border: "1px solid #eee", borderRadius: 10, padding: 12, marginBottom: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <strong>{i.titre}</strong>
                <span style={{ fontSize: 11, color: "#F5720C", fontWeight: 700 }}>{TYPES[i.type]}{i.categorie ? ` · ${i.categorie}` : ""}</span>
              </div>
              <p style={{ margin: "6px 0", fontSize: 13, whiteSpace: "pre-wrap" }}>{i.contenu}</p>
              <p style={{ margin: 0, fontSize: 11, color: "#888" }}>{i.source || "Sans source"} · relevé le {String(i.date_releve).slice(0, 10)}</p>
              <div style={{ marginTop: 8, display: "flex", gap: 8 }}>
                <button onClick={() => modifier(i)} style={bouton("#555")}>Modifier</button>
                <button onClick={() => supprimer(i.id)} style={bouton("#c00")}>Supprimer</button>
              </div>
            </div>
          ))}
        </>
      )}

      {onglet === "questions" && (
        <>
          <p style={{ color: "#666", fontSize: 13 }}>Questions auxquelles Tona IA n'a pas pu répondre : c'est la liste des relevés à faire sur le terrain.</p>
          {sansReponse.length === 0 && <p style={{ color: "#888" }}>Aucune question en attente.</p>}
          {sansReponse.map((q) => (
            <div key={q.id} style={{ background: "#fff", border: "1px solid #eee", borderRadius: 10, padding: 12, marginBottom: 8 }}>
              <strong>{q.sujet_manquant || "Sujet non précisé"}</strong>
              <p style={{ margin: "6px 0", fontSize: 13 }}>« {q.question} »</p>
              <p style={{ margin: 0, fontSize: 11, color: "#888" }}>{new Date(q.created_at).toLocaleString("fr-FR")}</p>
              <div style={{ marginTop: 8, display: "flex", gap: 8 }}>
                <button onClick={() => repondreA(q)} style={bouton("#F5720C")}>Ajouter l'information</button>
                <button onClick={() => traiter(q.id)} style={bouton("#999")}>Ignorer</button>
              </div>
            </div>
          ))}
        </>
      )}

      {onglet === "toutes" && (
        <>
          <p style={{ color: "#666", fontSize: 13 }}>Aujourd'hui : <strong>{jour(1)}</strong> · 7 derniers jours : <strong>{jour(7)}</strong> · total affiché : <strong>{questions.length}</strong> (500 dernières).</p>
          <input placeholder="Rechercher dans les questions et réponses…" value={rechQ} onChange={(e) => setRechQ(e.target.value)} style={champ} />
          {toutesFiltrees.map((q) => (
            <div key={q.id} style={{ background: "#fff", border: "1px solid #eee", borderRadius: 10, padding: 12, marginBottom: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                <strong style={{ fontSize: 14 }}>« {q.question} »</strong>
                <span style={{ fontSize: 11, fontWeight: 700, color: q.repondue ? "#080" : "#c00", whiteSpace: "nowrap" }}>{q.repondue ? "Répondue" : "Sans réponse"}</span>
              </div>
              <p style={{ margin: "4px 0", fontSize: 11, color: "#888" }}>{new Date(q.created_at).toLocaleString("fr-FR")} · {q.user_id ? "Connecté" : "Visiteur"}{q.sujet_manquant ? ` · Manque : ${q.sujet_manquant}` : ""}</p>
              {q.reponse && (
                <>
                  <button onClick={() => setOuvertes({ ...ouvertes, [q.id]: !ouvertes[q.id] })} style={{ background: "none", border: "none", color: "#F5720C", fontWeight: 700, cursor: "pointer", padding: 0, fontSize: 12 }}>{ouvertes[q.id] ? "Masquer la réponse" : "Voir la réponse"}</button>
                  {ouvertes[q.id] && <p style={{ margin: "6px 0 0", fontSize: 13, whiteSpace: "pre-wrap", background: "#fafafa", padding: 8, borderRadius: 8 }}>{q.reponse}</p>}
                </>
              )}
            </div>
          ))}
          {toutesFiltrees.length === 0 && <p style={{ color: "#888" }}>Aucune question.</p>}
        </>
      )}
    </div>
  );
}
