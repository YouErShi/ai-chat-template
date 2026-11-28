<script setup lang="ts">
import {
    computed,
    inject,
    nextTick,
    onMounted,
    ref,
} from "vue";
import { Send, Square } from "lucide-vue-next";

import {
    PROMPT_INPUT_MAX_LENGTH,
    countPromptCharacters,
    validatePromptInput,
} from "~/schemas/prompt-input.schema";
import { useChatSessionStore } from "~/stores/chat-session.store";
import type { ChatPromptSubmitter } from "~/types/chat-message.type";

const CHAT_SUBMIT_PROMPT_KEY = "chat-submit-prompt";
const CHAT_STOP_GENERATION_KEY = "chat-stop-generation";
const MAX_TEXTAREA_HEIGHT = 176;

const store = useChatSessionStore();
const { t } = useI18n();
const submitPrompt = inject<ChatPromptSubmitter | null>(
    CHAT_SUBMIT_PROMPT_KEY,
    null,
);
const stopGeneration = inject<(() => Promise<void>) | null>(
    CHAT_STOP_GENERATION_KEY,
    null,
);

const textarea = ref<HTMLTextAreaElement | null>(null);
const draft = ref("");
const errorMessage = ref<string | null>(null);
const isComposing = ref(false);
const isStopping = ref(false);

const isGenerating = computed(() => store.isGenerating);
const characterCount = computed(() =>
    countPromptCharacters(draft.value),
);
const isNearLimit = computed(
    () => characterCount.value >= PROMPT_INPUT_MAX_LENGTH - 400,
);
const isOverLimit = computed(
    () => characterCount.value > PROMPT_INPUT_MAX_LENGTH,
);

function autoResize(): void {
    const element = textarea.value;

    if (element === null) {
        return;
    }

    element.style.height = "auto";

    const nextHeight = Math.min(
        element.scrollHeight,
        MAX_TEXTAREA_HEIGHT,
    );

    element.style.height = `${nextHeight}px`;
    element.style.overflowY =
        element.scrollHeight > MAX_TEXTAREA_HEIGHT ? "auto" : "hidden";
}

function handleInput(event: Event): void {
    const target = event.target;

    if (!(target instanceof HTMLTextAreaElement)) {
        return;
    }

    draft.value = target.value;
    autoResize();

    if (errorMessage.value !== null) {
        const validation = validatePromptInput(draft.value);
        errorMessage.value = validation.success
            ? null
            : t(validation.errorKey);
    }
}

function handleCompositionStart(): void {
    isComposing.value = true;
}

function handleCompositionEnd(): void {
    isComposing.value = false;
    autoResize();
}

function handleKeydown(event: KeyboardEvent): void {
    if (event.key !== "Enter" || event.shiftKey) {
        return;
    }

    if (
        event.isComposing ||
        isComposing.value ||
        event.keyCode === 229
    ) {
        return;
    }

    event.preventDefault();
    submitDraft();
}

async function resetComposerAfterSuccess(): Promise<void> {
    await nextTick();

    const element = textarea.value;

    if (element === null) {
        return;
    }

    element.style.height = "auto";
    element.scrollTop = 0;

    const nextHeight = Math.min(
        element.scrollHeight,
        MAX_TEXTAREA_HEIGHT,
    );

    element.style.height = `${nextHeight}px`;
    element.style.overflowY = "hidden";
}

function submitDraft(): void {
    if (isGenerating.value || isStopping.value) {
        return;
    }

    const validation = validatePromptInput(draft.value);

    if (!validation.success) {
        errorMessage.value = t(validation.errorKey);
        autoResize();
        return;
    }

    if (submitPrompt === null) {
        errorMessage.value = t("input.notReady");
        return;
    }

    const result = submitPrompt(validation.text);

    if (!result.success) {
        errorMessage.value =
            result.errorMessage ?? t("input.sendFailed");
        return;
    }

    draft.value = "";
    errorMessage.value = null;
    isComposing.value = false;
    void resetComposerAfterSuccess();
}

async function stopCurrentGeneration(): Promise<void> {
    if (isStopping.value || stopGeneration === null) {
        return;
    }

    isStopping.value = true;

    try {
        await stopGeneration();
    } finally {
        isStopping.value = false;
    }
}

onMounted(() => {
    void nextTick(autoResize);
});
</script>

<template>
    <div
        class="shrink-0 border-t border-line bg-app-background px-3 pt-3 sm:px-4"
        style="padding-bottom: calc(0.75rem + env(safe-area-inset-bottom, 0px))"
    >
        <div class="mx-auto w-full max-w-3xl">
            <p
                v-if="errorMessage"
                class="mb-2 px-1 text-xs text-red-600 dark:text-red-400"
                role="alert"
            >
                {{ errorMessage }}
            </p>

            <div
                class="rounded-2xl border border-line bg-app-elevated p-2 transition-colors focus-within:border-brand-hover"
            >
                <textarea
                    ref="textarea"
                    class="block min-h-11 max-h-44 w-full resize-none bg-transparent px-2 py-2 text-sm leading-6 text-ink outline-none placeholder:text-ink-subtle"
                    :value="draft"
                    rows="1"
                    :placeholder="t('input.placeholder')"
                    :aria-label="t('input.ariaLabel')"
                    @input="handleInput"
                    @keydown="handleKeydown"
                    @compositionstart="handleCompositionStart"
                    @compositionend="handleCompositionEnd"
                />

                <div class="mt-1 flex items-center justify-between gap-2 px-1">
                    <div class="min-w-0">
                        <p class="hidden text-[11px] text-ink-subtle sm:block">
                            {{ t("input.shortcutHint") }}
                        </p>
                        <p
                            v-if="isNearLimit"
                            class="text-[11px] tabular-nums"
                            :class="
                                isOverLimit
                                    ? 'text-red-600 dark:text-red-400'
                                    : 'text-ink-subtle'
                            "
                        >
                            {{ characterCount }} / {{ PROMPT_INPUT_MAX_LENGTH }}
                        </p>
                    </div>

                    <button
                        v-if="isGenerating"
                        type="button"
                        class="inline-flex h-9 items-center gap-1.5 rounded-2xl border border-line bg-app-surface px-3 text-sm font-medium text-ink-muted hover:bg-assistant-bubble hover:text-ink disabled:cursor-not-allowed disabled:opacity-50"
                        :disabled="isStopping"
                        @click="stopCurrentGeneration"
                    >
                        <Square :size="13" aria-hidden="true" />
                        <span>{{ t("input.stop") }}</span>
                    </button>
                    <button
                        v-else
                        type="button"
                        class="inline-flex h-9 items-center gap-1.5 rounded-2xl bg-brand px-3.5 text-sm font-medium text-brand-ink hover:bg-brand-hover active:bg-brand-active"
                        @click="submitDraft"
                    >
                        <Send :size="15" aria-hidden="true" />
                        <span>{{ t("input.send") }}</span>
                    </button>
                </div>
            </div>
        </div>
    </div>
</template>
