<script setup lang="ts">
import { computed } from "vue";

import { useChatSessionStore } from "~/stores/chat-session.store";

const store = useChatSessionStore();
const { t } = useI18n();

const isVisible = computed(
    () =>
        store.generationStatus === "generating" &&
        store.activeGenerationForCurrentSession,
);
</script>

<template>
    <div v-if="isVisible" class="shrink-0 bg-app-background px-4 pt-2">
        <p
            class="mx-auto w-fit rounded-2xl bg-assistant-bubble px-3 py-1.5 text-xs text-ink-muted"
            role="status"
            aria-live="polite"
        >
            {{ t("generation.generating") }}
        </p>
    </div>
</template>
