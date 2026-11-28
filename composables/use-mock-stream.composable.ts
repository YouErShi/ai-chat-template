import { computed, onScopeDispose, ref } from "vue";

import { validatePromptInput } from "~/schemas/prompt-input.schema";
import { streamOllamaChat } from "~/services/ollama-chat.service";
import { useChatSessionStore } from "~/stores/chat-session.store";
import type { ActiveGeneration } from "~/types/chat-message.type";
import type { OllamaChatMessage } from "~/types/ollama-chat.type";
import { createGenerationId } from "~/utils/id-generator.util";

export interface MockStreamStartSuccess {
    success: true;
}

export interface MockStreamStartFailure {
    success: false;
    errorMessage: string;
}

export type MockStreamStartResult =
    | MockStreamStartSuccess
    | MockStreamStartFailure;

interface RunningGenerationTask {
    generationId: string;
    sessionId: string;
    assistantMessageId: string;
}

const STREAM_ERROR_KEYS = new Set([
    "errors.ollamaUnavailable",
    "errors.ollamaTimeout",
    "errors.ollamaParse",
    "errors.ollamaResponse",
    "errors.emptyContext",
    "errors.invalidRequestBody",
    "errors.streamFailed",
    "errors.sendFailed",
    "errors.initFailed",
]);

/**
 * 真实 Ollama 流式交互编排层。
 * AbortController 与运行任务标识只保存在本组合式函数实例中，绝不写入 Pinia。
 * 必须在布局层创建唯一实例，保证页面路由切换时网络流不被页面卸载销毁。
 */
