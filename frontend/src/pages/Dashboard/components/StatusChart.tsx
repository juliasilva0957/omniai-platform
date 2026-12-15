
import {
    PieChart,
    Pie,
    Cell,
    ResponsiveContainer,
    Tooltip
} from "recharts";

interface StatusChartProps {
    active: number;
    inactive: number;
    percentage: number;
}

export default function StatusChart({
    active,
    inactive,
    percentage
}: StatusChartProps) {

    const total = active + inactive;

    const data = [
        {
            name: "Ativos",
            value: active,
            color: "#290087"
        },
        {
            name: "Inativos",
            value: inactive,
            color: "#F2E0A4"
        }
    ];

    return (

        <article className="dashboard-chart-card">

            <header className="dashboard-section-header">

                <h2>Situação cadastral</h2>

                <p>
                    Acompanhe as contas com acesso à plataforma.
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

                        <strong>{percentage}%</strong>

                        <span>Usuários ativos</span>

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
