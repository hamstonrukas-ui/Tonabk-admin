// Classer les articles BOUTIQUE PAR BOUTIQUE : on ouvre une boutique, on voit tous ses articles,
// on coche ceux à ranger puis on choisit la catégorie, la sous-catégorie et le type.
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { API_URL } from "../lib/api";

const PAR_PAGE = 60;

async function enTetes() {
  const { data: { session } } = await supabase.auth.getSession();
  return { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` };
}
async function fetchAvecDelai(url, options = {}, delaiMs = 20000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), delaiMs);
  try { return await fetch(url, { ...options, signal: c.signal }); } finally { clearTimeout(t); }
}

export default function ClassementBoutique() {
  const [categories, setCategories] = useState([]);
  const [rechercheB, setRechercheB] = useState("");
  const [qB, setQB] = useState("");
  const [boutiques, setBoutiques] = useState([]);
  const [boutique, setBoutique] = useState(null);

  const [filtre, setFiltre] = useState("tous"); // tous | a_ranger | ranges
  const [recherche, setRecherche] = useState("");
  const [q, setQ] = useState("");
  const [produits, setProduits] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState(() => new Set());

  const [categorieId, setCategorieId] = useState("");
  const [sousCategories, setSousCategories] = useState([]);
  const [racineId, setRacineId] = useState("");
  const [typeId, setTypeId] = useState("");

  const [chargement, setChargement] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");
  const [nouvelleCat, setNouvelleCat] = useState("");
  const [changementCat, setChangementCat] = useState(false);

  useEffect(() => { const t = setTimeout(() => setQB(rechercheB.trim()), 400); return () => clearTimeout(t); }, [rechercheB]);
  useEffect(() => { const t = setTimeout(() => setQ(recherche.trim()), 400); return () => clearTimeout(t); }, [recherche]);

  useEffect(() => {
    (async () => {
      try {
        const r = await fetchAvecDelai(`${API_URL}/api/categories`);
        const d = await r.json();
        if (r.ok && Array.isArray(d)) setCategories(d);
      } catch { /* la page reste utilisable */ }
    })();
  }, []);

  // Liste des boutiques (recherche par nom)
  useEffect(() => {
    (async () => {
      try {
        const r = await fetchAvecDelai(`${API_URL}/api/admin-classement/boutiques?q=${encodeURIComponent(qB)}`, { headers: await enTetes() });
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error || "Impossible de charger les boutiques");
        setBoutiques(d);
      } catch (e) { setErreur(e.message); }
    })();
  }, [qB]);

  // Sous-catégories de la catégorie de destination
  useEffect(() => {
    setSousCategories([]); setRacineId(""); setTypeId("");
    if (!categorieId) return;
    (async () => {
      try {
        const r = await fetchAvecDelai(`${API_URL}/api/sous-categories?categorie_id=${encodeURIComponent(categorieId)}`);
        const d = await r.json();
        if (r.ok && Array.isArray(d)) setSousCategories(d);
      } catch { /* ignore */ }
    })();
  }, [categorieId]);

  const choisirBoutique = (b) => {
    setBoutique(b); setCategorieId(b.categorie_id || ""); setNouvelleCat(b.categorie_id || ""); setFiltre("tous");
    setRecherche(""); setSelection(new Set()); setMessage(""); setErreur("");
  };

  const charger = useCallback(async (p = 1) => {
    if (!boutique) return;
    setChargement(true); setErreur("");
    try {
      const r = await fetchAvecDelai(`${API_URL}/api/admin-classement/boutique/${boutique.id}/produits?statut=${filtre}&page=${p}&limit=${PAR_PAGE}&q=${encodeURIComponent(q)}`, { headers: await enTetes() });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Impossible de charger les articles");
      setProduits((prev) => (p === 1 ? d.data : [...prev, ...d.data]));
      setTotal(d.total); setPage(p);
    } catch (e) {
      setErreur(e.name === "AbortError" ? "Le serveur met trop de temps à répondre." : e.message);
    } finally { setChargement(false); }
  }, [boutique, filtre, q]);

  useEffect(() => { setSelection(new Set()); setProduits([]); setTotal(0); charger(1); }, [charger]);

  const parId = useMemo(() => new Map(sousCategories.map((s) => [s.id, s])), [sousCategories]);
  const etiquette = (id) => {
    const n = parId.get(id);
    if (!n) return null;
    const parent = n.parent_id ? parId.get(n.parent_id) : null;
    return parent ? `${parent.nom} › ${n.nom}` : n.nom;
  };

  const racines = sousCategories.filter((s) => !s.parent_id);
  const types = sousCategories.filter((s) => racineId && s.parent_id === racineId);
  const cible = typeId || racineId;
  const nomCible = etiquette(cible) || "";

  const basculer = (id) => setSelection((prev) => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toutCocher = () => setSelection((prev) => (prev.size === produits.length ? new Set() : new Set(produits.map((p) => p.id))));

  const classer = async (sousCategorieId) => {
    if (selection.size === 0) return;
    setEnCours(true); setErreur(""); setMessage("");
    try {
      const r = await fetchAvecDelai(`${API_URL}/api/admin-classement/classer`, {
        method: "POST", headers: await enTetes(),
        body: JSON.stringify({ produit_ids: [...selection], sous_categorie_id: sousCategorieId }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || "Échec du classement");
      setMessage(sousCategorieId ? `${d.modifies} article(s) rangé(s) dans « ${nomCible} ».` : `${d.modifies} article(s) remis dans « À ranger ».`);
      setSelection(new Set());
      await charger(1);
    } catch (e) {
      setErreur(e.name === "AbortError" ? "Le serveur met trop de temps à répondre." : e.message);
    } finally { setEnCours(false); }
  };

  const changerCategorieBoutique = async () => {
    if (!nouvelleCat || nouvelleCat === boutique.categorie_id) return;
    if (!window.confirm(`Mettre la boutique « ${boutique.nom} » dans la catégorie « ${nomCat(nouvelleCat)} » ? Tous ses articles apparaîtront dans cette catégorie.`)) return;
    setChangementCat(true); setErreur(""); setMessage("");
    try {
      const r = await fetchAvecDelai(`${API_URL}/api/admin-classement/boutique/${boutique.id}/categorie`, {
        method: "PUT", headers: await enTetes(), body: JSON.stringify({ categorie_id: nouvelleCat }),
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(r.status === 404 ? "Route introuvable : redéployez le backend." : d.error || "Échec du changement");
      setBoutique((b) => ({ ...b, categorie_id: nouvelleCat }));
      setBoutiques((l) => l.map((x) => (x.id === boutique.id ? { ...x, categorie_id: nouvelleCat } : x)));
      setCategorieId(nouvelleCat);
      setMessage(`Boutique déplacée dans « ${d.categorie_nom || nomCat(nouvelleCat)} ». Ses articles s'affichent maintenant dans cette catégorie.`);
    } catch (e) {
      setErreur(e.name === "AbortError" ? "Le serveur met trop de temps à répondre." : e.message);
    } finally { setChangementCat(false); }
  };

  const chip = (actif) => `whitespace-nowrap text-sm font-semibold px-3.5 py-1.5 rounded-full border ${actif ? "bg-brand text-white border-brand" : "bg-white text-[#1B1B1B] border-gray-200"}`;
  const select = "border border-gray-200 rounded-md px-3 py-2 text-sm bg-white w-full sm:w-64";
  const nomCat = (id) => categories.find((c) => c.id === id)?.nom;

  // --- Étape 1 : choisir la boutique ---
  if (!boutique) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-gray-500">Choisissez la boutique dont vous voulez ranger les articles.</p>
        <input type="search" value={rechercheB} onChange={(e) => setRechercheB(e.target.value)} placeholder="Rechercher une boutique par son nom…" className="w-full sm:w-80 border border-gray-200 rounded-md px-3 py-2 text-sm bg-white" />
        {erreur && <p className="text-sm text-red-500">{erreur}</p>}
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {boutiques.map((b) => (
            <button key={b.id} onClick={() => choisirBoutique(b)} className="bg-white rounded-xl p-3 text-left shadow-sm">
              <p className="text-sm font-bold text-[#1B1B1B] truncate">{b.nom}</p>
              <p className="text-xs text-gray-500">{nomCat(b.categorie_id) || "Sans catégorie"} · {b.nb_articles} article(s)</p>
            </button>
          ))}
        </div>
        {boutiques.length === 0 && !erreur && <p className="text-sm text-gray-400">Aucune boutique trouvée.</p>}
      </div>
    );
  }

  // --- Étape 2 : ranger les articles de la boutique ---
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 flex-wrap">
        <button onClick={() => { setBoutique(null); setProduits([]); }} className="text-sm font-semibold text-brand">← Autre boutique</button>
        <h2 className="text-lg font-extrabold text-[#1B1B1B]">{boutique.nom}</h2>
        <span className="text-sm text-gray-500 ml-auto">{total} article(s)</span>
      </div>

      <div className="bg-white rounded-xl p-4 space-y-2">
        <p className="text-sm text-gray-500">
          Catégorie de la boutique : <strong className="text-[#1B1B1B]">{nomCat(boutique.categorie_id) || "aucune"}</strong>
          {" "}— c'est elle qui décide où ses articles apparaissent dans l'application.
        </p>
        <div className="flex flex-col sm:flex-row gap-2">
          <select value={nouvelleCat} onChange={(e) => setNouvelleCat(e.target.value)} className={select}>
            <option value="">Choisir la bonne catégorie…</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.nom}</option>)}
          </select>
          <button onClick={changerCategorieBoutique} disabled={changementCat || !nouvelleCat || nouvelleCat === boutique.categorie_id} className="bg-brand text-white text-sm font-semibold rounded-md px-4 py-2 disabled:opacity-40">
            {changementCat ? "..." : "Changer la catégorie de la boutique"}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        <button onClick={() => setFiltre("tous")} className={chip(filtre === "tous")}>Tous</button>
        <button onClick={() => setFiltre("a_ranger")} className={chip(filtre === "a_ranger")}>À ranger</button>
        <button onClick={() => setFiltre("ranges")} className={chip(filtre === "ranges")}>Déjà rangés</button>
      </div>

      <input type="search" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="Rechercher un article de cette boutique…" className="w-full sm:w-80 border border-gray-200 rounded-md px-3 py-2 text-sm bg-white" />

      <div className="bg-white rounded-xl p-4 space-y-3">
        <p className="text-sm text-gray-500">Ranger les articles cochés dans :</p>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <button key={c.id} onClick={() => setCategorieId(c.id)} className={chip(categorieId === c.id)}>{c.nom}</button>
          ))}
        </div>
        {racines.length === 0 ? (
          <p className="text-sm text-gray-400">Cette catégorie n'a pas encore de sous-catégories.</p>
        ) : (
          <div className="flex flex-col sm:flex-row gap-2">
            <select value={racineId} onChange={(e) => { setRacineId(e.target.value); setTypeId(""); }} className={select}>
              <option value="">Sous-catégorie…</option>
              {racines.map((r) => <option key={r.id} value={r.id}>{r.nom}</option>)}
            </select>
            {racineId && types.length > 0 && (
              <select value={typeId} onChange={(e) => setTypeId(e.target.value)} className={select}>
                <option value="">Type d'article (optionnel)…</option>
                {types.map((t) => <option key={t.id} value={t.id}>{t.nom}</option>)}
              </select>
            )}
          </div>
        )}
      </div>

      {message && <p className="text-sm text-green-600">{message}</p>}
      {erreur && <p className="text-sm text-red-500">{erreur}</p>}

      <div className="sticky top-0 z-10 bg-[#F3F3F3] py-2 flex flex-wrap items-center gap-3">
        <button onClick={toutCocher} className="text-sm font-semibold text-brand">
          {selection.size === produits.length && produits.length > 0 ? "Tout décocher" : "Tout cocher"}
        </button>
        <span className="text-sm text-gray-500">{selection.size} coché(s)</span>
        <button onClick={() => classer(cible)} disabled={enCours || selection.size === 0 || !cible} className="ml-auto bg-brand text-white text-sm font-semibold rounded-md px-4 py-2 disabled:opacity-40">
          {enCours ? "Classement..." : cible ? `Ranger dans ${nomCible}` : "Choisir une destination"}
        </button>
        {selection.size > 0 && (
          <button onClick={() => classer(null)} disabled={enCours} className="text-sm font-semibold text-red-500 disabled:opacity-40">Remettre dans « À ranger »</button>
        )}
      </div>

      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3">
        {produits.map((p) => {
          const coche = selection.has(p.id);
          const rang = p.sous_categorie_id ? etiquette(p.sous_categorie_id) : null;
          return (
            <button key={p.id} onClick={() => basculer(p.id)} className={`relative bg-white rounded-xl overflow-hidden shadow-sm text-left ${coche ? "ring-2 ring-brand" : ""}`}>
              {p.photo_thumb_url || p.photo_url ? (
                <img src={p.photo_thumb_url || p.photo_url} alt="" loading="lazy" className="w-full aspect-square object-cover" />
              ) : <div className="w-full aspect-square bg-gray-100" />}
              {coche && <span className="absolute top-1.5 right-1.5 bg-brand text-white rounded-full w-6 h-6 text-sm flex items-center justify-center">✓</span>}
              <div className="p-2">
                <p className="text-xs font-semibold text-[#1B1B1B] truncate">{p.nom}</p>
                <p className="text-xs font-bold text-[#1B1B1B]">{p.prix} {p.devise}</p>
                {p.sous_categorie_id
                  ? <p className="text-[11px] text-brand truncate">{rang || "Rangé"}</p>
                  : <p className="text-[11px] text-orange-500 truncate">À ranger</p>}
              </div>
            </button>
          );
        })}
      </div>

      {!chargement && produits.length === 0 && !erreur && <p className="text-center text-sm text-gray-400 py-10">Aucun article.</p>}
      {chargement && <p className="text-center text-sm text-gray-400 py-4">Chargement...</p>}
      {!chargement && produits.length < total && (
        <button onClick={() => charger(page + 1)} className="w-full sm:w-auto bg-white border border-gray-200 text-sm font-semibold rounded-md px-6 py-2.5">
          Charger plus ({total - produits.length} restants)
        </button>
      )}
    </div>
  );
}
