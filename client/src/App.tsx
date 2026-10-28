import { AuthProvider } from './context/AuthContext';
import { DriverTrackingProvider } from './context/DriverTrackingContext';
import { AppRouter } from './routes/AppRouter';

export default function App() {
  return (
    <AuthProvider>
      <DriverTrackingProvider>
        <AppRouter />
      </DriverTrackingProvider>
    </AuthProvider>
  );
}
