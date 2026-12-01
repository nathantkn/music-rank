import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { QueryClientProvider } from '@tanstack/react-query';
import './index.css'
import { queryClient } from './lib/queryClient.js';
import App from './App.jsx'
import Header from './components/Header.jsx';
import ConnectionGuard from './components/ConnectionGuard.jsx';
import { ToastProvider } from './components/Toast.jsx';
import { UnlockDialog, EditorOnly } from './components/EditorAccess.jsx';
import CyclesView from './views/CyclesView.jsx';
import NominateView from './views/NominateView.jsx';
import CyclesDetail from './views/CyclesDetail.jsx';
import EditNominations from './views/EditNominations.jsx';
import StatsPage from './views/StatsPage.jsx';
import ArtistsView from './views/ArtistsView.jsx';
import ArtistDetail from './views/ArtistDetail.jsx';
import WrappedView from './views/WrappedView.jsx';
import WrappedGallery from './views/WrappedGallery.jsx';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <ToastProvider>
          <ConnectionGuard>
            <Header />
            <Routes>
              <Route path="/" element={<App />} />
              <Route path="/cycles" element={<CyclesView />} />
              <Route path="/nominate" element={<EditorOnly><NominateView /></EditorOnly>} />
              <Route path="/cycles/:cycleId" element={<CyclesDetail />} />
              <Route path="/cycles/:cycleId/edit" element={<EditorOnly><EditNominations /></EditorOnly>} />
              <Route path="/artists" element={<ArtistsView />} />
              <Route path="/artists/:artistId" element={<ArtistDetail />} />
              <Route path="/stats" element={<StatsPage />} />
              <Route path="/wrapped" element={<WrappedGallery />} />
              <Route path="/wrapped/:year" element={<WrappedView />} />
            </Routes>
          </ConnectionGuard>
          {/* Outside the guard: a save waiting on this dialog must still be
              answered if the connection screen takes over the page. */}
          <UnlockDialog />
        </ToastProvider>
      </BrowserRouter>
    </QueryClientProvider>
  </React.StrictMode>
);



