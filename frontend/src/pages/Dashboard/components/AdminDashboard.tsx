
import {
    useCallback,
    useEffect,
    useRef,
    useState
} from "react";

import axios from "axios";

import { Link } from "react-router-dom";

import {
    Users,
    ShieldCheck,
    UserCheck,
    UserX,
    Building2,
    RefreshCw,
    LoaderCircle,
    AlertCircle,
    ArrowRight,
    Workflow,
    MessageCircle,
    MessagesSquare,
    Sparkles
} from "lucide-react";

import { useAuth } from "../../../contexts/AuthContext";

import {
    dashboardService,
    type DashboardData
} from "../../../services/dashboard.service";

import StatCard from "./StatCard";

import UsersChart from "./UsersChart";

import StatusChart from "./StatusChart";

import RecentUsers from "./RecentUsers";

const integrations = [
    {
        name: "WhatsApp",
        description: "Comunicação corporativa",
        icon: MessageCircle
    },
    {
        name: "Microsoft Teams",
        description: "Colaboração entre equipes",
        icon: MessagesSquare
    },
    {
        name: "n8n",
        description: "Automação de processos",
        icon: Workflow
    },
    {
        name: "Inteligência Artificial",
        description: "Assistência inteligente",
        icon: Sparkles
    }
];

