
export type ActivityPriority =
    | "BAIXA"
    | "NORMAL"
    | "ALTA"
    | "URGENTE";

export type ActivityStatus =
    | "PENDENTE"
    | "EM_ANDAMENTO"
    | "CONCLUIDA"
    | "CANCELADA";

export type ResponsibleStatus =
    | "PENDENTE"
    | "EM_ANDAMENTO"
    | "CONCLUIDA";

export interface Activity {
    id: number;
    companyId: number;
    creatorId: number;
    creatorName: string;
    title: string;
    description: string | null;
    category: string | null;
    priority: ActivityPriority;
    status: ActivityStatus;
    startAt: string | null;
    dueAt: string | null;
    completedAt: string | null;
    createdAt: string;
    updatedAt: string;
    isOverdue: boolean;
}

export interface CreateActivity {
    title: string;
    description: string | null;
    category: string | null;
    priority: ActivityPriority;
    dueAt: string | null;
    responsibleIds: number[];
}

export type UpdateActivity = CreateActivity;

export interface ActivityResponsible {
    id: number;
    activityId: number;
    userId: number;
    userName: string;
    userEmail: string;
    status: ResponsibleStatus;
    assignedAt: string;
    startedAt: string | null;
    completedAt: string | null;
}

export interface ActivityMetrics {
    totalResponsibles: number;
    pending: number;
    inProgress: number;
    completed: number;
    progressPercentage: number;
}

export interface ActivityDetails extends Activity {
    responsibles: ActivityResponsible[];
    metrics: ActivityMetrics;
}

export interface MyActivity extends Activity {
    myStatus: ResponsibleStatus;
    assignedAt: string;
    myStartedAt: string | null;
    myCompletedAt: string | null;
}

export interface MyActivitySummary {
    total: number;
    pending: number;
    inProgress: number;
    completed: number;
    overdue: number;
    upcoming: number;
}

export interface UpdateActivityStatus {
    status: ResponsibleStatus;
}
