
import { useAuth } from "../../contexts/AuthContext";

import AdminDashboard from "./components/AdminDashboard";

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

                <AdminDashboard />

            ) : (

                <UserDashboard />

            )}

        </main>
    );
}
