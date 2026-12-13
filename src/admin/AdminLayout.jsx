import { Outlet, NavLink, useNavigate } from "react-router-dom";
import { useRole } from "./RoleContext";
import { supabase } from "../lib/supabaseClient";

export default function AdminLayout() {
  const complet = useRole() === "admin";
  const navigate = useNavigate();

  const deconnexion = async () => {
    await supabase.auth.signOut();
    navigate("/connexion");
  };

  return (
    <div style={{ display: "flex", minHeight: "100vh" }}>
      <aside style={{ width: 220, background: "#1B1B1B", color: "#fff", padding: 16, display: "flex", flexDirection: "column" }}>
        <h2 style={{ color: "#F5720C", marginBottom: complet ? 20 : 4 }}>TonaBk Admin</h2>
        {!complet && <p style={{ fontSize: 11, color: "#aaa", marginBottom: 16 }}>Espace employé</p>}
        <nav style={{ display: "flex", flexDirection: "column", gap: 10, flex: 1 }}>
          {complet && <NavLink to="/" end>Vue d'ensemble</NavLink>}
          {complet && <NavLink to="/statistiques">Statistiques</NavLink>}
          {complet && <NavLink to="/boutiques">Boutiques à valider</NavLink>}
          <NavLink to="/toutes-boutiques">{complet ? "Toutes les boutiques" : "Boutiques"}</NavLink>
          {complet && <NavLink to="/import-ia">Import IA</NavLink>}
          {complet && <NavLink to="/ameliorer-ia">Améliorer avec l'IA</NavLink>}
          {complet && <NavLink to="/photos-cassees">Photos cassées</NavLink>}
          {complet && <NavLink to="/classement">Classer les articles</NavLink>}
          <NavLink to="/reperes">Repères</NavLink>
          {complet && <NavLink to="/requetes">Requêtes</NavLink>}
          {complet && <NavLink to="/maisons">Maisons</NavLink>}
          {complet && <NavLink to="/parrainages">Parrainages</NavLink>}
          {complet && <NavLink to="/personnel">Personnel</NavLink>}
          <NavLink to="/tableau-personnel">Tableau du personnel</NavLink>
          {complet && <NavLink to="/missions">Missions</NavLink>}
          {!complet && <NavLink to="/mes-missions">Mes missions</NavLink>}
          <NavLink to="/soldes">Soldes</NavLink>
          <NavLink to="/nouveautes">Mali mupya</NavLink>
          {complet && <NavLink to="/mali-auto">Mali mupya auto</NavLink>}
          {complet && <NavLink to="/soldes-auto">Soldes auto</NavLink>}
          {complet && <NavLink to="/kisakoshi-auto">Kisakoshi auto</NavLink>}
          {complet && <NavLink to="/prix-gros">Prix en gros</NavLink>}
          {complet && <NavLink to="/reductions">Réduire des prix</NavLink>}
          <NavLink to="/styles">Styles</NavLink>
          {complet && <NavLink to="/colis">Colis à expédier</NavLink>}
          <NavLink to="/liens">Liens à partager</NavLink>
          <NavLink to="/guide-vocal">Guide vocal</NavLink>
          <NavLink to="/aide-videos">Vidéos d'aide</NavLink>
          {complet && <NavLink to="/kisakoshi">Kisakoshi</NavLink>}
          {complet && <NavLink to="/recuperation">Récupération</NavLink>}
          {complet && <NavLink to="/notifications">Notifications</NavLink>}
          {complet && <NavLink to="/reserve">Réserve d'articles</NavLink>}
          <NavLink to="/tona-ia">Tona IA</NavLink>
          <NavLink to="/livraisons">{complet ? "Livraisons" : "Mes livraisons"}</NavLink>
          <NavLink to="/presence">{complet ? "Présence" : "Présence et historique"}</NavLink>
        </nav>
        <button
          onClick={deconnexion}
          style={{ background: "none", border: "1px solid #444", color: "#ccc", borderRadius: 6, padding: "10px 0", marginTop: 16, cursor: "pointer" }}
        >
          Déconnexion
        </button>
      </aside>
      <main style={{ flex: 1, padding: 24, background: "#F3F3F3" }}>
        <Outlet />
      </main>
    </div>
  );
}
