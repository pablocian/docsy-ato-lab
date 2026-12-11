import React, { useEffect, useState } from 'react';
import { Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { api } from './api.js';
import Layout from './components/Layout.jsx';
import LoginPage from './pages/LoginPage.jsx';
import ForgotPage from './pages/ForgotPage.jsx';
import ResetPage from './pages/ResetPage.jsx';
import VerifyPage from './pages/VerifyPage.jsx';
import ShareViewPage from './pages/ShareViewPage.jsx';
import WorkspacesPage from './pages/WorkspacesPage.jsx';
import WorkspacePage from './pages/WorkspacePage.jsx';
import DocPage from './pages/DocPage.jsx';
import PreviewPage from './pages/PreviewPage.jsx';
import SearchPage from './pages/SearchPage.jsx';
import TrashPage from './pages/TrashPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

export default function App() {
  const [user, setUser] = useState(undefined);
  const location = useLocation();

  useEffect(() => {
    api('/api/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => setUser(null));
  }, [location.pathname]);

  if (user === undefined) return <div className="loading"><span className="spinner" />Loading Docsy…</div>;

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" /> : <LoginPage onLogin={setUser} />} />
      <Route path="/forgot" element={<ForgotPage />} />
      <Route path="/reset" element={<ResetPage />} />
      <Route path="/verify" element={<VerifyPage />} />
      <Route path="/share/:token" element={<ShareViewPage />} />
      <Route path="/preview/*" element={user ? <PreviewPage /> : <Navigate to="/login" />} />
      <Route element={user ? <Layout user={user} onLogout={() => setUser(null)} /> : <Navigate to="/login" />}>
        <Route path="/" element={<WorkspacesPage />} />
        <Route path="/w/:id" element={<WorkspacePage />} />
        <Route path="/w/:id/docs/:docId" element={<DocPage />} />
        <Route path="/search" element={<SearchPage />} />
        <Route path="/trash" element={<TrashPage />} />
        <Route path="/settings" element={<SettingsPage user={user} />} />
      </Route>
      <Route path="*" element={<Navigate to="/" />} />
    </Routes>
  );
}