import type { OllamaChatMessage } from "../../types/ollama-chat.type";

const OLLAMA_CHAT_URL = "http://127.0.0.1:11434/api/chat";
const OLLAMA_MODEL = "deepseek-coder:1.3b";
const CONNECTION_TIMEOUT_MS = 20_000;
const MAX_CONTEXT_MESSAGES = 100;
const MAX_MESSAGE_CONTENT_LENGTH = 64_000;

const CONNECTION_ERROR_KEY = "errors.ollamaUnavailable";
const TIMEOUT_ERROR_KEY = "errors.ollamaTimeout";

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function normalizeMessages(value: unknown): OllamaChatMessage[] | null {
    if (!Array.isArray(value) || value.length > MAX_CONTEXT_MESSAGES) {
        return null;
    }

    const messages: OllamaChatMessage[] = [];

    for (const item of value) {
        if (!isRecord(item)) {
            return null;
        }

        const role = item.role;
        const content = item.content;

        if (
            (role !== "user" && role !== "assistant") ||
            typeof content !== "string" ||
            content.length > MAX_MESSAGE_CONTENT_LENGTH
        ) {
            return null;
        }

        if (content.trim().length > 0) {
            messages.push({
                role,
                content,
            });
        }
    }

    return messages;
}

function isSameOriginRequest(
    originHeader: string | undefined,
    hostHeader: string | undefined,
    secFetchSiteHeader: string | undefined,
): boolean {
    if (secFetchSiteHeader?.toLowerCase() === "cross-site") {
        return false;
    }

    if (originHeader === undefined) {
        return true;
    }

    if (hostHeader === undefined || hostHeader.trim().length === 0) {
        return false;
    }

    try {
        const parsedOrigin = new URL(originHeader);

        return parsedOrigin.host.toLowerCase() === hostHeader.trim().toLowerCase();
    } catch {
        return false;
    }
}

export default defineEventHandler(async (event) => {
    const originHeader = getRequestHeader(event, "origin");
    const hostHeader = getRequestHeader(event, "host");
    const secFetchSiteHeader = getRequestHeader(event, "sec-fetch-site");

    if (!isSameOriginRequest(originHeader, hostHeader, secFetchSiteHeader)) {
        setResponseStatus(event, 403);

        return { error: "errors.forbiddenOrigin" };
    }

    const contentType =
        getRequestHeader(event, "content-type")?.toLowerCase() ?? "";

    if (!contentType.includes("application/json")) {
        setResponseStatus(event, 415);

        return { error: "errors.invalidRequestBody" };
    }

    let body: unknown;

    try {
        body = await readBody(event);
    } catch {
        setResponseStatus(event, 400);

        return { error: "errors.invalidRequestBody" };
    }

    if (!isRecord(body)) {
        setResponseStatus(event, 400);

        return { error: "errors.invalidRequestBody" };
    }

    const messages = normalizeMessages(body.messages);

    if (messages === null) {
        setResponseStatus(event, 400);

        return { error: "errors.invalidRequestBody" };
    }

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

    const cleanupListeners = (): void => {
        event.node.req.off("aborted", handleClientAbort);
        event.node.res.off("close", handleResponseClose);
    };

    let connectionTimeout: ReturnType<typeof setTimeout> | null = setTimeout(
        () => {
            timedOut = true;
            abortUpstream();
        },
        CONNECTION_TIMEOUT_MS,
    );

    const clearConnectionTimer = (): void => {
        if (connectionTimeout !== null) {
            clearTimeout(connectionTimeout);
            connectionTimeout = null;
        }
    };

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
        clearConnectionTimer();
        cleanupListeners();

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

    clearConnectionTimer();

    if (!upstream.ok) {
        await upstream.body?.cancel().catch(() => undefined);

        cleanupListeners();
        setResponseStatus(event, 502);

        return { error: "errors.ollamaResponse" };
    }

    if (upstream.body === null) {
        cleanupListeners();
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
        cleanupListeners();
    }
});
