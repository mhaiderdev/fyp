import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from '../components/auth/ProtectedRoute';
import { AppLayout } from '../layouts/AppLayout';
import { AnalyticsPage } from '../pages/AnalyticsPage';
import { BusesPage } from '../pages/BusesPage';
import { DriverTripPage } from '../pages/DriverTripPage';
import {
  BoardingPage,
  ChatbotPage,
  DriverScanPage,
  DriversPage,
  FeesManagePage,
  IncidentsPage,
  MyFeesPage,
  NotificationsPage,
  SettingsPage,
  TripDetailPage,
} from '../pages/FeesPages';
import { LiveTrackingPage } from '../pages/LiveTrackingPage';
import { LoginPage } from '../pages/LoginPage';
import { NotFoundPage } from '../pages/NotFoundPage';
import { OverviewPage } from '../pages/OverviewPage';
import { ProfilePage } from '../pages/ProfilePage';
import { RoutesPage } from '../pages/RoutesPage';
import { SessionExpiredPage } from '../pages/SessionExpiredPage';
import { SystemStatusPage } from '../pages/SystemStatusPage';
import { TripsPage } from '../pages/TripsPage';
import { UiKitPage } from '../pages/UiKitPage';
import { UnauthorizedPage } from '../pages/UnauthorizedPage';
import { UsersPage } from '../pages/UsersPage';

export function AppRouter() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/session-expired" element={<SessionExpiredPage />} />

        <Route element={<AppLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="system-status" element={<SystemStatusPage />} />
          <Route path="components" element={<UiKitPage />} />
          <Route path="unauthorized" element={<UnauthorizedPage />} />
          <Route path="profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
          <Route path="users" element={<ProtectedRoute roles={['SYSTEM_ADMIN', 'TRANSPORT_MANAGER']}><UsersPage /></ProtectedRoute>} />
          <Route path="buses" element={<ProtectedRoute roles={['SYSTEM_ADMIN', 'TRANSPORT_MANAGER']}><BusesPage /></ProtectedRoute>} />
          <Route path="routes" element={<ProtectedRoute roles={['SYSTEM_ADMIN', 'TRANSPORT_MANAGER']}><RoutesPage /></ProtectedRoute>} />
          <Route path="drivers" element={<ProtectedRoute roles={['SYSTEM_ADMIN', 'TRANSPORT_MANAGER']}><DriversPage /></ProtectedRoute>} />
          <Route path="trips" element={<ProtectedRoute roles={['SYSTEM_ADMIN', 'TRANSPORT_MANAGER']}><TripsPage /></ProtectedRoute>} />
          <Route path="trips/:id" element={<ProtectedRoute><TripDetailPage /></ProtectedRoute>} />
          <Route path="my-trips" element={<ProtectedRoute roles={['DRIVER']}><DriverTripPage /></ProtectedRoute>} />
          <Route path="live" element={<ProtectedRoute><LiveTrackingPage /></ProtectedRoute>} />
          <Route path="analytics" element={<ProtectedRoute roles={['SYSTEM_ADMIN', 'TRANSPORT_MANAGER']}><AnalyticsPage /></ProtectedRoute>} />
          <Route path="incidents" element={<ProtectedRoute roles={['SYSTEM_ADMIN', 'TRANSPORT_MANAGER']}><IncidentsPage /></ProtectedRoute>} />
          <Route path="fees" element={<ProtectedRoute roles={['SYSTEM_ADMIN', 'TRANSPORT_MANAGER']}><FeesManagePage /></ProtectedRoute>} />
          <Route path="my-fees" element={<ProtectedRoute roles={['STUDENT_STAFF']}><MyFeesPage /></ProtectedRoute>} />
          <Route path="boarding" element={<ProtectedRoute roles={['STUDENT_STAFF']}><BoardingPage /></ProtectedRoute>} />
          <Route path="scan" element={<ProtectedRoute roles={['DRIVER', 'TRANSPORT_MANAGER', 'SYSTEM_ADMIN']}><DriverScanPage /></ProtectedRoute>} />
          <Route path="notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
          <Route path="chat" element={<ProtectedRoute roles={['SYSTEM_ADMIN', 'TRANSPORT_MANAGER', 'STUDENT_STAFF']}><ChatbotPage /></ProtectedRoute>} />
          <Route path="settings" element={<ProtectedRoute roles={['SYSTEM_ADMIN']}><SettingsPage /></ProtectedRoute>} />
          <Route path="home" element={<Navigate to="/" replace />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
