import { apiRequest } from './apiClient';

export const transportApi = {
  buses: () => apiRequest<{ buses: any[] }>('/transport/buses'),
  createBus: (body: unknown) => apiRequest('/transport/buses', { method: 'POST', body }),
  updateBus: (id: string, body: unknown) =>
    apiRequest(`/transport/buses/${id}`, { method: 'PATCH', body }),
  routes: () => apiRequest<{ routes: any[] }>('/transport/routes'),
  createRoute: (body: unknown) => apiRequest('/transport/routes', { method: 'POST', body }),
  updateRoute: (id: string, body: unknown) =>
    apiRequest(`/transport/routes/${id}`, { method: 'PATCH', body }),
  stops: (routeId: string) => apiRequest<{ stops: any[] }>(`/transport/routes/${routeId}/stops`),
  putStops: (routeId: string, stops: unknown[]) =>
    apiRequest(`/transport/routes/${routeId}/stops`, { method: 'PUT', body: { stops } }),
  drivers: () => apiRequest<{ drivers: any[] }>('/transport/drivers'),
  createDriver: (body: unknown) => apiRequest('/transport/drivers', { method: 'POST', body }),
  trips: (state?: string) =>
    apiRequest<{ trips: any[]; meta: any }>(
      `/transport/trips${state ? `?state=${encodeURIComponent(state)}` : ''}`,
    ),
  trip: (id: string) => apiRequest<{ trip: any; stops: any[] }>(`/transport/trips/${id}`),
  createTrip: (body: unknown) => apiRequest('/transport/trips', { method: 'POST', body }),
  startTrip: (id: string) => apiRequest(`/transport/trips/${id}/start`, { method: 'POST' }),
  completeTrip: (id: string) => apiRequest(`/transport/trips/${id}/complete`, { method: 'POST' }),
  cancelTrip: (id: string, reason: string) =>
    apiRequest(`/transport/trips/${id}/cancel`, { method: 'POST', body: { reason } }),
  checklist: (id: string, body: unknown) =>
    apiRequest(`/transport/trips/${id}/checklist`, { method: 'POST', body }),
  live: () => apiRequest<{ trips: any[]; staleThresholdSeconds: number; googleMapsConfigured: boolean }>(
    '/tracking/live',
  ),
  postLocation: (body: unknown) => apiRequest('/tracking/location', { method: 'POST', body }),
  incidents: () => apiRequest<{ incidents: any[] }>('/tracking/incidents'),
  resolveIncident: (id: string, reason: string) =>
    apiRequest(`/tracking/incidents/${id}/resolve`, { method: 'POST', body: { reason } }),
  eta: (tripId: string, stopId: string) =>
    apiRequest<{ eta: any }>(`/tracking/eta?tripId=${tripId}&stopId=${stopId}`),
  analytics: (qs = '') => apiRequest<any>(`/analytics/dashboard${qs}`),
  settings: () => apiRequest<{ settings: any }>('/analytics/settings'),
  updateSettings: (body: unknown) =>
    apiRequest<{ settings: any }>('/analytics/settings', { method: 'PATCH', body }),
  myFees: () => apiRequest<{ fees: any[]; paymentGatewayConfigured: boolean }>('/fees/me'),
  fees: () => apiRequest<{ fees: any[]; paymentGatewayConfigured: boolean }>('/fees'),
  createFee: (body: unknown) => apiRequest('/fees', { method: 'POST', body }),
  feeStatus: (id: string, body: unknown) =>
    apiRequest(`/fees/${id}/status`, { method: 'PATCH', body }),
  boardingToken: (tripId: string) =>
    apiRequest<{ token: any }>('/boarding/token', { method: 'POST', body: { tripId } }),
  verifyBoarding: (body: unknown) =>
    apiRequest('/boarding/verify', { method: 'POST', body }),
  boardingTrip: (tripId: string) =>
    apiRequest<{ records: any[] }>(`/boarding/trip/${tripId}`),
  notifications: () =>
    apiRequest<{ notifications: any[]; unreadCount: number }>('/notifications'),
  readNotification: (id: string) =>
    apiRequest(`/notifications/${id}/read`, { method: 'POST' }),
  readAllNotifications: () => apiRequest('/notifications/read-all', { method: 'POST' }),
  chat: (message: string) =>
    apiRequest<{ answer: string; sources: any[]; mode: string; note?: string }>('/chat', {
      method: 'POST',
      body: { message },
    }),
};
