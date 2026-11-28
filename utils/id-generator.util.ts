/**
 * 会话、消息与生成任务的唯一 ID 生成工具。
 * 仅在动作执行阶段调用，不在模块顶层生成 ID。
 */

let fallbackSequence = 0;

function createRuntimeId(prefix: string): string {
    const cryptoApi = globalThis.crypto;

    if (typeof cryptoApi?.randomUUID === "function") {
        return `${prefix}_${cryptoApi.randomUUID()}`;
    }

    fallbackSequence = (fallbackSequence + 1) % 1_000_000;

    const timePart = Date.now().toString(36);
    const sequencePart = fallbackSequence.toString(36).padStart(4, "0");
    const randomPart = Math.random().toString(36).slice(2, 10);

    return `${prefix}_${timePart}${sequencePart}${randomPart}`;
}

/** 生成唯一会话 ID。 */
export function createSessionId(): string {
    return createRuntimeId("session");
}

/** 生成唯一消息 ID。 */
export function createMessageId(): string {
    return createRuntimeId("message");
}

/** 生成唯一生成任务 ID。 */
export function createGenerationId(): string {
    return createRuntimeId("generation");
}
