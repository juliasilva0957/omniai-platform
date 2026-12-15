import { lazy, Suspense } from "react";
const Messages = lazy(() => import("./pages/Messages/Messages"));
import Notifications from "./pages/Notifications/Notifications";
import Security from "./pages/Security/Security";
import Recover from "./pages/Security/Recover";

import {
  BrowserRouter,
  Navigate,
  Outlet,
  Route,
  Routes
} from "react-router-dom";

import { AuthProvider } from "./contexts/AuthProvider";
import { useAuth } from "./contexts/AuthContext";

import Home from "./pages/Home/Home";
import Login from "./pages/Login/Login";
import Dashboard from "./pages/Dashboard/Dashboard";
import Company from "./pages/Company/Company";
import Users from "./pages/Users/Users";
import Announcements from "./pages/Announcements/Announcements";
import Activities from "./pages/Activities/Activities";
import MyActivities from "./pages/MyActivities/MyActivities";
import MyAnnouncements from "./pages/MyAnnouncements/MyAnnouncements";

import ProtectedRoute from "./routes/ProtectedRoute";
import DashboardLayout from "./layouts/DashboardLayout";

function RoleRoute({ role }: { role: "ADMIN" | "USER" }) {

  const { user } = useAuth();

  if (user?.role !== role) {

    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

function App() {

  return (
    <BrowserRouter>

      <AuthProvider>

        <Routes>

          <Route path="/" element={<Home />} />

          <Route path="/recuperar-senha" element={<Recover />} />
          <Route path="/login" element={<Login />} />

          <Route element={<ProtectedRoute />}>

            <Route element={<DashboardLayout />}>
              <Route path="/dashboard/messages" element={<Suspense fallback={<p>Carregando mensagens…</p>}><Messages /></Suspense>} />
              <Route path="/dashboard/notifications" element={<Notifications />} />
              <Route path="/dashboard/security" element={<Security />} />

              <Route
                path="/dashboard"
                element={<Dashboard />}
              />

              <Route element={<RoleRoute role="USER" />}>
                <Route path="/dashboard/my-announcements" element={<MyAnnouncements />} />
                <Route path="/dashboard/my-activities" element={<MyActivities />} />
              </Route>
              <Route element={<RoleRoute role="ADMIN" />}>

                <Route
                  path="/dashboard/company"
                  element={<Company />}
                />

                <Route
                  path="/dashboard/users"
                  element={<Users />}
                />

                <Route
                  path="/dashboard/announcements"
                  element={<Announcements />}
                />

                <Route
                  path="/dashboard/activities"
                  element={<Activities />}
                />

              </Route>

            </Route>

          </Route>

          <Route
            path="*"
            element={<Navigate to="/" replace />}
          />

        </Routes>

      </AuthProvider>

    </BrowserRouter>
  );
}

export default App;
