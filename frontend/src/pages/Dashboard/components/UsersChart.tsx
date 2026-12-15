
import {
    PieChart,
    Pie,
    Cell,
    ResponsiveContainer,
    Tooltip
} from "recharts";

interface UsersChartProps {
    admins: number;
    collaborators: number;
}

export default function UsersChart({
    admins,
    collaborators
}: UsersChartProps) {

    const total = admins + collaborators;

    const data = [
        {
            name: "Administradores",
            value: admins,
            color: "#A230A4"
        },
        {
            name: "Colaboradores",
            value: collaborators,
            color: "#CAC5E5"
        }
    ];

    return (

        <article className="dashboard-chart-card">

            <header className="dashboard-section-header">

                <h2>Perfis de acesso</h2>

                <p>
                    Distribuição dos usuários por perfil.
                </p>

            </header>

            {total === 0 ? (

                <div className="dashboard-chart-empty">
                    Nenhum usuário cadastrado.
                </div>

            ) : (

                <div className="dashboard-chart-container">

                    <ResponsiveContainer
                        width="100%"
                        height={240}
                    >

                        <PieChart>

                            <Pie
                                data={data}
                                dataKey="value"
                                nameKey="name"
                                cx="50%"
                                cy="50%"
                                innerRadius={68}
                                outerRadius={94}
                                paddingAngle={2}
                                stroke="none"
                            >

                                {data.map((item) => (

                                    <Cell
                                        key={item.name}
                                        fill={item.color}
                                    />

                                ))}

                            </Pie>

                            <Tooltip />

                        </PieChart>

                    </ResponsiveContainer>

                    <div className="dashboard-chart-center">

                        <strong>{total}</strong>

                        <span>Usuários</span>

                    </div>

                </div>
            )}

            <div className="dashboard-chart-legend">

                {data.map((item) => (

                    <div
                        key={item.name}
                        className="dashboard-legend-item"
                    >

                        <span
                            className="dashboard-legend-dot"
                            style={{
                                backgroundColor: item.color
                            }}
                        />

                        <span>{item.name}</span>

                        <strong>{item.value}</strong>

                    </div>

                ))}

            </div>

        </article>
    );
}
