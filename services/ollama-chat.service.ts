import type { OllamaChatMessage } from "~/types/ollama-chat.type";

const OLLAMA_UNAVAILABLE_KEY = "errors.ollamaUnavailable";
const OLLAMA_STREAM_PARSE_KEY = "errors.ollamaParse";
const OLLAMA_RESPONSE_ERROR_KEY = "errors.ollamaResponse";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function parseNdjsonLine(line: string): string {
    const normalized = line.replace(/\r$/u, "").trim();

    if (normalized.length === 0) {
        return "";
    }

    let payload: unknown;

    try {
        payload = JSON.parse(normalized);
    } catch {
        throw new Error(OLLAMA_STREAM_PARSE_KEY);
    }

    if (!isRecord(payload)) {
        return "";
    }

    const error = payload.error;

    if (typeof error === "string" && error.trim().length > 0) {
        throw new Error(OLLAMA_RESPONSE_ERROR_KEY);
    }

    const message = payload.message;

    if (!isRecord(message)) {
        return "";
    }

    const content = message.content;

    return typeof content === "string" ? content : "";
}

async function readErrorMessage(response: Response): Promise<string> {
    try {
        const payload: unknown = await response.json();

        if (isRecord(payload)) {
            const error = payload.error;
            const message = payload.message;

            if (typeof error === "string" && error.trim().length > 0) {
                return error.trim();
            }

            if (typeof message === "string" && message.trim().length > 0) {
                return message.trim();
            }
        }
    } catch {
        // 非 JSON 错误响应使用统一连接提示。
    }

    return OLLAMA_UNAVAILABLE_KEY;
}

/**
 * 调用 Nuxt 服务端代理 /api/chat，并逐块产出 Ollama 返回的文本增量。
 * 客户端不直连 Ollama，避免 CORS；AbortSignal 会中断 fetch 与响应读取。
 */
export async function* streamOllamaChat(
    messages: readonly OllamaChatMessage[],
    signal: AbortSignal,
): AsyncGenerator<string, void, unknown> {
    let response: Response;

    try {
        response = await fetch("/api/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/x-ndjson",
            },
            body: JSON.stringify({ messages }),
            signal,
        });
    } catch (error) {
        if (signal.aborted) {
            throw error;
        }

        throw new Error(OLLAMA_UNAVAILABLE_KEY);
    }

    if (!response.ok) {
        throw new Error(await readErrorMessage(response));
    }

    if (response.body === null) {
        throw new Error(OLLAMA_UNAVAILABLE_KEY);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let completed = false;

    try {
        while (true) {
            const { done, value } = await reader.read();

            if (done) {
                completed = true;
                break;
            }

            if (value === undefined) {
                continue;
            }

            buffer += decoder.decode(value, { stream: true });

            let newlineIndex = buffer.indexOf("\n");

            while (newlineIndex !== -1) {
                const line = buffer.slice(0, newlineIndex);
                buffer = buffer.slice(newlineIndex + 1);

                const content = parseNdjsonLine(line);

                if (content.length > 0) {
                    yield content;
                }

                newlineIndex = buffer.indexOf("\n");
            }
        }

        buffer += decoder.decode();

        if (buffer.trim().length > 0) {
            const content = parseNdjsonLine(buffer);

            if (content.length > 0) {
                yield content;
            }
        }
    } finally {
        try {
            if (!completed) {
                await reader.cancel();
            }
        } catch {
            // 流已中止或处于异常状态时忽略 cancel 错误，确保释放锁。
        } finally {
            reader.releaseLock();
        }
    }
}
