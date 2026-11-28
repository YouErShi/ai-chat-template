/** Ollama 对话上下文中的角色。 */
export type OllamaChatRole = "user" | "assistant";

/** 发送给本地 Ollama 的规范消息。 */
export interface OllamaChatMessage {
    role: OllamaChatRole;
    content: string;
}

/** 前端调用 /api/chat 的请求体。 */
export interface OllamaChatRequest {
    messages: OllamaChatMessage[];
}

/** Ollama NDJSON 流中的单行数据结构（仅声明客户端使用的字段）。 */
export interface OllamaStreamPayload {
    message?: {
        role?: string;
        content?: string;
    };
    error?: string;
    done?: boolean;
}
