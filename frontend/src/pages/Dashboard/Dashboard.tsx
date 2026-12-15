
import { useAuth } from "../../contexts/AuthContext";

import { lazy, Suspense } from "react";
const AdminDashboard = lazy(() => import("./components/AdminDashboard"));

import UserDashboard from "./components/UserDashboard";

import "./Dashboard.css";

export default function Dashboard() {

    const { user } = useAuth();

    if (!user) {
        return null;
    }

    return (

        <main className="dashboard-page">

            {user.role === "ADMIN" ? (

                <Suspense fallback={<p>Carregando painel…</p>}><AdminDashboard /></Suspense>

            ) : (

                <UserDashboard />

            )}

        </main>
    );
}
