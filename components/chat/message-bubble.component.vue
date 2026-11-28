<script setup lang="ts">
import {
    computed,
    nextTick,
    onBeforeUnmount,
    ref,
    watch,
} from "vue";
import { AnimatePresence, Motion } from "motion-v";
import { Check, Copy } from "lucide-vue-next";

import type { ChatMessage } from "~/types/chat-message.type";
import { renderMarkdown } from "~/utils/markdown-renderer.util";

const props = defineProps<{
    message: ChatMessage;
}>();

const { t, locale } = useI18n();

type CopyFeedback = "idle" | "success" | "error";

const THINKING_BARS = [
    { widthClass: "w-24", delay: "0s" },
    { widthClass: "w-16", delay: "0.14s" },
    { widthClass: "w-20", delay: "0.28s" },
] as const;

const copyFeedback = ref<CopyFeedback>("idle");
const markdownBody = ref<HTMLElement | null>(null);
const codeCopyFeedback = ref<Record<number, "success" | "error">>({});
const codeCopyTimers = new Map<number, ReturnType<typeof setTimeout>>();
let feedbackTimer: ReturnType<typeof setTimeout> | null = null;

const isUser = computed(() => props.message.role === "user");
const isAssistant = computed(() => props.message.role === "assistant");
const isStreaming = computed(() => props.message.status === "streaming");
const isThinking = computed(
    () =>
        isAssistant.value &&
        props.message.status === "streaming" &&
        props.message.content.length === 0,
);
const isInterrupted = computed(
    () => props.message.status === "interrupted",
);
const isError = computed(() => props.message.status === "error");
const renderedContent = computed(() => {
    const currentLocale = locale.value;
    void currentLocale;

    return isAssistant.value
        ? renderMarkdown(props.message.content, {
              copyCodeLabel: t("message.copyCode"),
              copyCodeAriaLabel: t("message.copyCodeAria"),
          })
        : "";
});

function clearFeedbackTimer(): void {
    if (feedbackTimer !== null) {
        clearTimeout(feedbackTimer);
        feedbackTimer = null;
    }
}

function resetFeedbackLater(): void {
    clearFeedbackTimer();
    feedbackTimer = setTimeout(() => {
        copyFeedback.value = "idle";
        feedbackTimer = null;
    }, 2000);
}

async function copyMessageText(): Promise<void> {
    if (props.message.content.length === 0) {
        return;
    }

    clearFeedbackTimer();

    try {
        if (
            typeof navigator === "undefined" ||
            typeof navigator.clipboard?.writeText !== "function"
        ) {
            throw new Error("Clipboard API is unavailable");
        }

        await navigator.clipboard.writeText(props.message.content);
        copyFeedback.value = "success";
    } catch {
        copyFeedback.value = "error";
    }

    resetFeedbackLater();
}

function codeCopyButtons(): HTMLButtonElement[] {
    const buttons =
        markdownBody.value?.querySelectorAll<HTMLButtonElement>(
            ".terminal-copy",
        ) ?? [];

    return Array.from(buttons);
}

function applyCodeCopyFeedback(): void {
    codeCopyButtons().forEach((button, index) => {
        const state = codeCopyFeedback.value[index];

        if (state === "success") {
            button.textContent = t("message.codeCopied");
        } else if (state === "error") {
            button.textContent = t("message.codeCopyFailed");
        } else {
            button.textContent = t("message.copyCodeReset");
        }
    });
}

function scheduleCodeCopyReset(index: number): void {
    const existingTimer = codeCopyTimers.get(index);

    if (existingTimer !== undefined) {
        clearTimeout(existingTimer);
    }

    const timer = setTimeout(() => {
        const nextFeedback = { ...codeCopyFeedback.value };
        delete nextFeedback[index];
        codeCopyFeedback.value = nextFeedback;
        applyCodeCopyFeedback();
        codeCopyTimers.delete(index);
    }, 2000);

    codeCopyTimers.set(index, timer);
}

async function copyCodeBlock(
    code: string,
    index: number,
): Promise<void> {
    let state: "success" | "error" = "success";

    try {
        if (
            typeof navigator === "undefined" ||
            typeof navigator.clipboard?.writeText !== "function"
        ) {
            throw new Error("Clipboard API is unavailable");
        }

        await navigator.clipboard.writeText(code);
    } catch {
        state = "error";
    }

    codeCopyFeedback.value = {
        ...codeCopyFeedback.value,
        [index]: state,
    };
    applyCodeCopyFeedback();
    scheduleCodeCopyReset(index);
}

function handleMarkdownClick(event: MouseEvent): void {
    const target = event.target;

    if (!(target instanceof Element)) {
        return;
    }

    const button = target.closest("button.terminal-copy");

    if (!(button instanceof HTMLButtonElement)) {
        return;
    }

    const terminal = button.closest(".terminal-code");
    const codeElement = terminal?.querySelector("pre code");

    if (!(codeElement instanceof HTMLElement)) {
        return;
    }

    const index = codeCopyButtons().indexOf(button);

    if (index === -1) {
        return;
    }

    void copyCodeBlock(codeElement.textContent ?? "", index);
}

