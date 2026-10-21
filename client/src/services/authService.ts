import type { AuthResponse, AuthUser } from '../types/auth';
import { apiRequest } from './apiClient';

export function login(email: string, password: string): Promise<AuthResponse> {
  return apiRequest<AuthResponse>('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
}

export function logout(): Promise<{ ok: boolean }> {
  return apiRequest<{ ok: boolean }>('/auth/logout', { method: 'POST' });
}

export function fetchCurrentUser(): Promise<{ user: AuthUser; permissions: string[] }> {
  return apiRequest<{ user: AuthUser; permissions: string[] }>('/auth/me');
}
