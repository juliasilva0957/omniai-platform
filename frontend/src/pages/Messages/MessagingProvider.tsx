import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { io, type Socket } from "socket.io-client";
import { api, getAuthToken } from "../../services/api";
import { useAuth } from "../../contexts/AuthContext";
import { ChatContext, type Chat } from "./chat";

export default function MessagingProvider({ children }: { children: ReactNode }) {
    const { user, logout } = useAuth();
    const [chats, setChats] = useState<Chat[]>();
    const [failed, setFailed] = useState(false);
    const [connected, setConnected] = useState(false);
    const [online, setOnline] = useState<number[]>([]);
    const [typing, setTyping] = useState<{ id: number; user: number }>();
    const socket = useRef<Socket | null>(null);
    const [revision, bump] = useState(0);
    const refresh = useCallback(() => bump((n) => n + 1), []);
    const active = user && !user.enrollmentRequired;
    useEffect(() => {
        if (!active) return;
        const abort = new AbortController();
        api.get<Chat[]>("/conversations", { signal: abort.signal })
            .then(({ data }) => {
                if (!abort.signal.aborted) {
                    setChats(data);
                    setFailed(false);
                }
            })
            .catch(() => {
                if (!abort.signal.aborted) {
                    setChats(undefined);
                    setFailed(true);
                }
            });
        return () => abort.abort();
    }, [revision, active]);
    useEffect(() => {
        if (!active) return;
        const url = new URL(api.defaults.baseURL!, location.href);
        const client = io(url.origin, {
            path: url.pathname.replace(/\/$/, "") + "/socket.io",
            auth: { token: getAuthToken() },
            transports: ["websocket"],
        });
        socket.current = client;
        let timer: number, sync: number;
        function update() {
            clearTimeout(sync);
            sync = window.setTimeout(() => {
                refresh();
                window.dispatchEvent(new Event("messages:sync"));
            }, 100);
        }
        client.on("connect", () => {
            setConnected(true);
            update();
        });
        client.on("disconnect", () => {
            setConnected(false);
            setOnline([]);
        });
        client.on("presence", setOnline);
        client.on("sync", update);
        client.on("session:revoked", logout);
        client.on("typing", (event) => {
            setTyping(event);
            clearTimeout(timer);
            timer = window.setTimeout(() => setTyping(undefined), 2500);
        });
        window.addEventListener("focus", refresh);
        const fallback = setInterval(() => {
            if (!client.connected && !document.hidden) refresh();
        }, 30000);
        return () => {
            window.removeEventListener("focus", refresh);
            clearInterval(fallback);
            clearTimeout(timer);
            clearTimeout(sync);
            client.removeAllListeners();
            client.disconnect();
            socket.current = null;
        };
    }, [active, logout, refresh]);
    function signalTyping(id: number) {
        socket.current?.volatile.emit("typing", id);
    }
    return (
        <ChatContext.Provider value={{ chats, failed, connected, online, typing, signalTyping, refresh }}>
            {children}
        </ChatContext.Provider>
    );
}
