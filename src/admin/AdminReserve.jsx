// Réserve d'articles : on prépare des articles en masse (photos compressées + prix), l'IA écrit nom et description,
// on met un stock aléatoire, puis on envoie les articles choisis dans une boutique. Dans la réserve, rien n'est visible dans l'application.
import { useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { API_URL } from "../lib/api";
import { compresser, webpDisponible } from "../lib/compresserImage";
import { lireTailles, sauverTailles } from "../lib/descriptionIA";
import TaillesIA from "./TaillesIA";

const ORANGE = "#F5720C";
const MAX_LOT = 100;
const champ = { padding: 8, borderRadius: 6, border: "1px solid #ddd", boxSizing: "border-box", width: "100%", fontSize: 13 };
const bouton = (actif = true, plein = true, couleur = ORANGE) => ({
  padding: "9px 14px", borderRadius: 6, fontWeight: 600, fontSize: 13, cursor: actif ? "pointer" : "default",
  border: `1px solid ${couleur}`, background: plein ? couleur : "#fff", color: plein ? "#fff" : couleur, opacity: actif ? 1 : 0.5,
});
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
const ko = (o) => (o > 1048576 ? `${(o / 1048576).toFixed(1)} Mo` : `${Math.round(o / 1024)} Ko`);

async function entetes(json = true) {
  const { data: { session } } = await supabase.auth.getSession();
  const h = { Authorization: `Bearer ${session?.access_token}` };
  if (json) h["Content-Type"] = "application/json";
  return h;
}
async function api(chemin, options = {}) {
  const r = await fetch(`${API_URL}/api/reserve${chemin}`, { ...options, headers: await entetes() });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(d.error || `Erreur ${r.status}`); e.reessayer = d.reessayer; throw e; }
  return d;
}

