import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import ProtectedRoute from '../routes/ProtectedRoute';
import AuthorDashboardPage from '../pages/AuthorDashboardPage';
import EditorDashboardPage from '../pages/EditorDashboardPage';
import EditContentPage from '../pages/EditContentPage';
import ContentDetailsPage from '../pages/ContentDetailsPage';
import * as authService from '../services/authService';
import * as contentService from '../services/contentService';
import * as editorService from '../services/editorService';
import { ROLES, TOKEN_STORAGE_KEY } from '../utils/constants';

vi.mock('../services/authService', () => ({
  registerAccount: vi.fn(),
  loginAccount: vi.fn(),
  logoutAccount: vi.fn(),
  fetchCurrentUser: vi.fn(),
}));

vi.mock('../services/contentService', () => ({
  createContent: vi.fn(),
  getMyContent: vi.fn(),
  getContentById: vi.fn(),
  updateContent: vi.fn(),
  deleteContent: vi.fn(),
  submitContent: vi.fn(),
}));

vi.mock('../services/editorService', () => ({
  getEditorSubmissions: vi.fn(),
  getEditorContent: vi.fn(),
  publishContent: vi.fn(),
  rejectContent: vi.fn(),
  getAuditLogs: vi.fn(),
  getWorkflowConfig: vi.fn(),
  updateWorkflowConfig: vi.fn(),
}));

