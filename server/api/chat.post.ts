import type { OllamaChatMessage } from "../../types/ollama-chat.type";

const OLLAMA_CHAT_URL = "http://127.0.0.1:11434/api/chat";
const OLLAMA_MODEL = "deepseek-coder:1.3b";
const CONNECTION_TIMEOUT_MS = 20_000;

const CONNECTION_ERROR_KEY = "errors.ollamaUnavailable";
const TIMEOUT_ERROR_KEY = "errors.ollamaTimeout";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null;
}

function normalizeMessages(value: unknown): OllamaChatMessage[] {
    if (!Array.isArray(value)) {
        return [];
    }

    const messages: OllamaChatMessage[] = [];

    for (const item of value) {
        if (!isRecord(item)) {
            continue;
        }

        const role = item.role;
        const content = item.content;

        if (
            (role === "user" || role === "assistant") &&
            typeof content === "string" &&
            content.trim().length > 0
        ) {
            messages.push({
                role,
                content,
            });
        }
    }

    return messages;
}

export default defineEventHandler(async (event) => {
    let body: unknown;

    try {
        body = await readBody(event);
    } catch {
        setResponseStatus(event, 400);

        return { error: "errors.invalidRequestBody" };
    }

    const messages = normalizeMessages(
        isRecord(body) ? body.messages : undefined,
    );

    if (messages.length === 0) {
        setResponseStatus(event, 400);

        return { error: "errors.emptyContext" };
    }

    const upstreamController = new AbortController();
    let clientDisconnected = false;
    let timedOut = false;

    const abortUpstream = (): void => {
        upstreamController.abort();
    };

    const handleClientAbort = (): void => {
        clientDisconnected = true;
        abortUpstream();
    };

    const handleResponseClose = (): void => {
        if (!event.node.res.writableEnded) {
            clientDisconnected = true;
            abortUpstream();
        }
    };

    event.node.req.on("aborted", handleClientAbort);
    event.node.res.on("close", handleResponseClose);

    const connectionTimeout = setTimeout(() => {
        timedOut = true;
        abortUpstream();
    }, CONNECTION_TIMEOUT_MS);

    let upstream: Response;

    try {
        upstream = await fetch(OLLAMA_CHAT_URL, {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Accept: "application/x-ndjson",
            },
            body: JSON.stringify({
                model: OLLAMA_MODEL,
                stream: true,
                messages,
            }),
            signal: upstreamController.signal,
        });
    } catch {
        clearTimeout(connectionTimeout);
        event.node.req.off("aborted", handleClientAbort);
        event.node.res.off("close", handleResponseClose);

        if (clientDisconnected) {
            setResponseStatus(event, 499);

            return { error: "errors.clientDisconnected" };
        }

        if (timedOut) {
            setResponseStatus(event, 504);

            return { error: TIMEOUT_ERROR_KEY };
        }

        setResponseStatus(event, 502);

        return { error: CONNECTION_ERROR_KEY };
    }

    clearTimeout(connectionTimeout);

    if (!upstream.ok) {
        await upstream.text().catch(() => "");

        event.node.req.off("aborted", handleClientAbort);
        event.node.res.off("close", handleResponseClose);
        setResponseStatus(event, 502);

        return { error: "errors.ollamaResponse" };
    }

    if (upstream.body === null) {
        event.node.req.off("aborted", handleClientAbort);
        event.node.res.off("close", handleResponseClose);
        setResponseStatus(event, 502);

        return { error: CONNECTION_ERROR_KEY };
    }

    setResponseStatus(event, 200);
    setResponseHeader(
        event,
        "Content-Type",
        upstream.headers.get("content-type") ??
            "application/x-ndjson; charset=utf-8",
    );
    setResponseHeader(event, "Cache-Control", "no-cache, no-transform");
    setResponseHeader(event, "X-Accel-Buffering", "no");

    try {
        return await sendStream(event, upstream.body);
    } finally {
        clearTimeout(connectionTimeout);
        event.node.req.off("aborted", handleClientAbort);
        event.node.res.off("close", handleResponseClose);
    }
});
