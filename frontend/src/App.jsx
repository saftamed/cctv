import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Sidebar from './components/Sidebar';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import CameraView from './pages/CameraView';
import Playback from './pages/Playback';
import TimelinePage from './pages/TimelinePage';
import Cameras from './pages/Cameras';
import Logs from './pages/Logs';
import MotionDetection from './pages/MotionDetection';
import Users from './pages/Users';
import Services from './pages/Services';
import Settings from './pages/Settings';

function AppLayout({ children }) {
  return (
    <div className="app-layout">
      <Sidebar />
      <main className="main-content">{children}</main>
    </div>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public */}
          <Route path="/login" element={<Login />} />

          {/* Viewer + Admin */}
          <Route path="/" element={
            <ProtectedRoute>
              <AppLayout><Dashboard /></AppLayout>
            </ProtectedRoute>
          } />
          <Route path="/camera/:id" element={
            <ProtectedRoute>
              <AppLayout><CameraView /></AppLayout>
            </ProtectedRoute>
          } />

          {/* Admin only */}
          <Route path="/playback" element={
            <ProtectedRoute adminOnly>
              <AppLayout><Playback /></AppLayout>
            </ProtectedRoute>
          } />
          <Route path="/playback/:id" element={
            <ProtectedRoute adminOnly>
              <AppLayout><Playback /></AppLayout>
            </ProtectedRoute>
          } />
          <Route path="/timeline" element={
            <ProtectedRoute adminOnly>
              <AppLayout><TimelinePage /></AppLayout>
            </ProtectedRoute>
          } />
          <Route path="/motion" element={
            <ProtectedRoute adminOnly>
              <AppLayout><MotionDetection /></AppLayout>
            </ProtectedRoute>
          } />
          <Route path="/cameras" element={
            <ProtectedRoute adminOnly>
              <AppLayout><Cameras /></AppLayout>
            </ProtectedRoute>
          } />
          <Route path="/logs" element={
            <ProtectedRoute adminOnly>
              <AppLayout><Logs /></AppLayout>
            </ProtectedRoute>
          } />
          <Route path="/users" element={
            <ProtectedRoute adminOnly>
              <AppLayout><Users /></AppLayout>
            </ProtectedRoute>
          } />
          <Route path="/services" element={
            <ProtectedRoute adminOnly>
              <AppLayout><Services /></AppLayout>
            </ProtectedRoute>
          } />

          <Route path="/settings" element={
            <ProtectedRoute adminOnly>
              <AppLayout><Settings /></AppLayout>
            </ProtectedRoute>
          } />

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