export default function AdminDashboard() {

    const { user } = useAuth();

    const [data, setData] =
        useState<DashboardData | null>(null);

    const [isLoading, setIsLoading] =
        useState(true);

    const [error, setError] = useState("");

    const requestId = useRef(0);

    // CARREGAR DASHBOARD

    const loadDashboard = useCallback(async () => {
        setIsLoading(true);
        setError("");

        const currentRequest = ++requestId.current;

        try {

            const response =
                await dashboardService.getAdminDashboard();

            if (currentRequest !== requestId.current) {
                return;
            }

            setData(response);

        } catch (error) {

            if (currentRequest !== requestId.current) {
                return;
            }

            setData(null);

            if (axios.isAxiosError(error)) {

                setError(
                    error.response?.data?.message ||
                    "Não foi possível carregar o dashboard."
                );

            } else {

                setError(
                    "Ocorreu um erro inesperado."
                );
            }

        } finally {

            if (currentRequest === requestId.current) {
                setIsLoading(false);
            }
        }

    }, []);

    useEffect(() => {

        let active = true;
        queueMicrotask(() => {
            if (active) void loadDashboard();
        });

        return () => {
            active = false;
            requestId.current += 1;
        };

    }, [loadDashboard]);

    const metrics = data?.metrics;

    return (

        <div className="dashboard-admin">

            {/* CABEÇALHO */}

            <header className="dashboard-welcome dashboard-welcome-row">

                <div>

                    <span className="dashboard-eyebrow">
                        VISÃO GERAL DA EMPRESA
                    </span>

                    <h1>
                        Olá, {user?.name.split(" ")[0]}!
                    </h1>

                    <p>
                        Acompanhe os principais indicadores
                        e gerencie sua empresa.
                    </p>

                </div>

                <button
                    type="button"
                    className="btn btn-outline dashboard-refresh"
                    onClick={() => void loadDashboard()}
                    disabled={isLoading}
                >

                    <RefreshCw
                        size={18}
                        className={
                            isLoading
                                ? "dashboard-spinner"
                                : ""
                        }
                    />

                    Atualizar

                </button>

            </header>

            {/* CARREGAMENTO */}

            {isLoading && (

                <div className="dashboard-loading">

                    <LoaderCircle
                        size={35}
                        className="dashboard-spinner"
                    />

                    <p>
                        Carregando indicadores da empresa...
                    </p>

                </div>
            )}

            {/* ERRO */}

            {!isLoading && error && (

                <div
                    className="dashboard-error"
                    role="alert"
                >

                    <AlertCircle size={25} />

                    <div>

                        <strong>
                            Não foi possível carregar os dados
                        </strong>

                        <p>{error}</p>

                    </div>

                    <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => void loadDashboard()}
                    >
                        Tentar novamente
                    </button>

                </div>
            )}

            {/* DADOS DA EMPRESA */}

            {!isLoading && data && metrics && (

                <>

                    <section className="dashboard-company-banner">

                        <div className="dashboard-company-icon">

                            <Building2 size={32} />

                        </div>

                        <div className="dashboard-company-content">

                            <span>SUA EMPRESA</span>

                            <h2>
                                {data.company.tradeName ||
                                    data.company.corporateName}
                            </h2>

                            <p>
                                {data.company.corporateName}
                            </p>

                            <span
                                className={
                                    `dashboard-status ${
                                        data.company.status === "ACTIVE"
                                            ? "dashboard-status-active"
                                            : "dashboard-status-inactive"
                                    }`
                                }
                            >

                                {data.company.status === "ACTIVE"
                                    ? "Empresa ativa"
                                    : "Empresa inativa"}

                            </span>

                        </div>

                        <Link
                            to="/dashboard/company"
                            className="dashboard-company-link"
                        >

                            Minha empresa

                            <ArrowRight size={18} />

                        </Link>

                    </section>

                    {/* INDICADORES */}

                    <section className="dashboard-stats-grid">

                        <StatCard
                            title="Total de usuários"
                            value={metrics.totalUsers}
                            description="Usuários cadastrados"
                            icon={Users}
                            variant="purple"
                        />

                        <StatCard
                            title="Administradores"
                            value={metrics.activeAdmins}
                            description="Administradores ativos"
                            icon={ShieldCheck}
                            variant="pink"
                        />

                        <StatCard
                            title="Usuários ativos"
                            value={metrics.activeUsers}
                            description="Acesso permitido"
                            icon={UserCheck}
                            variant="green"
                        />

                        <StatCard
                            title="Usuários inativos"
                            value={metrics.inactiveUsers}
                            description="Acesso suspenso"
                            icon={UserX}
                            variant="yellow"
                        />

                    </section>

                    {/* GRÁFICOS */}

                    <section className="dashboard-charts-grid">

                        <UsersChart
                            admins={metrics.totalAdmins}
                            collaborators={
                                metrics.totalCollaborators
                            }
                        />

                        <StatusChart
                            active={metrics.activeUsers}
                            inactive={metrics.inactiveUsers}
                            percentage={
                                metrics.activePercentage
                            }
                        />

                    </section>

                    {/* CADASTROS RECENTES */}

                    <RecentUsers users={data.recentUsers} />

                </>
            )}

            {/* ACESSO RÁPIDO */}

            <section className="dashboard-quick-section">

                <header className="dashboard-section-header">

                    <h2>Acesso rápido</h2>

                    <p>
                        Acesse as principais ferramentas administrativas.
                    </p>

                </header>

                <div className="dashboard-quick-grid">

                    <Link
                        to="/dashboard/users"
                        className="dashboard-quick-card"
                    >

                        <div className="dashboard-quick-icon">

                            <Users size={24} />

                        </div>

                        <div>

                            <h3>Gerenciar usuários</h3>

                            <p>
                                Cadastre e gerencie sua equipe.
                            </p>

                        </div>

                        <ArrowRight size={20} />

                    </Link>

                    <Link
                        to="/dashboard/company"
                        className="dashboard-quick-card"
                    >

                        <div className="dashboard-quick-icon">

                            <Building2 size={24} />

                        </div>

                        <div>

                            <h3>Minha empresa</h3>

                            <p>
                                Consulte os dados corporativos.
                            </p>

                        </div>

                        <ArrowRight size={20} />

                    </Link>

                </div>

            </section>

            {/* FUTURAS INTEGRAÇÕES */}

            <section className="dashboard-integrations-card">

                <header className="dashboard-section-header">

                    <h2>Integrações e automações</h2>

                    <p>
                        Gerencie seus canais e conheça os próximos recursos.
                    </p>

                </header>

                <div className="dashboard-integrations-grid">

                    {integrations.map((integration) => {

                        const Icon = integration.icon;

                        return (

                            <article
                                key={integration.name}
                                className="dashboard-integration-item"
                            >

                                <div className="dashboard-integration-icon">

                                    <Icon size={23} />

                                </div>

                                <div>

                                    <h3>{integration.name}</h3>

                                    <p>{integration.description}</p>

                                    {integration.name === "WhatsApp" ? <Link to="/dashboard/messages?canais=1">Gerenciar canal</Link> : <span className="dashboard-coming-soon">

                                        Em desenvolvimento

                                    </span>}

                                </div>

                            </article>
                        );
                    })}

                </div>

            </section>

        </div>
    );
}
