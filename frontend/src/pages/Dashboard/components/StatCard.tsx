
import type { LucideIcon } from "lucide-react";

interface StatCardProps {
    title: string;
    value: number | string;
    description: string;
    icon: LucideIcon;
    variant?: "purple" | "pink" | "green" | "yellow";
}

export default function StatCard({
    title,
    value,
    description,
    icon: Icon,
    variant = "purple"
}: StatCardProps) {

    return (

        <article className="dashboard-stat-card">

            <div
                className={
                    `dashboard-stat-icon dashboard-icon-${variant}`
                }
            >

                <Icon size={24} />

            </div>

            <div className="dashboard-stat-content">

                <span>{title}</span>

                <h2>{value}</h2>

                <p>{description}</p>

            </div>

        </article>
    );
}
