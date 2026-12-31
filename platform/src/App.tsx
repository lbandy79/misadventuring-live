/**
 * Platform shell — routes only. No reservation system.
 *
 * Canonical recap URL: /shows/:showId/recap
 * Backward-compat alias: /recap/:showId (kept so any QR codes / old links
 * still work — both render the same RecapPage component).
 *
 * /my-bears redirects to /my-characters (cutover alias — keep until old links die).
 * /notebook, /companion and /shows/:showId/notebook/:npcId redirect home —
 * the Misadventuring Notebook placeholder was removed Oct 2026 (git history
 * has NotebookPage / NotebookShowPage if it comes back).
 */

import { useState } from 'react';
import { Routes, Route, Link, Navigate, useLocation } from 'react-router-dom';
import { upsertAudienceProfile } from '../../src/lib/audience/audienceApi';
import { useAuth } from '@mtp/lib';
import LandingPage from './pages/LandingPage';
import ShowsIndexPage from './pages/ShowsIndexPage';
import ShowPage from './pages/ShowPage';
import AudiencePage from './pages/AudiencePage';
import AdminPage from './pages/AdminPage';
import NotFoundPage from './pages/NotFoundPage';
import RecapPage from './pages/RecapPage';
import MadLibsDisplayPage from './pages/MadLibsDisplayPage';
import NpcCreationPage from './pages/NpcCreationPage';
import ReturnPage from './pages/ReturnPage';
import MyCharactersPage from './pages/MyCharactersPage';
import HunterCreationPage from './pages/HunterCreationPage';
import HuntersPage from './pages/HuntersPage';
import KeeperPage from './pages/KeeperPage';
import MonsterWizardPage from './pages/MonsterWizardPage';
import MonsterStatPage from './pages/MonsterStatPage';
import MinionWizardPage from './pages/MinionWizardPage';
import MinionStatPage from './pages/MinionStatPage';
import BystanderWizardPage from './pages/BystanderWizardPage';
import BystanderStatPage from './pages/BystanderStatPage';
import LocationWizardPage from './pages/LocationWizardPage';
import LocationStatPage from './pages/LocationStatPage';
import AuthMenu from './components/AuthMenu';
import LiveMonsterAudiencePage from './pages/LiveMonsterAudiencePage';
import LiveMonsterDisplayPage from './pages/LiveMonsterDisplayPage';
import WriteInSpotlightPage from './pages/WriteInSpotlightPage';
import SbpLabsPage from './pages/labs/SbpLabsPage';
import SbpCharacterWizardPage from './pages/labs/SbpCharacterWizardPage';
import SbpCharacterSheetPage from './pages/labs/SbpCharacterSheetPage';
import JoinRedirectPage from './pages/JoinRedirectPage';
import CastingPage from './pages/CastingPage';
import { PhoneScreenPage } from './features/big-screen';
import { GmPage, GuestPage, PlayersPage } from './features/room';