function renderAppRoute(initialRoute) {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<div>Login Screen</div>} />

            <Route element={<ProtectedRoute allowedRoles={[ROLES.AUTHOR]} />}>
              <Route path="/author/dashboard" element={<AuthorDashboardPage />} />
              <Route path="/author/edit/:id" element={<EditContentPage />} />
              <Route path="/author/content" element={<div>My Content List</div>} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={[ROLES.EDITOR]} />}>
              <Route path="/editor/dashboard" element={<EditorDashboardPage />} />
              <Route path="/editor/submissions" element={<div>Submissions Queue</div>} />
            </Route>

            <Route element={<ProtectedRoute allowedRoles={[ROLES.AUTHOR, ROLES.EDITOR]} />}>
              <Route path="/content/:id" element={<ContentDetailsPage />} />
            </Route>
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('Frontend RBAC, Workflow & Published Immutability UI', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  test('ProtectedRoute redirects unauthenticated users to /login and blocks cross-role access', async () => {
    renderAppRoute('/author/dashboard');
    expect(await screen.findByText('Login Screen')).toBeInTheDocument();

    // AUTHOR attempting to visit /editor/dashboard is redirected to /author/dashboard
    localStorage.setItem(TOKEN_STORAGE_KEY, 'author-jwt');
    authService.fetchCurrentUser.mockResolvedValue({
      user: { id: 'a1', name: 'Alice', email: 'alice@example.com', role: 'AUTHOR' },
    });
    contentService.getMyContent.mockResolvedValue({
      items: [],
      counts: { total: 0, DRAFT: 0, SUBMITTED: 0, PUBLISHED: 0, REJECTED: 0 },
    });

    renderAppRoute('/editor/dashboard');
    expect(await screen.findByText(/welcome back, alice/i)).toBeInTheDocument();
  });

  test('AuthorDashboardPage renders dynamic database counts and items', async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, 'author-jwt');
    authService.fetchCurrentUser.mockResolvedValue({
      user: { id: 'a1', name: 'Alice', email: 'alice@example.com', role: 'AUTHOR' },
    });
    contentService.getMyContent.mockResolvedValue({
      counts: { total: 4, DRAFT: 1, SUBMITTED: 1, PUBLISHED: 1, REJECTED: 1 },
      items: [
        {
          _id: 'c1',
          title: 'Published Guide',
          body: 'This article is published and locked permanently.',
          status: 'PUBLISHED',
          updatedAt: '2026-12-10T10:00:00.000Z',
        },
        {
          _id: 'c2',
          title: 'Needs Work Draft',
          body: 'This draft was rejected by the editor.',
          status: 'REJECTED',
          rejectionReason: 'Add architecture diagram',
          updatedAt: '2026-12-10T09:00:00.000Z',
        },
      ],
    });

    renderAppRoute('/author/dashboard');

    expect(await screen.findByText('Published Guide')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText(/view read-only/i)).toBeInTheDocument();
    expect(screen.getByText(/reason: add architecture diagram/i)).toBeInTheDocument();
  });

  test('PUBLISHED content is strictly read-only in both ContentDetailsPage and EditContentPage', async () => {
    localStorage.setItem(TOKEN_STORAGE_KEY, 'author-jwt');
    authService.fetchCurrentUser.mockResolvedValue({
      user: { id: 'a1', name: 'Alice', email: 'alice@example.com', role: 'AUTHOR' },
    });
    contentService.getContentById.mockResolvedValue({
      content: {
        _id: 'pub1',
        contentNo: 'PUB-2026-000001',
        title: 'Immutable Production Release',
        body: 'Locked content body that cannot be changed.',
        status: 'PUBLISHED',
        author: { _id: 'a1', name: 'Alice' },
        publishedBy: { _id: 'e1', name: 'Chief Editor' },
        publishedAt: '2026-12-10T12:00:00.000Z',
        updatedAt: '2026-12-10T12:00:00.000Z',
        history: [
          {
            action: 'PUBLISHED',
            fromStatus: 'SUBMITTED',
            toStatus: 'PUBLISHED',
            performedBy: { name: 'Chief Editor', role: 'EDITOR' },
            remarks: 'Approved and locked as immutable',
            at: '2026-12-10T12:00:00.000Z',
          },
        ],
      },
    });

    renderAppRoute('/content/pub1');

    expect(
      await screen.findByText(/published & permanently locked \(read-only\)/i)
    ).toBeInTheDocument();
    expect(screen.getByText('PUB-2026-000001')).toBeInTheDocument();
    expect(screen.getByText('Workflow History')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /edit content/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /submit/i })).not.toBeInTheDocument();

    // Direct navigation to /author/edit/:id on a PUBLISHED item hides the form
    renderAppRoute('/author/edit/pub1');
    expect(await screen.findByRole('link', { name: /open read-only view/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /save changes/i })).not.toBeInTheDocument();
  });

  test('EditContentPage displays editor feedback on REJECTED content and allows resubmission', async () => {
    const user = userEvent.setup();
    localStorage.setItem(TOKEN_STORAGE_KEY, 'author-jwt');
    authService.fetchCurrentUser.mockResolvedValue({
      user: { id: 'a1', name: 'Alice', email: 'alice@example.com', role: 'AUTHOR' },
    });
    contentService.getContentById.mockResolvedValue({
      content: {
        _id: 'rej1',
        title: 'Draft Needs Revision',
        body: 'Original body text with enough characters.',
        status: 'REJECTED',
        rejectionReason: 'Expand the security section.',
      },
    });
    contentService.updateContent.mockResolvedValue({ content: { _id: 'rej1' } });
    contentService.submitContent.mockResolvedValue({ content: { _id: 'rej1', status: 'SUBMITTED' } });

    renderAppRoute('/author/edit/rej1');

    expect(await screen.findByText('Expand the security section.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /save & resubmit/i }));

    await waitFor(() => {
      expect(contentService.updateContent).toHaveBeenCalledWith('rej1', {
        title: 'Draft Needs Revision',
        body: 'Original body text with enough characters.',
      });
      expect(contentService.submitContent).toHaveBeenCalledWith('rej1');
    });
    expect(await screen.findByText('My Content List')).toBeInTheDocument();
  });

  test('EditorDashboardPage allows publishing and rejecting submitted items with validation', async () => {
    const user = userEvent.setup();
    localStorage.setItem(TOKEN_STORAGE_KEY, 'editor-jwt');
    authService.fetchCurrentUser.mockResolvedValue({
      user: { id: 'e1', name: 'Chief Editor', email: 'editor@example.com', role: 'EDITOR' },
    });
    editorService.getEditorContent.mockResolvedValue({
      counts: { totalSubmissions: 1, SUBMITTED: 1, PUBLISHED: 0, REJECTED: 0 },
      items: [
        {
          _id: 'sub1',
          title: 'Pending Review Article',
          body: 'Submitted article waiting for editorial review.',
          status: 'SUBMITTED',
          author: { name: 'Alice' },
          submittedAt: '2026-12-10T11:00:00.000Z',
        },
      ],
    });
    editorService.rejectContent.mockResolvedValue({ content: { _id: 'sub1', status: 'REJECTED' } });

    renderAppRoute('/editor/dashboard');

    expect(await screen.findByText('Pending Review Article')).toBeInTheDocument();

    // Open Reject modal and verify short reason validation
    await user.click(screen.getByRole('button', { name: /^reject$/i }));
    await user.click(screen.getByRole('button', { name: /confirm rejection/i }));
    expect(
      screen.getByText(/please enter a rejection reason of at least 3 characters/i)
    ).toBeInTheDocument();
    expect(editorService.rejectContent).not.toHaveBeenCalled();

    // Enter valid reason and confirm rejection
    await user.type(screen.getByLabelText(/rejection reason/i), 'Needs more benchmarks.');
    await user.click(screen.getByRole('button', { name: /confirm rejection/i }));

    await waitFor(() => {
      expect(editorService.rejectContent).toHaveBeenCalledWith('sub1', 'Needs more benchmarks.');
    });
  });
});
