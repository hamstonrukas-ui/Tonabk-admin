import { BrowserRouter, Routes, Route } from "react-router-dom";
import AdminLayout from "./admin/AdminLayout";
import AdminDashboard from "./admin/AdminDashboard";
import AdminBoutiques from "./admin/AdminBoutiques";
import AdminToutesBoutiques from "./admin/AdminToutesBoutiques";
import AdminGererProduits from "./admin/AdminGererProduits";
import AdminRequetes from "./admin/AdminRequetes";
import AdminMaisons from "./admin/AdminMaisons";
import AdminParrainages from "./admin/AdminParrainages";
import AdminPersonnel from "./admin/AdminPersonnel";
import AdminSuiviPersonnel from "./admin/AdminSuiviPersonnel";
import AdminSoldes from "./admin/AdminSoldes";
import AdminPresence from "./admin/AdminPresence";
import AdminRecuperationBoutique from "./admin/AdminRecuperationBoutique";
import AdminClassement from "./admin/AdminClassement";
import AdminLivraisons from "./admin/AdminLivraisons";
import AdminNotifications from "./admin/AdminNotifications";
import AdminTonaIA from "./admin/AdminTonaIA";
import AdminKisakoshiAuto from "./admin/AdminKisakoshiAuto";
import AdminPrixGros from "./admin/AdminPrixGros";
import AdminReductions from "./admin/AdminReductions";
import AdminStyles from "./admin/AdminStyles";
import AdminAideVideos from "./admin/AdminAideVideos";
import AdminReserve from "./admin/AdminReserve";
import AdminMaliAuto from "./admin/AdminMaliAuto";
import AdminSoldesAuto from "./admin/AdminSoldesAuto";
import AdminMissions from "./admin/AdminMissions";
import AdminNouveautes from "./admin/AdminNouveautes";
import AdminLiens from "./admin/AdminLiens";
import AdminColis from "./admin/AdminColis";
import AdminTableauPersonnel from "./admin/AdminTableauPersonnel";
import AdminGuideVocal from "./admin/AdminGuideVocal";
import AdminAnalytics from "./admin/AdminAnalytics";
import AdminReperes from "./admin/AdminReperes";
import AdminKisakoshi from "./admin/AdminKisakoshi";
import AdminImportIA from "./admin/AdminImportIA";
import AdminAmeliorerIA from "./admin/AdminAmeliorerIA";
import AdminPhotosCassees from "./admin/AdminPhotosCassees";
import AdminMesMissions from "./admin/AdminMesMissions";
import AdminLogin from "./admin/AdminLogin";
import DefinirMotDePasse from "./admin/DefinirMotDePasse";
import RequireAdmin from "./admin/RequireAdmin";
import { SeulementAdmin } from "./admin/RoleContext";

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/connexion" element={<AdminLogin />} />
        <Route path="/definir-mot-de-passe/:token" element={<DefinirMotDePasse />} />
        <Route
          path="/"
          element={
            <RequireAdmin>
              <AdminLayout />
            </RequireAdmin>
          }
        >
          <Route index element={<SeulementAdmin><AdminDashboard /></SeulementAdmin>} />
          <Route path="boutiques" element={<SeulementAdmin><AdminBoutiques /></SeulementAdmin>} />
          <Route path="toutes-boutiques" element={<AdminToutesBoutiques />} />
          <Route path="boutiques/:id/produits" element={<AdminGererProduits />} />
          <Route path="classement" element={<SeulementAdmin><AdminClassement /></SeulementAdmin>} />
          <Route path="requetes" element={<SeulementAdmin><AdminRequetes /></SeulementAdmin>} />
          <Route path="maisons" element={<SeulementAdmin><AdminMaisons /></SeulementAdmin>} />
          <Route path="parrainages" element={<SeulementAdmin><AdminParrainages /></SeulementAdmin>} />
          <Route path="personnel" element={<SeulementAdmin><AdminPersonnel /></SeulementAdmin>} />
          <Route path="personnel/:id" element={<SeulementAdmin><AdminSuiviPersonnel /></SeulementAdmin>} />
          <Route path="soldes" element={<AdminSoldes />} />
          <Route path="presence" element={<AdminPresence />} />
          <Route path="missions" element={<SeulementAdmin><AdminMissions /></SeulementAdmin>} />
          <Route path="nouveautes" element={<AdminNouveautes />} />
          <Route path="liens" element={<AdminLiens />} />
          <Route path="tableau-personnel" element={<AdminTableauPersonnel />} />
          <Route path="colis" element={<SeulementAdmin><AdminColis /></SeulementAdmin>} />
          <Route path="guide-vocal" element={<AdminGuideVocal />} />
          <Route path="reperes" element={<AdminReperes />} />
          <Route path="photos-cassees" element={<SeulementAdmin><AdminPhotosCassees /></SeulementAdmin>} />
          <Route path="import-ia" element={<SeulementAdmin><AdminImportIA /></SeulementAdmin>} />
          <Route path="ameliorer-ia" element={<SeulementAdmin><AdminAmeliorerIA /></SeulementAdmin>} />
          <Route path="kisakoshi" element={<SeulementAdmin><AdminKisakoshi /></SeulementAdmin>} />
          <Route path="statistiques" element={<SeulementAdmin><AdminAnalytics /></SeulementAdmin>} />
          <Route path="mes-missions" element={<AdminMesMissions />} />
          <Route path="mali-auto" element={<SeulementAdmin><AdminMaliAuto /></SeulementAdmin>} />
          <Route path="soldes-auto" element={<SeulementAdmin><AdminSoldesAuto /></SeulementAdmin>} />
          <Route path="kisakoshi-auto" element={<SeulementAdmin><AdminKisakoshiAuto /></SeulementAdmin>} />
          <Route path="prix-gros" element={<SeulementAdmin><AdminPrixGros /></SeulementAdmin>} />
          <Route path="reductions" element={<SeulementAdmin><AdminReductions /></SeulementAdmin>} />
          <Route path="styles" element={<AdminStyles />} />
          <Route path="aide-videos" element={<AdminAideVideos />} />
          <Route path="reserve" element={<SeulementAdmin><AdminReserve /></SeulementAdmin>} />
          <Route path="tona-ia" element={<AdminTonaIA />} />
          <Route path="livraisons" element={<AdminLivraisons />} />
          <Route path="notifications" element={<SeulementAdmin><AdminNotifications /></SeulementAdmin>} />
          <Route path="recuperation" element={<SeulementAdmin><AdminRecuperationBoutique /></SeulementAdmin>} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
