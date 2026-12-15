import { createContext, useContext } from "react";
import type { dashboardService } from "../services/dashboard.service";

export type WorkspaceData = Awaited<ReturnType<typeof dashboardService.getUserDashboard>>;

export const WorkspaceContext = createContext<{
    data: WorkspaceData;
    busy: boolean;
    run: (action: () => Promise<unknown>, success: string) => Promise<void>;
} | null>(null);

export function useWorkspace() {
    const workspace = useContext(WorkspaceContext);
    if (!workspace) throw new Error("Área do colaborador indisponível.");
    return workspace;
}

export function formatDate(value: string | null) {
    return value ? new Date(value).toLocaleString("pt-BR", {
        dateStyle: "short", timeStyle: "short"
    }) : "Sem prazo";
}
