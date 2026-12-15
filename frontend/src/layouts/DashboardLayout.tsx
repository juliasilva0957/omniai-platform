import MessagingProvider from "../pages/Messages/MessagingProvider";
import { useChat } from "../pages/Messages/chat";
import NotificationBell from "./NotificationBell";
import { api } from "../services/api";
import {
  Bell, MessagesSquare, Building2, ClipboardList, LayoutDashboard, LogOut, ShieldCheck,
  Megaphone, Sparkles, Users, Workflow
} from "lucide-react";
import { Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../contexts/AuthContext";
import CollaboratorWorkspace from "./CollaboratorWorkspace";
import "./DashboardLayout.css";

const adminLinks = [
  { path: "announcements", label: "Avisos", icon: Megaphone },
  { path: "activities", label: "Atividades", icon: ClipboardList },
  { path: "users", label: "Usuários", icon: Users },
  { path: "company", label: "Minha Empresa", icon: Building2 }
];

const collaboratorLinks = [
  { path: "my-announcements", label: "Meus avisos", icon: Megaphone },
  { path: "my-activities", label: "Minhas atividades", icon: ClipboardList }
];

export default function DashboardLayout() {
  const { user } = useAuth();
  return <MessagingProvider key={user?.companyId + "-" + user?.id}><Workspace /></MessagingProvider>;
}

function Workspace() {
  const { chats } = useChat();
  const unread = chats?.reduce((total,c)=>total+c.unread,0);
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const security = pathname === "/dashboard/security";
  const notifications = pathname === "/dashboard/notifications";
  if (!user) return null;
  if (user.enrollmentRequired && !security) return <Navigate to="/dashboard/security" replace />;
  const admin = user.role === "ADMIN";
  const links = admin ? adminLinks : collaboratorLinks;

  async function handleLogout() {
    let unconfirmed = false;
    try {
      await api.post("/auth/logout");
    } catch {
      unconfirmed = true;
    } finally {
      logout();
      navigate("/login", { replace: true, state: { unconfirmed } });
    }
  }

  return (
    <div className={admin ? "dashboard-layout" : "dashboard-layout collaborator-layout"}>
      <aside className="dashboard-sidebar">
        <div className="dashboard-sidebar-brand">
          <Sparkles size={25} />
          <span>OmniAI</span>
        </div>
        <nav className="dashboard-navigation" aria-label="Menu principal">
          <NavLink to="/dashboard" end className="dashboard-nav-link">
            <LayoutDashboard size={19} /> Dashboard
          </NavLink>
          {links.map(({ path, label, icon: Icon }) => (
            <NavLink key={path} className="dashboard-nav-link" to={"/dashboard/" + path}>
              <Icon size={19} /> {label}
            </NavLink>
          ))}
          <NavLink className="dashboard-nav-link" to="/dashboard/messages">
            <MessagesSquare size={19} /> Mensagens {!!unread && <strong className="msg-count">{unread}</strong>}
          </NavLink>
          <NavLink className="dashboard-nav-link" to="/dashboard/notifications">
            <Bell size={19} /> Notificações
          </NavLink>
          <NavLink className="dashboard-nav-link" to="/dashboard/security">
            <ShieldCheck size={19} /> Segurança
          </NavLink>
          {admin && (
            <div className="dashboard-nav-link disabled">
              <Workflow size={19} /> Automações
            </div>
          )}
        </nav>
        <button type="button" className="dashboard-logout" onClick={handleLogout}>
          <LogOut size={19} /> Sair da plataforma
        </button>
      </aside>
      <div className="dashboard-main">
        {pathname === "/dashboard/messages" ? <Outlet /> : security || notifications ? <div className="dashboard-content"><Outlet /></div> : admin ? (
          <>
            <header className="dashboard-header">
              <div>
                <span className="dashboard-header-label">ÁREA ADMINISTRATIVA</span>
                <h2>OmniAI</h2>
              </div>
              <div className="dashboard-user">
                <NotificationBell />
                <div className="dashboard-user-info">
                  <strong>{user.name}</strong>
                  <span>Administrador</span>
                </div>
                <div className="dashboard-avatar">{user.name.charAt(0).toUpperCase()}</div>
              </div>
            </header>
            <div className="dashboard-content"><Outlet /></div>
          </>
        ) : (
          <CollaboratorWorkspace key={user.companyId + "-" + user.id} />
        )}
      </div>
    </div>
  );
}
