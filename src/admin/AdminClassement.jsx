// src/admin/AdminClassement.jsx — page « Classer les articles » (admin complet uniquement)
// Choisir une catégorie, cocher des articles, choisir une sous-catégorie (+ type) et les ranger.
// Les articles déjà rangés disparaissent de l'onglet « À ranger ».
import { useCallback, useEffect, useState } from "react";
import { supabase } from "../lib/supabaseClient";
import { API_URL } from "../lib/api";
import ClassementBoutique from "./ClassementBoutique";

const PAR_PAGE = 60;

async function enTetes() {
  const { data: { session } } = await supabase.auth.getSession();
  return { "Content-Type": "application/json", Authorization: `Bearer ${session?.access_token}` };
}

async function fetchAvecDelai(url, options = {}, delaiMs = 20000) {
  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), delaiMs);
  try {
    return await fetch(url, { ...options, signal: controleur.signal });
  } finally {
    clearTimeout(minuteur);
  }
}

function ClassementCategorie() {
  const [categories, setCategories] = useState([]);
  const [categorieId, setCategorieId] = useState(null);
  const [sousCategories, setSousCategories] = useState([]);

  const [mode, setMode] = useState("a_ranger"); // a_ranger | ranges
  const [produits, setProduits] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState(() => new Set());

  const [racineId, setRacineId] = useState("");
  const [typeId, setTypeId] = useState("");

  const [chargement, setChargement] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");

  // Recherche par nom d'article (envoyée au serveur après une courte pause de frappe)
  const [recherche, setRecherche] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(recherche.trim()), 400);
    return () => clearTimeout(t);
  }, [recherche]);

  // Modification des prix : valeurs en cours de saisie et état de chaque enregistrement
  const [edits, setEdits] = useState({}); // id -> { prix, devise }
  const [sauvegarde, setSauvegarde] = useState({}); // id -> "en_cours" | "ok" | message d'erreur

  // Articles en rupture : quantités en cours de saisie et état de chaque enregistrement
  const [editsStock, setEditsStock] = useState({}); // id -> quantité saisie
  const [sauvegardeStock, setSauvegardeStock] = useState({}); // id -> "en_cours" | message d'erreur
  const [stockAleatoireEnCours, setStockAleatoireEnCours] = useState(false);

  // --- Catégories (au démarrage) ---
  useEffect(() => {
    (async () => {
      try {
        const res = await fetchAvecDelai(`${API_URL}/api/categories`);
        const data = await res.json();
        if (!res.ok) throw new Error();
        setCategories(data);
        if (data.length > 0) setCategorieId(data[0].id);
      } catch {
        setErreur("Impossible de charger les catégories.");
      }
    })();
  }, []);

  // --- Sous-catégories de la catégorie choisie ---
  useEffect(() => {
    setSousCategories([]);
    setRacineId("");
    setTypeId("");
    if (!categorieId) return;
    (async () => {
      try {
        const res = await fetchAvecDelai(`${API_URL}/api/sous-categories?categorie_id=${encodeURIComponent(categorieId)}`);
        const data = await res.json();
        if (res.ok && Array.isArray(data)) setSousCategories(data);
      } catch {
        /* la page reste utilisable : on pourra juste afficher qu'il n'y en a pas */
      }
    })();
  }, [categorieId]);

  const racines = sousCategories.filter((s) => !s.parent_id);
  const types = sousCategories.filter((s) => racineId && s.parent_id === racineId);
  const cible = typeId || racineId; // le niveau le plus précis choisi
  const noeudCible = sousCategories.find((s) => s.id === cible) || null;
  const racineCible = sousCategories.find((s) => s.id === racineId) || null;
  const nomCible = noeudCible
    ? noeudCible.parent_id && racineCible
      ? `${racineCible.nom} › ${noeudCible.nom}`
      : noeudCible.nom
    : "";

  // --- Articles ---
  const charger = useCallback(
    async (p = 1) => {
      if (!categorieId) return;
      setChargement(true);
      setErreur("");
      try {
        const res = await fetchAvecDelai(
          `${API_URL}/api/admin-classement/produits?categorie_id=${encodeURIComponent(categorieId)}&statut=${mode === "prix" ? "ranges" : mode}&page=${p}&limit=${PAR_PAGE}&q=${encodeURIComponent(q)}`,
          { headers: await enTetes() }
        );
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Impossible de charger les articles");
        setProduits((prev) => (p === 1 ? data.data : [...prev, ...data.data]));
        setTotal(data.total);
        setPage(p);
      } catch (err) {
        setErreur(err.name === "AbortError" ? "Le serveur met trop de temps à répondre." : err.message);
      } finally {
        setChargement(false);
      }
    },
    [categorieId, mode, q]
  );

  // Changement de catégorie ou de mode : on repart de zéro
  useEffect(() => {
    setSelection(new Set());
    setMessage("");
    setProduits([]);
    setTotal(0);
    charger(1);
  }, [charger]);

  const basculer = (id) =>
    setSelection((prev) => {
      const suivant = new Set(prev);
      if (suivant.has(id)) suivant.delete(id);
      else suivant.add(id);
      return suivant;
    });

  const toutSelectionner = () =>
    setSelection((prev) => (prev.size === produits.length ? new Set() : new Set(produits.map((p) => p.id))));

  const classer = async (sousCategorieId) => {
    if (selection.size === 0) return;
    setEnCours(true);
    setErreur("");
    setMessage("");
    try {
      const res = await fetchAvecDelai(`${API_URL}/api/admin-classement/classer`, {
        method: "POST",
        headers: await enTetes(),
        body: JSON.stringify({ produit_ids: [...selection], sous_categorie_id: sousCategorieId }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Échec du classement");
      setMessage(
        sousCategorieId
          ? `${data.modifies} article(s) rangé(s) dans « ${nomCible} ».`
          : `${data.modifies} article(s) remis dans « À ranger ».`
      );
      setSelection(new Set());
      await charger(1);
    } catch (err) {
      setErreur(err.name === "AbortError" ? "Le serveur met trop de temps à répondre." : err.message);
    } finally {
      setEnCours(false);
    }
  };

  const enregistrerPrix = async (p) => {
    const e = edits[p.id] || {};
    const prix = Number(e.prix ?? p.prix);
    const devise = e.devise ?? p.devise ?? "USD";
    setSauvegarde((x) => ({ ...x, [p.id]: "en_cours" }));
    try {
      const res = await fetchAvecDelai(`${API_URL}/api/admin-classement/produits/${p.id}/prix`, {
        method: "PUT",
        headers: await enTetes(),
        body: JSON.stringify({ prix, devise }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Échec de l'enregistrement");
      setProduits((prev) => prev.map((x) => (x.id === p.id ? { ...x, prix: data.prix, devise: data.devise } : x)));
      setEdits((prev) => { const n = { ...prev }; delete n[p.id]; return n; });
      setSauvegarde((x) => ({ ...x, [p.id]: "ok" }));
      setTimeout(() => setSauvegarde((x) => { const n = { ...x }; delete n[p.id]; return n; }), 2500);
    } catch (err) {
      setSauvegarde((x) => ({ ...x, [p.id]: err.name === "AbortError" ? "Le serveur met trop de temps à répondre." : err.message }));
    }
  };

  // Remet une quantité sur un article en rupture : une fois > 0, il quitte la liste
  const enregistrerStock = async (p) => {
    const valeur = editsStock[p.id];
    const stock = Number(valeur);
    if (valeur === undefined || valeur === "" || !Number.isInteger(stock) || stock < 1) return;
    setSauvegardeStock((x) => ({ ...x, [p.id]: "en_cours" }));
    try {
      const res = await fetchAvecDelai(`${API_URL}/api/admin-classement/produits/${p.id}/stock`, {
        method: "PUT",
        headers: await enTetes(),
        body: JSON.stringify({ stock }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Échec de l'enregistrement");
      setProduits((prev) => prev.filter((x) => x.id !== p.id));
      setTotal((t) => Math.max(0, t - 1));
      setEditsStock((prev) => { const n = { ...prev }; delete n[p.id]; return n; });
      setSauvegardeStock((x) => { const n = { ...x }; delete n[p.id]; return n; });
    } catch (err) {
      setSauvegardeStock((x) => ({ ...x, [p.id]: err.name === "AbortError" ? "Le serveur met trop de temps à répondre." : err.message }));
    }
  };

  // Donne un stock au hasard (1 à 100) à tous les articles en rupture affichés
  const remplirAuHasard = async () => {
    if (produits.length === 0) return;
    if (!window.confirm(`Donner un stock aléatoire (1 à 100) aux ${produits.length} article(s) affichés ?`)) return;
    setStockAleatoireEnCours(true);
    setErreur("");
    setMessage("");
    try {
      const res = await fetchAvecDelai(`${API_URL}/api/admin-classement/stock-aleatoire`, {
        method: "POST",
        headers: await enTetes(),
        body: JSON.stringify({ produit_ids: produits.map((p) => p.id) }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Échec de la mise à jour");
      setMessage(`${data.modifies} article(s) remis en stock.`);
      await charger(1);
    } catch (err) {
      setErreur(err.name === "AbortError" ? "Le serveur met trop de temps à répondre." : err.message);
    } finally {
      setStockAleatoireEnCours(false);
    }
  };

  const chip = (actif) =>
    `whitespace-nowrap text-sm font-semibold px-3.5 py-1.5 rounded-full border ${
      actif ? "bg-brand text-white border-brand" : "bg-white text-[#1B1B1B] border-gray-200"
    }`;
  const select = "border border-gray-200 rounded-md px-3 py-2 text-sm bg-white w-full sm:w-64";

  return (
    <div className="max-w-6xl space-y-4">
      {/* Catégorie */}
      <div className="flex flex-wrap gap-2">
        {categories.map((c) => (
          <button key={c.id} onClick={() => setCategorieId(c.id)} className={chip(categorieId === c.id)}>
            {c.nom}
          </button>
        ))}
      </div>

      {/* À ranger / Déjà rangés */}
      <div className="flex items-center gap-2">
        <button onClick={() => setMode("a_ranger")} className={chip(mode === "a_ranger")}>À ranger</button>
        <button onClick={() => setMode("ranges")} className={chip(mode === "ranges")}>Déjà rangés</button>
        <button onClick={() => setMode("prix")} className={chip(mode === "prix")}>Modifier les prix</button>
        <button onClick={() => setMode("rupture")} className={chip(mode === "rupture")}>En rupture</button>
        <span className="text-sm text-gray-500 ml-auto">{total} article(s)</span>
      </div>

      <input
        type="search"
        value={recherche}
        onChange={(e) => setRecherche(e.target.value)}
        placeholder="Rechercher un article par son nom…"
        className="w-full sm:w-80 border border-gray-200 rounded-md px-3 py-2 text-sm bg-white"
      />

      {mode !== "prix" && mode !== "rupture" && (
      <div className="bg-white rounded-xl p-4 space-y-2">
        <p className="text-sm text-gray-500">Ranger les articles cochés dans :</p>
        {racines.length === 0 ? (
          <p className="text-sm text-gray-400">Cette catégorie n'a pas encore de sous-catégories.</p>
        ) : (
          <div className="flex flex-col sm:flex-row gap-2">
            <select
              value={racineId}
              onChange={(e) => { setRacineId(e.target.value); setTypeId(""); }}
              className={select}
            >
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
      )}

      {message && <p className="text-sm text-green-600">{message}</p>}
      {erreur && <p className="text-sm text-red-500">{erreur}</p>}

      {mode !== "prix" && mode !== "rupture" && (
        <>
      {/* Barre d'action */}
      <div className="sticky top-0 z-10 bg-[#F3F3F3] py-2 flex flex-wrap items-center gap-3">
        <button onClick={toutSelectionner} className="text-sm font-semibold text-brand">
          {selection.size === produits.length && produits.length > 0 ? "Tout décocher" : "Tout cocher"}
        </button>
        <span className="text-sm text-gray-500">{selection.size} coché(s)</span>
        <button
          onClick={() => classer(cible)}
          disabled={enCours || selection.size === 0 || !cible}
          className="ml-auto bg-brand text-white text-sm font-semibold rounded-md px-4 py-2 disabled:opacity-40"
        >
          {enCours ? "Classement..." : cible ? `Ranger dans ${nomCible}` : "Choisir une destination"}
        </button>
        {mode === "ranges" && selection.size > 0 && (
          <button
            onClick={() => classer(null)}
            disabled={enCours}
            className="text-sm font-semibold text-red-500 disabled:opacity-40"
          >
            Remettre dans « À ranger »
          </button>
        )}
      </div>

      {/* Articles */}
      <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3">
        {produits.map((p) => {
          const coche = selection.has(p.id);
          return (
            <button
              key={p.id}
              onClick={() => basculer(p.id)}
              className={`relative bg-white rounded-xl overflow-hidden shadow-sm text-left ${coche ? "ring-2 ring-brand" : ""}`}
            >
              {p.photo_thumb_url || p.photo_url ? (
                <img src={p.photo_thumb_url || p.photo_url} alt="" loading="lazy" className="w-full aspect-square object-cover" />
              ) : (
                <div className="w-full aspect-square bg-gray-100" />
              )}
              {coche && (
                <span className="absolute top-1.5 right-1.5 bg-brand text-white rounded-full w-6 h-6 text-sm flex items-center justify-center">
                  ✓
                </span>
              )}
              <div className="p-2">
                <p className="text-xs font-semibold text-[#1B1B1B] truncate">{p.nom}</p>
                <p className="text-[11px] text-gray-400 truncate">{p.boutiques?.nom}</p>
                <p className="text-xs font-bold text-[#1B1B1B]">{p.prix} {p.devise}</p>
                {mode === "ranges" && p.sous_categories?.nom && (
                  <p className="text-[11px] text-brand truncate">{p.sous_categories.nom}</p>
                )}
              </div>
            </button>
          );
        })}
      </div>
        </>
      )}

      {/* Articles en rupture : remettre une quantité */}
      {mode === "rupture" && (
        <div className="space-y-2">
          {produits.length > 0 && (
            <button
              onClick={remplirAuHasard}
              disabled={stockAleatoireEnCours}
              className="text-sm font-semibold text-brand disabled:opacity-40"
            >
              {stockAleatoireEnCours ? "Mise à jour..." : `Remplir au hasard (1 à 100) les ${produits.length} affichés`}
            </button>
          )}
          {produits.map((p) => {
            const valeur = editsStock[p.id] ?? "";
            const valide = valeur !== "" && Number.isInteger(Number(valeur)) && Number(valeur) >= 1;
            const etat = sauvegardeStock[p.id];
            return (
              <div key={p.id} className="bg-white rounded-xl p-3 flex flex-wrap items-center gap-3">
                {p.photo_thumb_url || p.photo_url ? (
                  <img src={p.photo_thumb_url || p.photo_url} alt="" loading="lazy" className="w-12 h-12 rounded-lg object-cover flex-shrink-0" />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-gray-100 flex-shrink-0" />
                )}
                <div className="min-w-0 flex-1 basis-40">
                  <p className="text-sm font-semibold text-[#1B1B1B] truncate">{p.nom}</p>
                  <p className="text-[11px] text-gray-400 truncate">
                    {p.boutiques?.nom}{p.sous_categories?.nom ? ` · ${p.sous_categories.nom}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number" inputMode="numeric" min="1" step="1" value={valeur} placeholder="Quantité"
                    onChange={(ev) => setEditsStock((x) => ({ ...x, [p.id]: ev.target.value }))}
                    onKeyDown={(ev) => { if (ev.key === "Enter") enregistrerStock(p); }}
                    className="border border-gray-200 rounded-md px-2 py-1.5 text-sm w-24"
                  />
                  <button
                    onClick={() => enregistrerStock(p)}
                    disabled={!valide || etat === "en_cours"}
                    className="bg-brand text-white text-sm font-semibold rounded-md px-3 py-1.5 disabled:opacity-40"
                  >
                    {etat === "en_cours" ? "..." : "Enregistrer"}
                  </button>
                </div>
                {etat && etat !== "en_cours" && <span className="text-xs text-red-500 basis-full">{etat}</span>}
              </div>
            );
          })}
        </div>
      )}

      {/* Modification des prix des articles rangés */}
      {mode === "prix" && (
        <div className="space-y-2">
          {produits.map((p) => {
            const e = edits[p.id] || {};
            const prixVal = e.prix ?? String(p.prix ?? "");
            const deviseVal = e.devise ?? p.devise ?? "USD";
            const modifie = Number(prixVal) !== Number(p.prix) || deviseVal !== (p.devise || "USD");
            const valide = prixVal !== "" && Number(prixVal) > 0;
            const etat = sauvegarde[p.id];
            return (
              <div key={p.id} className="bg-white rounded-xl p-3 flex flex-wrap items-center gap-3">
                {p.photo_thumb_url || p.photo_url ? (
                  <img src={p.photo_thumb_url || p.photo_url} alt="" loading="lazy" className="w-12 h-12 rounded-lg object-cover flex-shrink-0" />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-gray-100 flex-shrink-0" />
                )}
                <div className="min-w-0 flex-1 basis-40">
                  <p className="text-sm font-semibold text-[#1B1B1B] truncate">{p.nom}</p>
                  <p className="text-[11px] text-gray-400 truncate">
                    {p.boutiques?.nom}{p.sous_categories?.nom ? ` · ${p.sous_categories.nom}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number" inputMode="decimal" min="0" step="any" value={prixVal}
                    onChange={(ev) => setEdits((x) => ({ ...x, [p.id]: { ...x[p.id], prix: ev.target.value } }))}
                    className="border border-gray-200 rounded-md px-2 py-1.5 text-sm w-24"
                  />
                  <select
                    value={deviseVal}
                    onChange={(ev) => setEdits((x) => ({ ...x, [p.id]: { ...x[p.id], devise: ev.target.value } }))}
                    className="border border-gray-200 rounded-md px-2 py-1.5 text-sm bg-white"
                  >
                    <option value="USD">USD</option>
                    <option value="CDF">CDF</option>
                  </select>
                  <button
                    onClick={() => enregistrerPrix(p)}
                    disabled={!modifie || !valide || etat === "en_cours"}
                    className="bg-brand text-white text-sm font-semibold rounded-md px-3 py-1.5 disabled:opacity-40"
                  >
                    {etat === "en_cours" ? "..." : "Enregistrer"}
                  </button>
                </div>
                {etat === "ok" && <span className="text-xs text-green-600 basis-full">✓ Prix modifié</span>}
                {etat && etat !== "ok" && etat !== "en_cours" && <span className="text-xs text-red-500 basis-full">{etat}</span>}
              </div>
            );
          })}
        </div>
      )}

      {!chargement && produits.length === 0 && !erreur && (
        <p className="text-center text-sm text-gray-400 py-10">
          {mode === "a_ranger"
            ? "Tous les articles de cette catégorie sont rangés. 🎉"
            : mode === "rupture"
              ? "Aucun article en rupture dans cette catégorie. 🎉"
              : "Aucun article rangé pour le moment."}
        </p>
      )}
      {chargement && <p className="text-center text-sm text-gray-400 py-4">Chargement...</p>}
      {!chargement && produits.length < total && (
        <button
          onClick={() => charger(page + 1)}
          className="w-full sm:w-auto bg-white border border-gray-200 text-sm font-semibold rounded-md px-6 py-2.5"
        >
          Charger plus ({total - produits.length} restants)
        </button>
      )}
    </div>
  );
}

// Page « Classer les articles » : deux façons de ranger
export default function AdminClassement() {
  const [vue, setVue] = useState("boutique"); // boutique | categorie
  const onglet = (actif) =>
    `whitespace-nowrap text-sm font-semibold px-4 py-2 rounded-md ${actif ? "bg-brand text-white" : "bg-white text-[#1B1B1B] border border-gray-200"}`;
  return (
    <div className="max-w-6xl space-y-4">
      <h1 className="text-xl font-extrabold text-[#1B1B1B]">Classer les articles</h1>
      <div className="flex gap-2">
        <button onClick={() => setVue("boutique")} className={onglet(vue === "boutique")}>Par boutique</button>
        <button onClick={() => setVue("categorie")} className={onglet(vue === "categorie")}>Par catégorie</button>
      </div>
      {vue === "boutique" ? <ClassementBoutique /> : <ClassementCategorie />}
    </div>
  );
}
