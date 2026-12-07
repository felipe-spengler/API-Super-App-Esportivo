import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { PrivateRoute } from './components/PrivateRoute';
import { Login } from './pages/Login';
import { AdminLayout } from './layouts/AdminLayout';
import { Dashboard } from './pages/Dashboard';
import { Championships } from './pages/Championships';
import { ChampionshipForm } from './pages/Championships/ChampionshipForm';
import { AdminChampionshipDetails } from './pages/Championships/AdminChampionshipDetails';
import { AdminMatchManager } from './pages/Championships/AdminMatchManager';
import { AdminGroupManager } from './pages/Championships/AdminGroupManager';
import { AdminCategoryManager } from './pages/Championships/AdminCategoryManager';
import { AdminTeamChampionshipManager } from './pages/Championships/AdminTeamChampionshipManager';
import { AdminChampionshipAwards } from './pages/Championships/AdminChampionshipAwards';
import { AdminChampionshipTimes } from './pages/Championships/AdminChampionshipTimes';
import { GroupDraw } from './pages/Championships/GroupDraw';
import { Teams } from './pages/Teams';
import { TeamForm } from './pages/Teams/TeamForm';
import { TeamDetails } from './pages/Teams/TeamDetails';
import { Players } from './pages/Players';
import { PlayerForm } from './pages/Players/PlayerForm';
import { Reports } from './pages/Admin/Reports';
import { AuditLogs } from './pages/Admin/AuditLogs';
import { Settings } from './pages/Settings';
import { Matches } from './pages/Matches';
import { SumulaFutebol } from './pages/Matches/SumulaFutebol';
import { CreateRaceWizard } from './pages/Corridas/CreateRaceWizard';
import { RaceResults } from './pages/Corridas/RaceResults';
import { NewEventSelection } from './pages/EventWizard/NewEventSelection';
import { AdminProductManager } from './pages/Shop/AdminProductManager';
import { ArtEditor } from './pages/Admin/ArtEditor';
import { IndividualLayout } from './layouts/IndividualLayout';
import { IndividualChampionshipDetails } from './pages/Admin/Individual/IndividualChampionshipDetails';
import { IndividualAthleteManager } from './pages/Admin/Individual/IndividualAthleteManager';
import { IndividualResultManager } from './pages/Admin/Individual/IndividualResultManager';
import { IndividualArtManager } from './pages/Admin/Individual/IndividualArtManager';
import { IndividualArtEditor } from './pages/Admin/Individual/IndividualArtEditor';
import { IndividualCouponManager } from './pages/Admin/Individual/IndividualCouponManager';
import { IndividualCategoryManager } from './pages/Admin/Individual/IndividualCategoryManager';
import { IndividualManualResult } from './pages/Admin/Individual/IndividualManualResult';
import { IndividualProductSummary } from './pages/Admin/Individual/IndividualProductSummary';

const IS_IOS_APP = import.meta.env.VITE_IOS_APP === 'true';

// Módulos exclusivos do painel web (eliminados do bundle iOS em tempo de compilação)
const ClubList = !IS_IOS_APP ? lazy(() => import('./pages/SuperAdmin/ClubList').then(m => ({ default: m.ClubList }))) : null;
const ClubForm = !IS_IOS_APP ? lazy(() => import('./pages/SuperAdmin/ClubForm').then(m => ({ default: m.ClubForm }))) : null;
const SystemSettings = !IS_IOS_APP ? lazy(() => import('./pages/SuperAdmin/SystemSettings').then(m => ({ default: m.SystemSettings }))) : null;
const IaLaboratory = !IS_IOS_APP ? lazy(() => import('./pages/SuperAdmin/IaLaboratory').then(m => ({ default: m.IaLaboratory }))) : null;
const TemporaryAccess = !IS_IOS_APP ? lazy(() => import('./pages/Settings/TemporaryAccess').then(m => ({ default: m.TemporaryAccess }))) : null;
const IndividualPaymentManager = !IS_IOS_APP ? lazy(() => import('./pages/Admin/Individual/IndividualPaymentManager').then(m => ({ default: m.IndividualPaymentManager }))) : null;
const Shop = !IS_IOS_APP ? lazy(() => import('./pages/Public/Shop').then(m => ({ default: m.Shop }))) : null;