export default function AdminReserve() {
  const [onglet, setOnglet] = useState("ajouter");

  // ---------- Ajout ----------
  const [fichiers, setFichiers] = useState([]); // { cle, file, url, prix, etat, erreur }
  const [prixDefaut, setPrixDefaut] = useState("");
  const [devise, setDevise] = useState("USD");
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [bilan, setBilan] = useState({ avant: 0, apres: 0, ok: 0 });
  const [msgAjout, setMsgAjout] = useState("");
  const entree = useRef(null);

  function choisir(e) {
    const nouveaux = [...e.target.files].filter((f) => f.type.startsWith("image/"));
    e.target.value = "";
    setFichiers((prev) => {
      const place = MAX_LOT - prev.length;
      if (nouveaux.length > place) setMsgAjout(`Maximum ${MAX_LOT} photos par envoi : ${nouveaux.length - place} photo(s) non ajoutée(s).`);
      else setMsgAjout("");
      const ajout = nouveaux.slice(0, Math.max(0, place)).map((file) => ({ cle: crypto.randomUUID(), file, url: URL.createObjectURL(file), prix: prixDefaut, etat: "attente", erreur: "" }));
      return [...prev, ...ajout];
    });
  }
  const majFichier = (cle, patch) => setFichiers((p) => p.map((f) => (f.cle === cle ? { ...f, ...patch } : f)));
  const retirer = (cle) => setFichiers((p) => { const f = p.find((x) => x.cle === cle); if (f) URL.revokeObjectURL(f.url); return p.filter((x) => x.cle !== cle); });
  const appliquerPrix = () => setFichiers((p) => p.map((f) => (f.etat === "ok" ? f : { ...f, prix: prixDefaut })));
  const viderEnvoyes = () => setFichiers((p) => { p.filter((f) => f.etat === "ok").forEach((f) => URL.revokeObjectURL(f.url)); return p.filter((f) => f.etat !== "ok"); });

  async function envoyer() {
    const aEnvoyer = fichiers.filter((f) => f.etat !== "ok");
    if (!aEnvoyer.length) return;
    if (aEnvoyer.some((f) => !(Number(f.prix) > 0))) return setMsgAjout("Chaque photo doit avoir un prix (nombre supérieur à 0).");
    setMsgAjout(""); setEnvoiEnCours(true);
    setBilan((b) => ({ ...b }));
    const format = webpDisponible() ? "webp" : "jpg";
    try {
      const prep = await api("/preparer", { method: "POST", body: JSON.stringify({ lignes: aEnvoyer.map((f) => ({ prix: Number(f.prix), devise, format })) }) });
      const reussis = [], poids = {};
      let suivant = 0;
      const travailleur = async () => {
        while (suivant < aEnvoyer.length) {
          const i = suivant++, f = aEnvoyer[i], p = prep.articles[i];
          try {
            majFichier(f.cle, { etat: "compression", erreur: "" });
            const c = await compresser(f.file);
            majFichier(f.cle, { etat: "envoi" });
            let derniere = "";
            for (let essai = 0; essai < 4; essai++) {
              try {
                const opts = { contentType: c.type, cacheControl: "31536000" };
                const [a, b] = await Promise.all([
                  supabase.storage.from("articles").uploadToSignedUrl(p.photo.path, p.photo.token, c.photo, opts),
                  supabase.storage.from("articles").uploadToSignedUrl(p.thumb.path, p.thumb.token, c.thumb, opts),
                ]);
                if (a.error || b.error) throw new Error((a.error || b.error).message);
                derniere = "";
                break;
              } catch (e) { derniere = e.message || "Échec de l'envoi"; await pause(1000 * (essai + 1)); }
            }
            if (derniere) throw new Error(derniere);
            reussis.push(p.id); poids[p.id] = Math.round(c.apres / 1024);
            majFichier(f.cle, { etat: "ok" });
            setBilan((b) => ({ avant: b.avant + c.avant, apres: b.apres + c.apres, ok: b.ok + 1 }));
          } catch (e) { majFichier(f.cle, { etat: "echec", erreur: e.message || "Échec" }); }
        }
      };
      await Promise.all([travailleur(), travailleur(), travailleur()]);
      if (reussis.length) await api("/finaliser", { method: "POST", body: JSON.stringify({ ids: reussis, poids }) });
      setMsgAjout(`${reussis.length} article(s) ajouté(s) à la réserve.${reussis.length < aEnvoyer.length ? " Certains ont échoué : cliquez sur Envoyer pour réessayer." : ""}`);
    } catch (e) { setMsgAjout(e.message); }
    setEnvoiEnCours(false);
  }

  // ---------- Réserve ----------
  const [vue, setVue] = useState("brouillon");
  const [liste, setListe] = useState([]);
  const [autreTotal, setAutreTotal] = useState(0);
  const [chargement, setChargement] = useState(false);
  const [coches, setCoches] = useState(new Set());
  const [filtre, setFiltre] = useState("tous");
  const [message, setMessage] = useState("");
  const [occupe, setOccupe] = useState("");
  const [gardeNom, setGardeNom] = useState(true);
  const [min, setMin] = useState("3");
  const [max, setMax] = useState("20");
  const [boutiques, setBoutiques] = useState([]);
  const [rechBoutique, setRechBoutique] = useState("");
  const [boutiqueId, setBoutiqueId] = useState("");
  const [avecTailles, setAvecTailles] = useState(true);
  const [tailles, setTailles] = useState(lireTailles);
  const arret = useRef(false);

  async function charger(v = vue) {
    setChargement(true);
    try {
      const d = await api(`?statut=${v}`);
      setListe(d.articles); setAutreTotal(d.autre_total); setCoches(new Set());
    } catch (e) { setMessage(e.message); }
    setChargement(false);
  }
  useEffect(() => { if (onglet === "reserve") charger(vue); }, [onglet, vue]);
  useEffect(() => {
    (async () => {
      try {
        const r = await fetch(`${API_URL}/api/boutiques/admin/toutes`, { headers: await entetes(false) });
        if (r.ok) setBoutiques((await r.json()).filter((b) => b.statut === "actif"));
      } catch { /* liste vide */ }
    })();
  }, []);

  const maj = (id, patch) => setListe((p) => p.map((a) => (a.id === id ? { ...a, ...patch } : a)));
  const sauver = async (id, champs) => { try { const d = await api(`/${id}`, { method: "PATCH", body: JSON.stringify(champs) }); maj(id, d); } catch (e) { setMessage(e.message); } };

  const visibles = useMemo(() => liste.filter((a) => {
    if (filtre === "sans_desc") return !a.description;
    if (filtre === "sans_stock") return a.stock == null;
    if (filtre === "sans_nom") return !a.nom;
    if (filtre === "prets") return a.nom && a.description && a.stock != null;
    return true;
  }), [liste, filtre]);
  const choisis = liste.filter((a) => coches.has(a.id));
  const basculer = (id) => setCoches((p) => { const n = new Set(p); n.has(id) ? n.delete(id) : n.add(id); return n; });

  async function redigerIA() {
    const cibles = choisis.length ? choisis : visibles.filter((a) => !a.description);
    if (!cibles.length) return setMessage("Cochez des articles (ou filtrez « Sans description »).");
    arret.current = false; setOccupe("ia"); setMessage("");
    let fait = 0, echecs = 0, suivant = 0;
    const un = async () => {
      while (suivant < cibles.length && !arret.current) {
        const a = cibles[suivant++];
        let ok = false;
        for (let essai = 0; essai < 3 && !ok; essai++) {
          try { const d = await api(`/${a.id}/analyser`, { method: "POST", body: JSON.stringify({ garder_nom: gardeNom }) }); maj(a.id, d); ok = true; }
          catch (e) { if (!e.reessayer) break; await pause(1500 * (essai + 1)); }
        }
        ok ? fait++ : echecs++;
        setMessage(`IA : ${fait + echecs}/${cibles.length} traités${echecs ? ` (${echecs} échec(s))` : ""}…`);
      }
    };
    await Promise.all([un(), un(), un()]);
    setMessage(`IA terminée : ${fait} article(s) rédigé(s)${echecs ? `, ${echecs} échec(s) (relancez)` : ""}. Relisez avant d'envoyer en boutique.`);
    setOccupe("");
  }

  async function stockAleatoire() {
    const cibles = choisis.length ? choisis : visibles;
    if (!cibles.length) return;
    try {
      setOccupe("stock");
      const d = await api("/stock-aleatoire", { method: "POST", body: JSON.stringify({ ids: cibles.map((a) => a.id), min: Number(min), max: Number(max) }) });
      setListe((p) => p.map((a) => (d.stocks[a.id] != null ? { ...a, stock: d.stocks[a.id] } : a)));
      setMessage(`Stock aléatoire (${min} à ${max}) appliqué à ${cibles.length} article(s).`);
    } catch (e) { setMessage(e.message); }
    setOccupe("");
  }

  async function supprimer() {
    if (!choisis.length) return;
    if (!window.confirm(`Supprimer ${choisis.length} article(s) de la réserve ? Les photos seront effacées.`)) return;
    try { const d = await api("/supprimer", { method: "POST", body: JSON.stringify({ ids: choisis.map((a) => a.id) }) }); setMessage(`${d.supprimes} article(s) supprimé(s).`); charger(); } catch (e) { setMessage(e.message); }
  }

  async function assigner() {
    if (!choisis.length) return setMessage("Cochez les articles à envoyer.");
    const b = boutiques.find((x) => x.id === boutiqueId);
    if (!b) return setMessage("Choisissez une boutique.");
    if (!window.confirm(`Envoyer ${choisis.length} article(s) dans « ${b.nom} » ? Ils seront visibles dans l'application.`)) return;
    setOccupe("assigner");
    try {
      const d = await api("/assigner", { method: "POST", body: JSON.stringify({ ids: choisis.map((a) => a.id), boutique_id: boutiqueId, tailles: avecTailles ? tailles : undefined }) });
      setMessage(`${d.envoyes} article(s) envoyé(s) dans « ${d.boutique} ».${d.ignores.length ? ` ${d.ignores.length} ignoré(s) (nom manquant ou erreur).` : ""}`);
      charger();
    } catch (e) { setMessage(e.message); }
    setOccupe("");
  }

  const boutiquesFiltrees = boutiques.filter((b) => !rechBoutique || b.nom.toLowerCase().includes(rechBoutique.toLowerCase())).slice(0, 200);
  const nbAttente = fichiers.filter((f) => f.etat !== "ok").length;

  return (
    <div style={{ maxWidth: 980 }}>
      <h2>Réserve d'articles</h2>
      <p style={{ color: "#666", fontSize: 13, marginTop: 0 }}>Préparez vos articles en masse. Tant qu'ils sont ici, ils ne sont <strong>pas visibles</strong> dans l'application. Les photos sont compressées sur votre appareil puis stockées sur Supabase.</p>
      <div style={{ display: "flex", gap: 8, margin: "12px 0" }}>
        <button onClick={() => setOnglet("ajouter")} style={bouton(true, onglet === "ajouter", ORANGE)}>1. Ajouter des photos</button>
        <button onClick={() => setOnglet("reserve")} style={bouton(true, onglet === "reserve", ORANGE)}>2. Ma réserve</button>
      </div>

      {onglet === "ajouter" && (
        <div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end", marginBottom: 10 }}>
            <button onClick={() => entree.current?.click()} style={bouton(!envoiEnCours)} disabled={envoiEnCours}>Choisir des photos (jusqu'à {MAX_LOT})</button>
            <input ref={entree} type="file" accept="image/*" multiple onChange={choisir} style={{ display: "none" }} />
            <label style={{ fontSize: 12 }}>Prix pour toutes
              <input value={prixDefaut} onChange={(e) => setPrixDefaut(e.target.value)} inputMode="decimal" placeholder="ex. 15" style={{ ...champ, width: 100 }} />
            </label>
            <select value={devise} onChange={(e) => setDevise(e.target.value)} style={{ ...champ, width: 80 }}><option>USD</option><option>CDF</option></select>
            <button onClick={appliquerPrix} style={bouton(!!prixDefaut, false)}>Appliquer à toutes</button>
          </div>

          {msgAjout && <p style={{ color: msgAjout.includes("échou") || msgAjout.includes("Maximum") || msgAjout.includes("prix") ? "#B00" : "#080", fontSize: 13 }}>{msgAjout}</p>}
          {bilan.ok > 0 && <p style={{ fontSize: 12, color: "#555" }}>Compression : {ko(bilan.avant)} → {ko(bilan.apres)} pour {bilan.ok} photo(s) (−{Math.round(100 - (bilan.apres / bilan.avant) * 100)} %).</p>}

          {fichiers.length > 0 && (
            <>
              <div style={{ display: "flex", gap: 8, margin: "8px 0" }}>
                <button onClick={envoyer} disabled={envoiEnCours || !nbAttente} style={bouton(!envoiEnCours && !!nbAttente)}>{envoiEnCours ? "Envoi en cours…" : `Compresser et envoyer (${nbAttente})`}</button>
                {fichiers.some((f) => f.etat === "ok") && <button onClick={viderEnvoyes} style={bouton(true, false)}>Retirer les photos déjà envoyées</button>}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 8 }}>
                {fichiers.map((f) => (
                  <div key={f.cle} style={{ border: `1px solid ${f.etat === "ok" ? "#9C9" : f.etat === "echec" ? "#E99" : "#eee"}`, borderRadius: 8, padding: 6, background: "#fff" }}>
                    <img src={f.url} alt="" loading="lazy" style={{ width: "100%", height: 110, objectFit: "cover", borderRadius: 6 }} />
                    <input value={f.prix} onChange={(e) => majFichier(f.cle, { prix: e.target.value })} inputMode="decimal" placeholder={`Prix (${devise})`} disabled={f.etat === "ok" || envoiEnCours} style={{ ...champ, marginTop: 4 }} />
                    <div style={{ fontSize: 11, marginTop: 3, color: f.etat === "echec" ? "#B00" : f.etat === "ok" ? "#080" : "#777", display: "flex", justifyContent: "space-between" }}>
                      <span>{{ attente: ko(f.file.size), compression: "Compression…", envoi: "Envoi…", ok: "Envoyée ✓", echec: f.erreur || "Échec" }[f.etat]}</span>
                      {!envoiEnCours && f.etat !== "ok" && <button onClick={() => retirer(f.cle)} style={{ border: "none", background: "none", color: "#B00", cursor: "pointer", fontSize: 11 }}>Retirer</button>}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {onglet === "reserve" && (
        <div>
          <div style={{ display: "flex", gap: 8, marginBottom: 10, flexWrap: "wrap" }}>
            <button onClick={() => setVue("brouillon")} style={bouton(true, vue === "brouillon", "#555")}>Dans la réserve{vue === "assigne" ? ` (${autreTotal})` : ` (${liste.length})`}</button>
            <button onClick={() => setVue("assigne")} style={bouton(true, vue === "assigne", "#555")}>Déjà envoyés en boutique{vue === "brouillon" ? ` (${autreTotal})` : ` (${liste.length})`}</button>
          </div>
          {message && <p style={{ fontSize: 13, background: "#FFF8F2", padding: 8, borderRadius: 6 }}>{message}</p>}

          {vue === "brouillon" && (
            <div style={{ background: "#fff", border: "1px solid #eee", borderRadius: 10, padding: 12, marginBottom: 12, display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <select value={filtre} onChange={(e) => setFiltre(e.target.value)} style={{ ...champ, width: 190 }}>
                  <option value="tous">Tous</option><option value="sans_nom">Sans nom</option><option value="sans_desc">Sans description</option><option value="sans_stock">Sans stock</option><option value="prets">Prêts (nom + description + stock)</option>
                </select>
                <button onClick={() => setCoches(new Set(visibles.map((a) => a.id)))} style={bouton(true, false)}>Tout cocher ({visibles.length})</button>
                <button onClick={() => setCoches(new Set())} style={bouton(true, false, "#777")}>Décocher</button>
                <span style={{ fontSize: 12, color: "#666" }}>{choisis.length} coché(s)</span>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <button onClick={occupe === "ia" ? () => { arret.current = true; } : redigerIA} disabled={!!occupe && occupe !== "ia"} style={bouton(!occupe || occupe === "ia")}>{occupe === "ia" ? "Arrêter l'IA" : "✨ Rédiger nom + description (IA)"}</button>
                <label style={{ fontSize: 12 }}><input type="checkbox" checked={gardeNom} onChange={(e) => setGardeNom(e.target.checked)} /> Garder les noms que j'ai saisis</label>
              </div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <span style={{ fontSize: 12 }}>Stock aléatoire de</span>
                <input value={min} onChange={(e) => setMin(e.target.value)} inputMode="numeric" style={{ ...champ, width: 60 }} />
                <span style={{ fontSize: 12 }}>à</span>
                <input value={max} onChange={(e) => setMax(e.target.value)} inputMode="numeric" style={{ ...champ, width: 60 }} />
                <button onClick={stockAleatoire} disabled={!!occupe} style={bouton(!occupe, false)}>Appliquer {choisis.length ? "aux cochés" : "à tous les visibles"}</button>
              </div>
              <div style={{ borderTop: "1px solid #eee", paddingTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                <strong style={{ fontSize: 13 }}>Envoyer les articles cochés dans une boutique</strong>
                <input value={rechBoutique} onChange={(e) => setRechBoutique(e.target.value)} placeholder="Chercher une boutique…" style={champ} />
                <select value={boutiqueId} onChange={(e) => setBoutiqueId(e.target.value)} style={champ}>
                  <option value="">— Choisir la boutique —</option>
                  {boutiquesFiltrees.map((b) => <option key={b.id} value={b.id}>{b.nom}{b.quartier ? ` · ${b.quartier}` : ""}</option>)}
                </select>
                <label style={{ fontSize: 12 }}><input type="checkbox" checked={avecTailles} onChange={(e) => setAvecTailles(e.target.checked)} /> Ajouter les tailles / pointures dans la description</label>
                {avecTailles && <TaillesIA tailles={tailles} onTailles={(t) => { setTailles(t); sauverTailles(t); }} commentaire="" onCommentaire={() => {}} desactive={!!occupe} />}
                <div style={{ display: "flex", gap: 8 }}>
                  <button onClick={assigner} disabled={!!occupe || !choisis.length || !boutiqueId} style={bouton(!occupe && !!choisis.length && !!boutiqueId)}>Envoyer dans la boutique ({choisis.length})</button>
                  <button onClick={supprimer} disabled={!!occupe || !choisis.length} style={bouton(!!choisis.length && !occupe, false, "#B00")}>Supprimer ({choisis.length})</button>
                </div>
              </div>
            </div>
          )}

          {chargement && <p style={{ color: "#888" }}>Chargement…</p>}
          {!chargement && visibles.length === 0 && <p style={{ color: "#888" }}>Aucun article.</p>}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(230px, 1fr))", gap: 10 }}>
            {visibles.map((a) => (
              <div key={a.id} style={{ background: "#fff", border: `1px solid ${coches.has(a.id) ? ORANGE : "#eee"}`, borderRadius: 10, padding: 8 }}>
                <div style={{ position: "relative" }}>
                  <img src={a.thumb_url} alt="" loading="lazy" style={{ width: "100%", height: 150, objectFit: "cover", borderRadius: 8 }} />
                  {vue === "brouillon" && <input type="checkbox" checked={coches.has(a.id)} onChange={() => basculer(a.id)} style={{ position: "absolute", top: 8, left: 8, width: 20, height: 20 }} />}
                  {a.ia_fait && <span style={{ position: "absolute", top: 8, right: 8, background: "#fff", borderRadius: 10, fontSize: 10, padding: "2px 6px" }}>✨ IA</span>}
                </div>
                {vue === "assigne" ? (
                  <div style={{ fontSize: 12, marginTop: 6 }}><strong>{a.nom}</strong><br />{a.prix} {a.devise} · stock {a.stock ?? "—"}<br /><span style={{ color: "#080" }}>→ {a.boutiques?.nom || "boutique"}</span></div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 6 }}>
                    <input value={a.nom || ""} onChange={(e) => maj(a.id, { nom: e.target.value })} onBlur={(e) => sauver(a.id, { nom: e.target.value })} placeholder="Nom (ou laisser l'IA)" style={champ} />
                    <div style={{ display: "flex", gap: 4 }}>
                      <input value={a.prix ?? ""} onChange={(e) => maj(a.id, { prix: e.target.value })} onBlur={(e) => sauver(a.id, { prix: e.target.value })} inputMode="decimal" style={champ} placeholder="Prix" />
                      <input value={a.stock ?? ""} onChange={(e) => maj(a.id, { stock: e.target.value })} onBlur={(e) => sauver(a.id, { stock: e.target.value })} inputMode="numeric" style={champ} placeholder="Stock" />
                    </div>
                    <textarea value={a.description || ""} onChange={(e) => maj(a.id, { description: e.target.value })} onBlur={(e) => sauver(a.id, { description: e.target.value })} rows={3} placeholder="Description (ou laisser l'IA)" style={{ ...champ, resize: "vertical" }} />
                    <span style={{ fontSize: 10, color: "#999" }}>{a.devise}{a.poids_ko ? ` · ${a.poids_ko} Ko` : ""}{a.type_article ? ` · ${a.type_article}` : ""}</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
