import { createContext, useContext } from "react";
import { isAxiosError } from "axios";
export type Person = { id: number; name: string };
export type Channel = Person & { status: string; provider: string };
export type Chat = {
    id: number;
    title: string;
    creator: number;
    participants: Person[];
    kind: string;
    channel: string;
    provider: string;
    replyUntil: string | null;
    unread: number;
    archived: number;
    muted: number;
    latest: { id: number; text: string; at: string } | null;
};
export type Message = {
    id: number;
    conversationId: number;
    name: string;
    sender: number | null;
    text: string;
    sentAt: string;
    pending: number;
    delivery: string | null;
};
export type Page = { items: Message[]; next: number | null };
type State = {
    chats?: Chat[];
    failed: boolean;
    connected: boolean;
    online: number[];
    typing?: { id: number; user: number };
    signalTyping: (id: number) => void;
    refresh: () => void;
};
export const ChatContext = createContext<State | null>(null);
export const useChat = () => useContext(ChatContext)!;
export const failure = (e: unknown) =>
    (isAxiosError(e) && e.response?.data?.message) || "Não foi possível confirmar. Tente novamente.";
export function time(value: string) {
    return new Date(value).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}