import { Explore } from './pages/Public/Explore';
import { ClubExplore } from './pages/Public/ClubExplore';
import { EventDetails } from './pages/Public/EventDetails';
import { EventMatches } from './pages/Public/EventMatches';
import { EventLeaderboard } from './pages/Public/EventLeaderboard';
import { EventStats } from './pages/Public/EventStats';
import { EventMVP } from './pages/Public/EventMVP';
import { EventParticipants } from './pages/Public/EventParticipants';
import { EventArts } from './pages/Public/EventArts';
import { EventAwards } from './pages/Public/EventAwards';
import { EventDefense } from './pages/Public/EventDefense';

import { PublicLayout } from './layouts/PublicLayout';
import { SumulaLayout } from './layouts/SumulaLayout';
import { PublicHome } from './pages/Public/Home';
import { ClubHome } from './pages/Public/ClubHome';
import { Agenda } from './pages/Public/Agenda';
import { RaceDetails } from './pages/Public/RaceDetails';
import { PublicRaceResults } from './pages/Public/PublicRaceResults';
import { RaceRegister } from './pages/Public/RaceRegister';
import { Register } from './pages/Register';
import { Profile } from './pages/Public/Profile';
import { MyTeams } from './pages/Public/MyTeams';
import { MyTeamForm } from './pages/Public/MyTeamForm';
import { MyTeamDetails } from './pages/Public/MyTeamDetails';
import { MyInscriptions } from './pages/Public/MyInscriptions';
import { MyOrders } from './pages/Public/MyOrders';
import { ChampionshipInscription } from './pages/Public/ChampionshipInscription';
import { SumulaVolei } from './pages/Matches/SumulaVolei';
import { SumulaFutsal } from './pages/Matches/SumulaFutsal';
import { SumulaBasqueteVoz } from './pages/Matches/SumulaBasqueteVoz';
import { SumulaHandebol } from './pages/Matches/SumulaHandebol';
import { SumulaBeachTennis } from './pages/Matches/SumulaBeachTennis';
import { SumulaTenis } from './pages/Matches/SumulaTenis';
import { SumulaFutebol7 } from './pages/Matches/SumulaFutebol7';
import { SumulaFutevolei } from './pages/Matches/SumulaFutevolei';
import { SumulaVoleiPraia } from './pages/Matches/SumulaVoleiPraia';
import { SumulaTenisMesa } from './pages/Matches/SumulaTenisMesa';
import { SumulaJiuJitsu } from './pages/Matches/SumulaJiuJitsu';
import { SumulaJudo } from './pages/Matches/SumulaJudo';
import { SumulaKarate } from './pages/Matches/SumulaKarate';
import { SumulaBoxe } from './pages/Matches/SumulaBoxe';
import { SumulaMuayThai } from './pages/Matches/SumulaMuayThai';
import { SumulaXadrez } from './pages/Matches/SumulaXadrez';
import { MatchPrintView } from './pages/Matches/MatchPrintView';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';
import { PrivacyPolicy } from './pages/Public/PrivacyPolicy';
import { DeletarConta } from './pages/Public/DeletarConta';
import { RaceCheckIn } from './pages/Admin/RaceCheckIn';

import { Toaster } from 'react-hot-toast';
import { ScrollToTop } from './components/ScrollToTop';

