import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { AuthProvider } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';
import * as authService from '../services/authService';
import { TOKEN_STORAGE_KEY } from '../utils/constants';

vi.mock('../services/authService', () => ({
  registerAccount: vi.fn(),
  loginAccount: vi.fn(),
  logoutAccount: vi.fn(),
  fetchCurrentUser: vi.fn(),
}));

function renderWithAuth(initialRoute) {
  return render(
    <MemoryRouter initialEntries={[initialRoute]}>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/author/dashboard" element={<div>Author Dashboard Destination</div>} />
            <Route path="/editor/dashboard" element={<div>Editor Dashboard Destination</div>} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('Frontend Authentication Flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
  });

  test('LoginPage validates empty fields and redirects AUTHOR upon valid login', async () => {
    const user = userEvent.setup();
    authService.loginAccount.mockResolvedValue({
      token: 'jwt-author-token',
      user: { id: 'u1', name: 'Alice Author', email: 'alice@example.com', role: 'AUTHOR' },
    });

    renderWithAuth('/login');

    // Submit empty form -> validation error without calling API
    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(screen.getByText(/please enter both email and password/i)).toBeInTheDocument();
    expect(authService.loginAccount).not.toHaveBeenCalled();

    // Fill valid credentials and sign in
    await user.type(screen.getByLabelText(/email address/i), 'alice@example.com');
    await user.type(screen.getByLabelText(/password/i), 'Password@123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText('Author Dashboard Destination')).toBeInTheDocument();
    });
    expect(localStorage.getItem(TOKEN_STORAGE_KEY)).toBe('jwt-author-token');
  });

  test('LoginPage redirects EDITOR to /editor/dashboard and shows backend error on failure', async () => {
    const user = userEvent.setup();
    authService.loginAccount.mockRejectedValueOnce({
      response: { data: { message: 'Invalid email or password.' } },
    });

    renderWithAuth('/login');

    await user.type(screen.getByLabelText(/email address/i), 'editor@example.com');
    await user.type(screen.getByLabelText(/password/i), 'wrong');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    expect(await screen.findAllByText('Invalid email or password.')).not.toHaveLength(0);

    authService.loginAccount.mockResolvedValueOnce({
      token: 'jwt-editor-token',
      user: { id: 'u2', name: 'Ed Editor', email: 'editor@example.com', role: 'EDITOR' },
    });

    await user.clear(screen.getByLabelText(/password/i));
    await user.type(screen.getByLabelText(/password/i), 'Editor@123');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(screen.getByText('Editor Dashboard Destination')).toBeInTheDocument();
    });
  });

  test('RegisterPage reveals Editor invite code field only for EDITOR and enforces it', async () => {
    const user = userEvent.setup();
    authService.registerAccount.mockResolvedValue({
      token: 'jwt-new-editor',
      user: { id: 'u3', name: 'New Editor', email: 'newed@example.com', role: 'EDITOR' },
    });

    renderWithAuth('/register');

    expect(screen.queryByLabelText(/editor invitation code/i)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^editor$/i }));
    expect(screen.getByLabelText(/editor invitation code/i)).toBeInTheDocument();

    await user.type(screen.getByLabelText(/full name/i), 'New Editor');
    await user.type(screen.getByLabelText(/email address/i), 'newed@example.com');
    await user.type(screen.getByLabelText(/^password$/i), 'Secret123');

    // Missing invite code triggers client validation
    await user.click(screen.getByRole('button', { name: /register as editor/i }));
    expect(
      screen.getByText(/editor invitation code is required to register as an editor/i)
    ).toBeInTheDocument();
    expect(authService.registerAccount).not.toHaveBeenCalled();

    // Provide invite code and submit
    await user.type(screen.getByLabelText(/editor invitation code/i), 'FSD28-EDITOR-INVITE');
    await user.click(screen.getByRole('button', { name: /register as editor/i }));

    await waitFor(() => {
      expect(authService.registerAccount).toHaveBeenCalledWith({
        name: 'New Editor',
        email: 'newed@example.com',
        password: 'Secret123',
        role: 'EDITOR',
        editorInviteCode: 'FSD28-EDITOR-INVITE',
      });
    });
    expect(await screen.findByText('Editor Dashboard Destination')).toBeInTheDocument();
  });
});
