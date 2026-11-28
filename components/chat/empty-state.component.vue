<script setup lang="ts">
import { computed, inject, ref } from "vue";
import { MessageCircle } from "lucide-vue-next";

import { useChatSessionStore } from "~/stores/chat-session.store";
import type { ChatPromptSubmitter } from "~/types/chat-message.type";

const CHAT_SUBMIT_PROMPT_KEY = "chat-submit-prompt";

const EXAMPLE_PROMPT_KEYS = [
    "emptyState.exampleAi",
    "emptyState.examplePlan",
    "emptyState.examplePromise",
] as const;

const emit = defineEmits<{
    "select-prompt": [prompt: string];
}>();

const store = useChatSessionStore();
const { t, locale } = useI18n();
const submitPrompt = inject<ChatPromptSubmitter | null>(
    CHAT_SUBMIT_PROMPT_KEY,
    null,
);

const errorMessage = ref<string | null>(null);
const isDisabled = computed(() => store.isGenerating);
const examplePrompts = computed(() => {
    const currentLocale = locale.value;
    void currentLocale;
    return EXAMPLE_PROMPT_KEYS.map((key) => t(key));
});

function handleSelectPrompt(prompt: string): void {
    if (isDisabled.value) {
        return;
    }

    errorMessage.value = null;

    if (submitPrompt === null) {
        emit("select-prompt", prompt);
        return;
    }

    const result = submitPrompt(prompt);

    if (!result.success) {
        errorMessage.value =
            result.errorMessage ?? t("emptyState.submitError");
    }
}
</script>

<template>
    <section
        class="flex h-full min-h-0 flex-col items-center justify-center overflow-y-auto bg-app-background px-4 py-8 text-center"
        :aria-label="t('emptyState.label')"
    >
        <div
            class="flex h-12 w-12 items-center justify-center rounded-2xl bg-assistant-bubble text-ink-muted"
            aria-hidden="true"
        >
            <MessageCircle :size="22" />
        </div>

        <h2 class="mt-4 text-base font-semibold text-ink">
            {{ t("emptyState.title") }}
        </h2>
        <p class="mt-2 max-w-md text-sm leading-6 text-ink-muted">
            {{ t("emptyState.description") }}
        </p>

        <div class="mt-6 flex w-full max-w-2xl flex-wrap justify-center gap-2.5">
            <button
                v-for="prompt in examplePrompts"
                :key="prompt"
                type="button"
                class="min-h-10 rounded-2xl border border-line bg-app-surface px-4 py-2 text-sm leading-5 text-ink transition-colors hover:border-brand-hover hover:bg-brand/10 disabled:cursor-not-allowed disabled:opacity-50"
                :disabled="isDisabled"
                @click="handleSelectPrompt(prompt)"
            >
                {{ prompt }}
            </button>
        </div>

        <p
            v-if="isDisabled"
            class="mt-4 text-xs text-ink-subtle"
        >
            {{ t("emptyState.disabled") }}
        </p>

        <p
            v-if="errorMessage"
            class="mt-4 max-w-md text-sm text-red-600 dark:text-red-400"
            role="alert"
        >
            {{ errorMessage }}
        </p>
    </section>
</template>
