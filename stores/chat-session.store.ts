import { computed, ref } from "vue";
import { defineStore } from "pinia";

import type {
    ActiveGeneration,
    ChatMessage,
    ChatSession,
    GenerationStatus,
} from "~/types/chat-message.type";
import {
    DEFAULT_SESSION_TITLE,
    createSessionTitle,
} from "~/utils/chat-title.util";
import { createMessageId, createSessionId } from "~/utils/id-generator.util";

function sortSessionsByUpdatedAt(sessions: ChatSession[]): void {
    sessions.sort((left, right) => right.updatedAt - left.updatedAt);
}

export const useChatSessionStore = defineStore("chat-session", () => {
    /** 唯一的会话与消息数据源。 */
    const sessions = ref<ChatSession[]>([]);
    const currentSessionId = ref<string | null>(null);
    const generationStatus = ref<GenerationStatus>("idle");
    const activeGeneration = ref<ActiveGeneration | null>(null);
    const lastError = ref<string | null>(null);

    function findSession(sessionId: string): ChatSession | null {
        return (
            sessions.value.find((session) => session.id === sessionId) ?? null
        );
    }

    function findMessage(
        session: ChatSession,
        messageId: string,
    ): ChatMessage | null {
        return (
            session.messages.find((message) => message.id === messageId) ?? null
        );
    }

    function matchesActiveGeneration(
        generationId: string,
        sessionId: string,
        assistantMessageId: string,
    ): boolean {
        const active = activeGeneration.value;

        return (
            active !== null &&
            active.generationId === generationId &&
            active.sessionId === sessionId &&
            active.assistantMessageId === assistantMessageId
        );
    }

    function touchSession(session: ChatSession, timestamp: number): void {
        session.updatedAt = timestamp;
        session.lastMessageAt = timestamp;
    }

    // Getters

    const currentSession = computed<ChatSession | null>(() => {
        if (currentSessionId.value === null) {
            return null;
        }

        return findSession(currentSessionId.value);
    });

    const currentMessages = computed<ChatMessage[]>(
        () => currentSession.value?.messages ?? [],
    );

    const sortedSessions = computed<ChatSession[]>(() =>
        [...sessions.value].sort(
            (left, right) => right.updatedAt - left.updatedAt,
        ),
    );

    const hasSessions = computed(() => sessions.value.length > 0);

    const isGenerating = computed(
        () =>
            generationStatus.value === "generating" &&
            activeGeneration.value !== null,
    );

    const activeGenerationForCurrentSession = computed(() => {
        const active = activeGeneration.value;

        return (
            active !== null &&
            currentSessionId.value !== null &&
            active.sessionId === currentSessionId.value
        );
    });

    const currentSessionTitle = computed(
        () => currentSession.value?.title ?? DEFAULT_SESSION_TITLE,
    );

    // Actions

    function createSession(): ChatSession {
        const now = Date.now();
        const session: ChatSession = {
            id: createSessionId(),
            title: DEFAULT_SESSION_TITLE,
            messages: [],
            createdAt: now,
            updatedAt: now,
            lastMessageAt: null,
        };

        sessions.value.push(session);
        currentSessionId.value = session.id;
        sortSessionsByUpdatedAt(sessions.value);

        return session;
    }

    function switchSession(sessionId: string): boolean {
        if (findSession(sessionId) === null) {
            return false;
        }

        currentSessionId.value = sessionId;

        return true;
    }

    function deleteSession(sessionId: string): boolean {
        const index = sessions.value.findIndex(
            (session) => session.id === sessionId,
        );

        if (index === -1) {
            return false;
        }

        sessions.value.splice(index, 1);

        // 防御性清理：正常流程必须先 stop，此处避免留下孤儿活动任务。
        if (activeGeneration.value?.sessionId === sessionId) {
            activeGeneration.value = null;
            generationStatus.value = "idle";
        }

        if (currentSessionId.value === sessionId) {
            sortSessionsByUpdatedAt(sessions.value);
            currentSessionId.value = sessions.value[0]?.id ?? null;
        }

        return true;
    }

    function appendUserMessage(
        sessionId: string,
        content: string,
    ): ChatMessage | null {
        const session = findSession(sessionId);

        if (session === null) {
            return null;
        }

        const now = Date.now();
        const isFirstUserMessage = !session.messages.some(
            (message) => message.role === "user",
        );
        const message: ChatMessage = {
            id: createMessageId(),
            sessionId,
            role: "user",
            content,
            status: "complete",
            createdAt: now,
            updatedAt: now,
        };

        session.messages.push(message);

        if (isFirstUserMessage) {
            session.title = createSessionTitle(content);
        }

        touchSession(session, now);
        sortSessionsByUpdatedAt(sessions.value);

        return message;
    }

    function createAssistantPlaceholder(sessionId: string): string | null {
        const session = findSession(sessionId);

        if (session === null) {
            return null;
        }

        const now = Date.now();
        const message: ChatMessage = {
            id: createMessageId(),
            sessionId,
            role: "assistant",
            content: "",
            status: "streaming",
            createdAt: now,
            updatedAt: now,
        };

        session.messages.push(message);
        touchSession(session, now);
        sortSessionsByUpdatedAt(sessions.value);

        return message.id;
    }

    function appendStreamChunk(
        sessionId: string,
        assistantMessageId: string,
        generationId: string,
        chunk: string,
    ): boolean {
        if (chunk.length === 0) {
            return false;
        }

        if (
            !matchesActiveGeneration(
                generationId,
                sessionId,
                assistantMessageId,
            )
        ) {
            return false;
        }

        const session = findSession(sessionId);

        if (session === null) {
            return false;
        }

        const message = findMessage(session, assistantMessageId);

        if (
            message === null ||
            message.sessionId !== sessionId ||
            message.role !== "assistant" ||
            message.status !== "streaming"
        ) {
            return false;
        }

        const now = Date.now();

        message.content += chunk;
        message.updatedAt = now;
        touchSession(session, now);
        sortSessionsByUpdatedAt(sessions.value);

        return true;
    }

    function setActiveGeneration(generation: ActiveGeneration): boolean {
        if (activeGeneration.value !== null) {
            return false;
        }

        const session = findSession(generation.sessionId);

        if (session === null) {
            return false;
        }

        const message = findMessage(session, generation.assistantMessageId);

        if (
            message === null ||
            message.sessionId !== generation.sessionId ||
            message.role !== "assistant" ||
            message.status !== "streaming"
        ) {
            return false;
        }

        activeGeneration.value = { ...generation };
        generationStatus.value = "generating";
        lastError.value = null;

        return true;
    }

    function updateGenerationStatus(
        status: GenerationStatus,
        generationId: string,
        sessionId: string,
        assistantMessageId: string,
        errorMessage?: string,
    ): boolean {
        if (
            !matchesActiveGeneration(
                generationId,
                sessionId,
                assistantMessageId,
            )
        ) {
            return false;
        }

        const session = findSession(sessionId);

        if (session === null) {
            return false;
        }

        const message = findMessage(session, assistantMessageId);

        if (
            message === null ||
            message.sessionId !== sessionId ||
            message.role !== "assistant"
        ) {
            return false;
        }

        const now = Date.now();

        if (errorMessage !== undefined) {
            message.status = "error";
            message.errorMessage = errorMessage;
            message.updatedAt = now;
            touchSession(session, now);
            lastError.value = errorMessage;
            generationStatus.value = "idle";
            activeGeneration.value = null;
            sortSessionsByUpdatedAt(sessions.value);

            return true;
        }

        if (status !== "completed" && status !== "stopped") {
            return false;
        }

        message.status = status === "completed" ? "complete" : "interrupted";
        message.errorMessage = undefined;
        message.updatedAt = now;
        touchSession(session, now);
        generationStatus.value = status;
        activeGeneration.value = null;
        sortSessionsByUpdatedAt(sessions.value);

        return true;
    }

    function finishGeneration(
        generationId: string,
        sessionId: string,
        assistantMessageId: string,
    ): boolean {
        return updateGenerationStatus(
            "completed",
            generationId,
            sessionId,
            assistantMessageId,
        );
    }

    function stopGeneration(
        generationId: string,
        sessionId: string,
        assistantMessageId: string,
    ): boolean {
        return updateGenerationStatus(
            "stopped",
            generationId,
            sessionId,
            assistantMessageId,
        );
    }

    function setMessageError(
        sessionId: string,
        assistantMessageId: string,
        errorMessage: string,
    ): boolean {
        const session = findSession(sessionId);

        if (session === null) {
            return false;
        }

        const message = findMessage(session, assistantMessageId);

        if (
            message === null ||
            message.sessionId !== sessionId ||
            message.role !== "assistant" ||
            message.status !== "streaming"
        ) {
            return false;
        }

        const now = Date.now();

        message.status = "error";
        message.errorMessage = errorMessage;
        message.updatedAt = now;
        touchSession(session, now);
        lastError.value = errorMessage;
        sortSessionsByUpdatedAt(sessions.value);

        return true;
    }

    function setLastError(errorMessage: string | null): void {
        lastError.value = errorMessage;
    }

    function clearLastError(): void {
        lastError.value = null;
    }

    return {
        sessions,
        currentSessionId,
        generationStatus,
        activeGeneration,
        lastError,
        currentSession,
        currentMessages,
        sortedSessions,
        hasSessions,
        isGenerating,
        activeGenerationForCurrentSession,
        currentSessionTitle,
        createSession,
        switchSession,
        deleteSession,
        appendUserMessage,
        createAssistantPlaceholder,
        appendStreamChunk,
        setActiveGeneration,
        updateGenerationStatus,
        finishGeneration,
        stopGeneration,
        setMessageError,
        setLastError,
        clearLastError,
    };
});
