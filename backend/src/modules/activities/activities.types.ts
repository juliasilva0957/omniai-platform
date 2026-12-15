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

export interface ActivityActor {
    id: number;
    companyId: number;
    role: "ADMIN" | "USER";
}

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
    startAt: Date | null;
    dueAt: Date | null;
    completedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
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
    assignedAt: Date;
    startedAt: Date | null;
    completedAt: Date | null;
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
    assignedAt: Date;
    myStartedAt: Date | null;
    myCompletedAt: Date | null;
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