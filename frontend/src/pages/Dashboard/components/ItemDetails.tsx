import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";

interface Props<T> {
    title: string;
    load: () => Promise<T>;
    children: (detail: T) => ReactNode;
}

export default function ItemDetails<T>({ title, load, children }: Props<T>) {
    const [open, setOpen] = useState(false);
    const [detail, setDetail] = useState<T>();
    const [error, setError] = useState(false);
    const [loading, setLoading] = useState(false);

    async function toggle() {
        setOpen(!open);
        if (open || loading) return;
        setLoading(true);
        setError(false);
        try {
            setDetail(await load());
        } catch {
            setError(true);
        } finally {
            setLoading(false);
        }
    }

    return (
        <>
            <button className="work-title" aria-expanded={open} onClick={toggle}>
                {title}<ChevronDown size={16} aria-hidden />
            </button>
            {open && <div className="work-detail">
                {loading ? "Carregando detalhes…" : error ?
                    <span role="alert">Detalhes indisponíveis. Feche e abra novamente para tentar de novo.</span>
                    : detail && children(detail)}
            </div>}
        </>
    );
}