export default function App() {
  const location = useLocation();
  // Live-monster routes (audience + projector), the room and the GM spotlight skip all marketing chrome.
  const isDisplay = /\/shows\/[^/]+\/display|\/live-monster(\/|$)|^\/admin\/spotlight\/?$|^\/room\//.test(location.pathname);
  const { isAdmin, isCast } = useAuth();

  return (
    <div className="platform-root">
      {!isDisplay && <header className="platform-header">
        <Link to="/" className="brand" aria-label="The Misadventuring Party home">
          <img
            src="/images/mtp-logo.png"
            alt=""
            className="brand-mark"
            width={40}
            height={40}
            decoding="async"
          />
          <span className="brand-wordmark">The Misadventuring Party</span>
        </Link>
        <nav>
          <Link to="/shows">Shows</Link>
          {(isCast || isAdmin) && (
            <Link to="/hunters" className="nav-hunters-link">The Party</Link>
          )}
          {(isCast || isAdmin) && (
            <Link to="/labs/sbp" className="nav-labs-link">Labs</Link>
          )}
          {isAdmin && (
            <Link to="/keeper" className="nav-keeper-link">Keeper</Link>
          )}
          {isAdmin && (
            <Link to="/admin" className="nav-admin-link">Admin</Link>
          )}
          <AuthMenu />
        </nav>
      </header>}
      {/* Display routes render directly in platform-root — no platform-main wrapper,
          so they're never constrained by max-width: 1080px or platform-main padding. */}
      {isDisplay ? (
        <Routes>
          <Route path="/shows/:showId/display" element={<MadLibsDisplayPage />} />
          <Route path="/live-monster/display" element={<LiveMonsterDisplayPage />} />
          <Route path="/live-monster" element={<LiveMonsterAudiencePage />} />
          <Route path="/admin/spotlight" element={<WriteInSpotlightPage />} />
          <Route path="/room/:showId" element={<GuestPage />} />
          <Route path="/room/:showId/players" element={<PlayersPage />} />
          <Route path="/room/:showId/gm" element={<GmPage />} />
        </Routes>
      ) : (
        <main className="platform-main">
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/shows" element={<ShowsIndexPage />} />
            {/* Public casting call: SBP West Marches crews (Google Form embed) */}
            <Route path="/casting" element={<CastingPage />} />
            <Route path="/shows/:showId" element={<ShowPage />} />
            <Route path="/shows/:showId/audience" element={<AudiencePage />} />
            {/* Canonical recap URL */}
            <Route path="/shows/:showId/recap" element={<RecapPage />} />
            {/* Backward-compat alias — keep for old QR codes and external links */}
            <Route path="/recap/:showId" element={<RecapPage />} />
            {/* Permanent QR target: forwards to the current show's phone page. */}
            <Route path="/join" element={<JoinRedirectPage />} />
            {/* The stream overlay and the venue QR still encode the Honey Heist
                join URL (May 2026). That show is over, so treat it as /join. */}
            <Route path="/shows/mad-libs-honey-heist/join" element={<Navigate to="/join" replace />} />
            {/* Phone mirror of the projector (Green Oaks): townies + rumors, live */}
            <Route path="/shows/:showId/screen" element={<PhoneScreenPage />} />
            {/* Audience NPC creation / join flow */}
            <Route path="/shows/:showId/join" element={<NpcCreationPage />} />
            {/* Cast hunter creation wizard */}
            <Route path="/shows/monster-of-the-week/create-hunter" element={<HunterCreationPage />} />
            {/* Cast character portfolio */}
            <Route path="/hunters" element={<HuntersPage />} />
            {/* Misadventuring Labs — SBP team-only sourcebook, cast-gated (docs/sbp/BRIEF.md) */}
            <Route path="/labs/sbp" element={<SbpLabsPage />} />
            <Route path="/labs/sbp/characters/new" element={<SbpCharacterWizardPage />} />
            <Route path="/labs/sbp/characters/:id/edit" element={<SbpCharacterWizardPage />} />
            <Route path="/labs/sbp/characters/:id" element={<SbpCharacterSheetPage />} />
            {/* Keeper's Compendium — GM world-building tool, admin-gated */}
            <Route path="/keeper" element={<KeeperPage />} />
            <Route path="/keeper/monsters/new" element={<MonsterWizardPage />} />
            <Route path="/keeper/monsters/:id" element={<MonsterStatPage />} />
            <Route path="/keeper/monsters/:id/edit" element={<MonsterWizardPage />} />
            <Route path="/keeper/minions/new" element={<MinionWizardPage />} />
            <Route path="/keeper/minions/:id" element={<MinionStatPage />} />
            <Route path="/keeper/minions/:id/edit" element={<MinionWizardPage />} />
            <Route path="/keeper/bystanders/new" element={<BystanderWizardPage />} />
            <Route path="/keeper/bystanders/:id" element={<BystanderStatPage />} />
            <Route path="/keeper/bystanders/:id/edit" element={<BystanderWizardPage />} />
            <Route path="/keeper/locations/new" element={<LocationWizardPage />} />
            <Route path="/keeper/locations/:id" element={<LocationStatPage />} />
            <Route path="/keeper/locations/:id/edit" element={<LocationWizardPage />} />
            {/* Notebook placeholder removed — old links go home */}
            <Route path="/shows/:showId/notebook/:npcId" element={<Navigate to="/" replace />} />
            <Route path="/notebook" element={<Navigate to="/" replace />} />
            {/* Audience return flow */}
            <Route path="/return" element={<ReturnPage />} />
            <Route path="/my-characters" element={<MyCharactersPage />} />
            {/* Cutover alias — /my-bears lived in old links, redirect silently */}
            <Route path="/my-bears" element={<Navigate to="/my-characters" replace />} />
            {/* Old nav link alias */}
            <Route path="/companion" element={<Navigate to="/" replace />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </main>
      )}
      {!isDisplay && <footer className="platform-footer">
        <div className="footer-brand">
          <img
            src="/images/mtp-logo.png"
            alt=""
            className="footer-mark"
            width={28}
            height={28}
            decoding="async"
          />
          <span>© {new Date().getFullYear()} The Misadventuring Party</span>
        </div>
        <NotifyForm />
        <Link to="/casting" className="footer-crew-link">
          Join the Crew: we're casting →
        </Link>
      </footer>}
    </div>
  );
}

// ─── Footer notify-me capture ─────────────────────────────────────────────────

function NotifyForm() {
  const [email, setEmail] = useState('');
  const [status, setStatus] = useState<'idle' | 'saving' | 'done' | 'error'>('idle');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || status === 'saving') return;
    setStatus('saving');
    try {
      await upsertAudienceProfile({ email: trimmed, optedInForUpdates: true });
      setStatus('done');
      setEmail('');
    } catch (err) {
      console.error('notify-me write failed:', err);
      setStatus('error');
    }
  }

  if (status === 'done') {
    return <p className="footer-notify-thanks">Got it. We'll holler before the next show.</p>;
  }

  return (
    <form className="footer-notify" onSubmit={handleSubmit} noValidate>
      <label htmlFor="footer-email" className="footer-notify-label">
        Get show updates
      </label>
      <div className="footer-notify-row">
        <input
          id="footer-email"
          type="email"
          className="footer-notify-input"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          maxLength={120}
          disabled={status === 'saving'}
          autoComplete="email"
        />
        <button
          type="submit"
          className="footer-notify-btn"
          disabled={!email.trim() || status === 'saving'}
        >
          {status === 'saving' ? '…' : 'Notify me'}
        </button>
      </div>
      {status === 'error' && (
        <p className="footer-notify-error">Something went sideways. Try again.</p>
      )}
    </form>
  );
}
