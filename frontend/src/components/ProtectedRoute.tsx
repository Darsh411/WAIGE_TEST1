import { Navigate, Outlet } from 'react-router-dom'
import { getToken } from '../services/token'

// Guards authenticated pages: no token → bounce to /login.
// Reads the token directly (not via useAuth state) so the check is correct
// on the very first render after login/refresh.
export default function ProtectedRoute() {
  if (!getToken()) {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}
