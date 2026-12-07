import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ToastProvider } from './context/ToastContext';
import DashboardLayout from './layouts/DashboardLayout';
import ProtectedRoute from './routes/ProtectedRoute';
import RoleRedirect from './routes/RoleRedirect';
import { ROLES } from './utils/constants';

import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import AuthorDashboardPage from './pages/AuthorDashboardPage';
import CreateContentPage from './pages/CreateContentPage';
import EditContentPage from './pages/EditContentPage';
import MyContentPage from './pages/MyContentPage';
import ContentDetailsPage from './pages/ContentDetailsPage';
import EditorDashboardPage from './pages/EditorDashboardPage';
import SubmissionReviewPage from './pages/SubmissionReviewPage';
import PublishedContentPage from './pages/PublishedContentPage';
import RejectedContentPage from './pages/RejectedContentPage';
import AuditLogsPage from './pages/AuditLogsPage';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/" element={<RoleRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />

            {/* Author Routes */}
            <Route element={<ProtectedRoute allowedRoles={[ROLES.AUTHOR]} />}>
              <Route element={<DashboardLayout />}>
                <Route path="/author/dashboard" element={<AuthorDashboardPage />} />
                <Route path="/author/create" element={<CreateContentPage />} />
                <Route path="/author/edit/:id" element={<EditContentPage />} />
                <Route path="/author/content" element={<MyContentPage />} />
              </Route>
            </Route>

            {/* Editor Routes */}
            <Route element={<ProtectedRoute allowedRoles={[ROLES.EDITOR]} />}>
              <Route element={<DashboardLayout />}>
                <Route path="/editor/dashboard" element={<EditorDashboardPage />} />
                <Route path="/editor/submissions" element={<SubmissionReviewPage />} />
                <Route path="/editor/review/:id" element={<SubmissionReviewPage />} />
                <Route path="/editor/published" element={<PublishedContentPage />} />
                <Route path="/editor/rejected" element={<RejectedContentPage />} />
                <Route path="/editor/audit-logs" element={<AuditLogsPage />} />
              </Route>
            </Route>

            {/* Shared Authenticated Content Details */}
            <Route element={<ProtectedRoute allowedRoles={[ROLES.AUTHOR, ROLES.EDITOR]} />}>
              <Route element={<DashboardLayout />}>
                <Route path="/content/:id" element={<ContentDetailsPage />} />
              </Route>
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
