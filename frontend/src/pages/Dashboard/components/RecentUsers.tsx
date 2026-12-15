
import { ArrowRight, Users } from "lucide-react";

import { Link } from "react-router-dom";

import type { User } from "../../../types/user.types";

interface RecentUsersProps {
    users: User[];
}

function formatDate(date: string | null): string {

    if (!date) {
        return "Data não informada";
    }

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
        return "Data não informada";
    }

    return parsedDate.toLocaleDateString("pt-BR");
}

export default function RecentUsers({
    users
}: RecentUsersProps) {

    return (

        <section className="dashboard-recent-card">

            <header className="dashboard-recent-header">

                <div className="dashboard-section-header">

                    <h2>Cadastros recentes</h2>

                    <p>
                        Últimos usuários adicionados à empresa.
                    </p>

                </div>

                <Link
                    to="/dashboard/users"
                    className="dashboard-text-link"
                >

                    Ver usuários

                    <ArrowRight size={17} />

                </Link>

            </header>

            {users.length === 0 ? (

                <div className="dashboard-chart-empty">

                    <Users size={32} />

                    <p>Nenhum usuário cadastrado.</p>

                </div>

            ) : (

                <div className="dashboard-recent-list">

                    {users.map((user) => (

                        <article
                            key={user.id}
                            className="dashboard-recent-user"
                        >

                            <div className="dashboard-recent-avatar">

                                {user.name
                                    .trim()
                                    .split(/\s+/)
                                    .slice(0, 2)
                                    .map((part) => part[0])
                                    .join("")
                                    .toUpperCase()}

                            </div>

                            <div className="dashboard-recent-info">

                                <strong>{user.name}</strong>

                                <span>{user.email}</span>

                            </div>

                            <div className="dashboard-recent-role">

                                {user.role === "ADMIN"
                                    ? "Administrador"
                                    : "Colaborador"}

                            </div>

                            <div className="dashboard-recent-date">

                                {formatDate(user.createdAt)}

                            </div>

                            <span
                                className={
                                    `dashboard-status ${
                                        user.status === "ATIVO"
                                            ? "dashboard-status-active"
                                            : "dashboard-status-inactive"
                                    }`
                                }
                            >

                                {user.status === "ATIVO"
                                    ? "Ativo"
                                    : "Inativo"}

                            </span>

                        </article>

                    ))}

                </div>
            )}

        </section>
    );
}