function App() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Toaster position="top-right" />
      <AuthProvider>
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center bg-slate-50"><div className="animate-spin rounded-full h-10 w-10 border-b-2 border-indigo-600"></div></div>}>
        <Routes>
          {/* ÁREA PÚBLICA (Visitante / Atleta) */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<PublicHome />} />
            <Route path="/explore" element={<Explore />} />
            <Route path="/club-home" element={<ClubHome />} />
            <Route path="/club-home/:slug" element={<ClubHome />} />
            <Route path="/club-home/:slug/explore" element={<ClubExplore />} />
            <Route path="/club-home/:slug/championships" element={<ClubExplore />} />
            <Route path="/agenda" element={<Agenda />} />
            <Route path="/club-home/:slug/agenda" element={<Agenda />} />
            {!IS_IOS_APP && Shop && <Route path="/shop" element={<Shop />} />}
            <Route path="/events/:id" element={<EventDetails />} />
            <Route path="/events/:id/matches" element={<EventMatches />} />
            <Route path="/events/:id/leaderboard" element={<EventLeaderboard />} />
            <Route path="/events/:id/brackets" element={<EventLeaderboard />} />
            <Route path="/events/:id/stats" element={<EventStats />} />
            <Route path="/events/:id/mvp" element={<EventMVP />} />
            <Route path="/events/:id/participants" element={<EventParticipants />} />
            <Route path="/events/:id/awards" element={<EventArts />} />
            <Route path="/events/:id/defense" element={<EventDefense />} />
            <Route path="/events/:id/tourney-awards" element={<EventAwards />} />
            <Route path="/events/:id/results" element={<PublicRaceResults />} />
            <Route path="/register" element={<Register />} />
            <Route path="/inscription/:id" element={<ChampionshipInscription />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/races/:id" element={<RaceDetails />} />
            <Route path="/races/:id/results" element={<PublicRaceResults />} />
            <Route path="/races/:id/register" element={<RaceRegister />} />
            <Route path="/public/race-register/:id" element={<RaceRegister />} />
            <Route path="/matches/:id/print" element={<MatchPrintView />} />
            <Route path="/privacy-policy" element={<PrivacyPolicy />} />
            <Route path="/deletar-conta" element={<DeletarConta />} />

            {/* Athlete Private Area */}
            <Route path="/profile/teams" element={<MyTeams />} />
            <Route path="/profile/teams/new" element={<MyTeamForm />} />
            <Route path="/profile/teams/:id" element={<MyTeamDetails />} />
            <Route path="/profile/inscriptions" element={<MyInscriptions />} />
            <Route path="/profile/orders" element={<MyOrders />} />
          </Route>

          <Route path="/login" element={<Login />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* ÁREA ADMINISTRATIVA (Protegida) */}
          <Route path="/admin" element={<PrivateRoute />}>
            <Route element={<AdminLayout />}>
              <Route index element={<Dashboard />} />
              <Route path="/admin/dashboard" element={<Navigate to="/admin" replace />} /> {/* Redirect legado */}

              <Route path="championships" element={<Championships />} />
              <Route path="championships/new" element={<ChampionshipForm />} />
              <Route path="championships/new/team-sports" element={<ChampionshipForm />} />
              <Route path="championships/new/time-teams" element={<ChampionshipForm />} />
              <Route path="championships/:id" element={<AdminChampionshipDetails />} />
              <Route path="championships/:id/edit" element={<ChampionshipForm />} />
              <Route path="championships/:id/categories" element={<AdminCategoryManager />} />
              <Route path="championships/:id/teams" element={<AdminTeamChampionshipManager />} />
              <Route path="championships/:id/matches" element={<AdminMatchManager />} />
              <Route path="championships/:id/groups" element={<AdminGroupManager />} />
              <Route path="championships/:id/awards" element={<AdminChampionshipAwards />} />
              <Route path="championships/:id/times" element={<AdminChampionshipTimes />} />
              <Route path="championships/:id/draw" element={<GroupDraw />} />
              <Route path="races/new" element={<CreateRaceWizard />} />
              <Route path="races/:id/results" element={<RaceResults />} />

              <Route path="teams" element={<Teams />} />
              <Route path="teams/:id" element={<TeamDetails />} />
              <Route path="teams/new" element={<TeamForm />} />
              <Route path="teams/:id/edit" element={<TeamForm />} />
              <Route path="players" element={<Players />} />
              <Route path="players/new" element={<PlayerForm />} />
              <Route path="players/:id/edit" element={<PlayerForm />} />
              <Route path="reports" element={<Reports />} />
              <Route path="audit-logs" element={<AuditLogs />} />
              <Route path="settings" element={<Settings />} />
              {!IS_IOS_APP && ClubList && <Route path="clubs-manage" element={<ClubList />} />}
              {!IS_IOS_APP && ClubForm && <Route path="clubs-manage/new" element={<ClubForm />} />}
              {!IS_IOS_APP && ClubForm && <Route path="clubs-manage/:id/edit" element={<ClubForm />} />}
              {!IS_IOS_APP && SystemSettings && <Route path="system-settings" element={<SystemSettings />} />}
              {!IS_IOS_APP && IaLaboratory && <Route path="ia-lab" element={<IaLaboratory />} />}
              <Route path="products" element={<AdminProductManager />} />
              {!IS_IOS_APP && TemporaryAccess && <Route path="temporary-access" element={<TemporaryAccess />} />}
              <Route path="art-editor" element={<ArtEditor />} />

              <Route path="matches" element={<Matches />} />
              <Route path="check-in/:id" element={<RaceCheckIn />} />
            </Route>

            {/* ÁREA ADMINISTRATIVA INDIVIDUAL (Esportes como Corrida) */}
            <Route path="/admin/individual" element={<PrivateRoute />}>
              <Route element={<IndividualLayout />}>
                <Route path="championships/:id" element={<IndividualChampionshipDetails />} />
                <Route path="championships/:id/athletes" element={<IndividualAthleteManager />} />
                <Route path="championships/:id/results" element={<IndividualResultManager />} />
                <Route path="championships/:id/arts" element={<IndividualArtManager />} />
                <Route path="championships/:id/arts/editor" element={<IndividualArtEditor />} />
                <Route path="championships/:id/results/manual" element={<IndividualManualResult />} />
                <Route path="championships/:id/coupons" element={<IndividualCouponManager />} />
                {!IS_IOS_APP && IndividualPaymentManager && <Route path="championships/:id/payments" element={<IndividualPaymentManager />} />}
                <Route path="championships/:id/categories" element={<IndividualCategoryManager />} />
                <Route path="championships/:id/products" element={<IndividualProductSummary />} />
              </Route>
            </Route>

            {/* Rotas Fullscreen do Admin (fora do layout) */}
            <Route element={<SumulaLayout />}>
              <Route path="matches/:id/sumula" element={<SumulaFutebol />} />
              <Route path="matches/:id/sumula-volei" element={<SumulaVolei />} />
              <Route path="matches/:id/sumula-futsal" element={<SumulaFutsal />} />
              <Route path="matches/:id/sumula-basquete" element={<SumulaBasqueteVoz />} />
              <Route path="matches/:id/sumula-basquete-voz" element={<SumulaBasqueteVoz />} />
              <Route path="matches/:id/sumula-handebol" element={<SumulaHandebol />} />
              <Route path="matches/:id/sumula-beach-tennis" element={<SumulaBeachTennis />} />
              <Route path="matches/:id/sumula-tenis" element={<SumulaTenis />} />
              <Route path="matches/:id/sumula-futebol7" element={<SumulaFutebol7 />} />
              <Route path="matches/:id/sumula-futebol-7" element={<SumulaFutebol7 />} />
              <Route path="matches/:id/sumula-futevolei" element={<SumulaFutevolei />} />
              <Route path="matches/:id/sumula-volei-praia" element={<SumulaVoleiPraia />} />
              <Route path="matches/:id/sumula-tenis-mesa" element={<SumulaTenisMesa />} />
              <Route path="matches/:id/sumula-jiu-jitsu" element={<SumulaJiuJitsu />} />
              <Route path="matches/:id/sumula-judo" element={<SumulaJudo />} />
              <Route path="matches/:id/sumula-karate" element={<SumulaKarate />} />
              <Route path="matches/:id/sumula-boxe" element={<SumulaBoxe />} />
              <Route path="matches/:id/sumula-muay-thai" element={<SumulaMuayThai />} />
              <Route path="matches/:id/sumula-xadrez" element={<SumulaXadrez />} />
            </Route>
            <Route path="matches/:id/sumula-print" element={<MatchPrintView />} />
          </Route>

          {/* Fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