export function useMockStream() {
    const store = useChatSessionStore();
    const { t } = useI18n();

    const isStreaming = computed(() => store.isGenerating);

    const runningTask = ref<RunningGenerationTask | null>(null);
    let abortController: AbortController | null = null;

    function abortAndReleaseController(): void {
        if (abortController !== null) {
            abortController.abort();
            abortController = null;
        }
    }

    function releaseLocalTask(): void {
        abortAndReleaseController();
        runningTask.value = null;
    }

    function readActiveGeneration(): ActiveGeneration | null {
        return store.activeGeneration;
    }

    function isTaskCurrent(): boolean {
        const task = runningTask.value;

        if (task === null) {
            return false;
        }

        const active = readActiveGeneration();

        return (
            active !== null &&
            active.generationId === task.generationId &&
            active.sessionId === task.sessionId &&
            active.assistantMessageId === task.assistantMessageId
        );
    }

    function buildConversationContext(
        sessionId: string,
    ): OllamaChatMessage[] {
        const session = store.sessions.find(
            (candidate) => candidate.id === sessionId,
        );

        if (session === undefined) {
            return [];
        }

        return session.messages
            .filter((message) => message.content.length > 0)
            .map((message) => ({
                role: message.role,
                content: message.content,
            }));
    }

    function resolveStreamErrorMessage(error: unknown): string {
        if (error instanceof Error) {
            if (error.name === "AbortError") {
                return t("errors.streamFailed");
            }

            if (STREAM_ERROR_KEYS.has(error.message)) {
                return t(error.message);
            }
        }

        return t("errors.streamFailed");
    }

    function failRunningTask(errorMessage: string): void {
        const task = runningTask.value;

        if (task !== null) {
            store.updateGenerationStatus(
                "idle",
                task.generationId,
                task.sessionId,
                task.assistantMessageId,
                errorMessage,
            );
        }

        store.setLastError(errorMessage);
        releaseLocalTask();
    }

    function completeTask(): void {
        const task = runningTask.value;

        if (task === null) {
            return;
        }

        abortAndReleaseController();

        store.finishGeneration(
            task.generationId,
            task.sessionId,
            task.assistantMessageId,
        );

        runningTask.value = null;
    }

    async function runGeneration(
        task: RunningGenerationTask,
        messages: readonly OllamaChatMessage[],
        signal: AbortSignal,
    ): Promise<void> {
        try {
            for await (const chunk of streamOllamaChat(messages, signal)) {
                if (signal.aborted || !isTaskCurrent()) {
                    return;
                }

                if (chunk.length === 0) {
                    continue;
                }

                const appended = store.appendStreamChunk(
                    task.sessionId,
                    task.assistantMessageId,
                    task.generationId,
                    chunk,
                );

                if (!appended) {
                    releaseLocalTask();
                    return;
                }
            }

            if (signal.aborted || !isTaskCurrent()) {
                return;
            }

            completeTask();
        } catch (error) {
            // 用户停止时 AbortController 触发的拒绝不进入错误分支。
            if (signal.aborted || !isTaskCurrent()) {
                return;
            }

            failRunningTask(resolveStreamErrorMessage(error));
        }
    }

    /**
     * 启动完整一轮真实对话。入口自身强制执行 Zod 校验，禁止调用方绕过 schema。
     * 校验失败或任务初始化失败不修改草稿，由调用方保留输入。
     */
    function start(rawInput: string): MockStreamStartResult {
        if (store.activeGeneration !== null) {
            return {
                success: false,
                errorMessage: t("errors.activeTask"),
            };
        }

        if (runningTask.value !== null) {
            releaseLocalTask();
        }

        const validation = validatePromptInput(rawInput);

        if (!validation.success) {
            return {
                success: false,
                errorMessage: t(validation.errorKey),
            };
        }

        let sessionId: string | null = null;
        let assistantMessageId: string | null = null;

        try {
            const currentSessionId = store.currentSessionId;
            const currentSessionExists =
                currentSessionId !== null &&
                store.sessions.some(
                    (session) => session.id === currentSessionId,
                );

            sessionId = currentSessionExists
                ? currentSessionId
                : store.createSession().id;

            const userMessage = store.appendUserMessage(
                sessionId,
                validation.text,
            );

            if (userMessage === null) {
                const errorMessage = t("errors.sendFailed");
                store.setLastError(errorMessage);

                return {
                    success: false,
                    errorMessage,
                };
            }

            assistantMessageId = store.createAssistantPlaceholder(sessionId);

            if (assistantMessageId === null) {
                const errorMessage = t("errors.initFailed");
                store.setLastError(errorMessage);

                return {
                    success: false,
                    errorMessage,
                };
            }

            const context = buildConversationContext(sessionId);

            if (context.length === 0) {
                const errorMessage = t("errors.emptyContext");

                store.setMessageError(
                    sessionId,
                    assistantMessageId,
                    errorMessage,
                );
                store.setLastError(errorMessage);

                return {
                    success: false,
                    errorMessage,
                };
            }

            const generationId = createGenerationId();
            const registered = store.setActiveGeneration({
                generationId,
                sessionId,
                assistantMessageId,
                startedAt: Date.now(),
            });

            if (!registered) {
                const errorMessage = t("errors.initFailed");

                store.setMessageError(
                    sessionId,
                    assistantMessageId,
                    errorMessage,
                );
                store.setLastError(errorMessage);

                return {
                    success: false,
                    errorMessage,
                };
            }

            abortController = new AbortController();
            const controller = abortController;
            const task: RunningGenerationTask = {
                generationId,
                sessionId,
                assistantMessageId,
            };

            runningTask.value = task;
            void runGeneration(task, context, controller.signal);

            return { success: true };
        } catch {
            const errorMessage = t("errors.streamFailed");
            const active = readActiveGeneration();

            if (active !== null) {
                store.updateGenerationStatus(
                    "idle",
                    active.generationId,
                    active.sessionId,
                    active.assistantMessageId,
                    errorMessage,
                );
            } else if (sessionId !== null && assistantMessageId !== null) {
                store.setMessageError(
                    sessionId,
                    assistantMessageId,
                    errorMessage,
                );
            }

            store.setLastError(errorMessage);
            releaseLocalTask();

            return {
                success: false,
                errorMessage,
            };
        }
    }

    /**
     * 幂等停止当前任务：abort 网络流、把目标助手消息标记为 interrupted。
     * 返回 Promise，便于 stop-first 流程等待清理完成后再切换或删除会话。
     */
    async function stop(): Promise<void> {
        const task = runningTask.value;

        abortAndReleaseController();

        if (task !== null) {
            store.stopGeneration(
                task.generationId,
                task.sessionId,
                task.assistantMessageId,
            );
        } else {
            const active = readActiveGeneration();

            if (active !== null) {
                store.stopGeneration(
                    active.generationId,
                    active.sessionId,
                    active.assistantMessageId,
                );
            }
        }

        runningTask.value = null;
    }

    /** 释放任务资源；可重复调用。 */
    function dispose(): void {
        void stop();
    }

    onScopeDispose(dispose);

    return {
        isStreaming,
        start,
        stop,
        dispose,
    };
}