function clearCodeCopyTimers(): void {
    for (const timer of codeCopyTimers.values()) {
        clearTimeout(timer);
    }

    codeCopyTimers.clear();
    codeCopyFeedback.value = {};
}

watch(renderedContent, () => {
    void nextTick(applyCodeCopyFeedback);
});

onBeforeUnmount(() => {
    clearFeedbackTimer();
    clearCodeCopyTimers();
});
</script>

<template>
    <Motion
        as="article"
        class="flex w-full"
        :class="isUser ? 'justify-end' : 'justify-start'"
        :initial="
            isUser
                ? { opacity: 0, y: 12, scale: 0.98 }
                : { opacity: 0, y: 8 }
        "
        :animate="{ opacity: 1, y: 0, scale: 1 }"
        :transition="{ duration: 0.24, ease: 'easeOut' }"
    >
        <div
            class="flex min-w-0 max-w-[85%] flex-col lg:max-w-[72%]"
            :class="isUser ? 'items-end' : 'items-start'"
        >
            <div
                class="rounded-2xl px-3.5 py-2.5 text-sm leading-6"
                :class="
                    isUser
                        ? 'bg-brand text-brand-ink'
                        : 'bg-assistant-bubble text-ink'
                "
            >
                <AnimatePresence mode="wait" :initial="false">
                    <Motion
                        v-if="isThinking"
                        key="thinking"
                        as="div"
                        class="flex flex-col gap-1.5 py-1"
                        role="status"
                        :aria-label="t('message.thinkingAria')"
                        :initial="{ opacity: 0, y: 4 }"
                        :animate="{ opacity: 1, y: 0 }"
                        :exit="{ opacity: 0, y: -4 }"
                        :transition="{ duration: 0.18, ease: 'easeOut' }"
                    >
                        <span class="sr-only">{{ t("message.thinking") }}</span>
                        <span
                            v-for="bar in THINKING_BARS"
                            :key="bar.widthClass"
                            class="thinking-bar block h-1.5 origin-left rounded-2xl"
                            :class="bar.widthClass"
                            :style="{ animationDelay: bar.delay }"
                            aria-hidden="true"
                        />
                    </Motion>

                    <Motion
                        v-else
                        key="content"
                        as="div"
                        :initial="{ opacity: 0, y: 6 }"
                        :animate="{ opacity: 1, y: 0 }"
                        :exit="{ opacity: 0, y: -4 }"
                        :transition="{ duration: 0.2, ease: 'easeOut' }"
                    >
                        <p
                            v-if="isUser"
                            class="whitespace-pre-wrap break-words"
                        >
                            {{ message.content }}
                        </p>
                        <div
                            v-else
                            ref="markdownBody"
                            class="markdown-body"
                            :class="{
                                'markdown-streaming': isStreaming,
                            }"
                            @click="handleMarkdownClick"
                            v-html="renderedContent"
                        />

                        <p
                            v-if="isInterrupted"
                            class="mt-1.5 text-xs text-ink-subtle"
                        >
                            {{ t("message.interrupted") }}
                        </p>
                        <p
                            v-else-if="isError"
                            class="mt-1.5 text-xs text-red-600 dark:text-red-400"
                        >
                            {{ message.errorMessage ?? t("message.errorFallback") }}
                        </p>
                    </Motion>
                </AnimatePresence>
            </div>

            <div
                v-if="isAssistant && !isThinking"
                class="mt-1 flex items-center gap-2 px-1"
            >
                <button
                    type="button"
                    class="inline-flex h-9 min-h-[36px] items-center gap-1 rounded-2xl px-2.5 text-xs text-ink-muted hover:bg-black/5 hover:text-ink disabled:cursor-not-allowed disabled:opacity-40 dark:hover:bg-white/10"
                    :disabled="message.content.length === 0"
                    :aria-label="t('message.copyAria')"
                    @click="copyMessageText"
                >
                    <Check
                        v-if="copyFeedback === 'success'"
                        :size="15"
                        aria-hidden="true"
                    />
                    <Copy v-else :size="15" aria-hidden="true" />
                    <span>{{ t("message.copyText") }}</span>
                </button>

                <span
                    v-if="copyFeedback === 'success'"
                    class="text-xs text-ink-subtle"
                    role="status"
                >
                    {{ t("message.copied") }}
                </span>
                <span
                    v-else-if="copyFeedback === 'error'"
                    class="text-xs text-red-600 dark:text-red-400"
                    role="status"
                >
                    {{ t("message.copyFailed") }}
                </span>
            </div>
        </div>
    </Motion>
</template>

<style scoped>
.thinking-bar {
    background-image: linear-gradient(
        90deg,
        #95ec69 0%,
        #34d399 55%,
        #10b981 100%
    );
    animation: thinking-breathe 1.3s ease-in-out infinite both;
    will-change: opacity, transform;
}

@keyframes thinking-breathe {
    0%,
    100% {
        opacity: 0.35;
        transform: scaleX(0.9);
    }

    50% {
        opacity: 1;
        transform: scaleX(1);
    }
}

@media (prefers-reduced-motion: reduce) {
    .thinking-bar {
        animation: none;
        opacity: 0.75;
        transform: none;
    }
}
</style>
