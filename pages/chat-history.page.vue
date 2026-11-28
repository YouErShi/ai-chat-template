<script setup lang="ts">
import { inject } from "vue";
import { Plus } from "lucide-vue-next";

import SessionListItem from "~/components/chat/session-list-item.component.vue";
import { useChatSessionStore } from "~/stores/chat-session.store";
import type { ChatSessionActions } from "~/types/chat-message.type";

definePageMeta({
    layout: "default-chat-layout",
});

const CHAT_SESSION_ACTIONS_KEY = "chat-session-actions";

const store = useChatSessionStore();
const { t } = useI18n();
const actions = inject<ChatSessionActions | null>(
    CHAT_SESSION_ACTIONS_KEY,
    null,
);

async function handleSelectSession(sessionId: string): Promise<void> {
    if (actions === null) {
        return;
    }

    await actions.switchSession(sessionId);
}

async function handleDeleteSession(sessionId: string): Promise<void> {
    if (actions === null) {
        return;
    }

    await actions.deleteSession(sessionId);
}

async function handleCreateSession(): Promise<void> {
    if (actions === null) {
        return;
    }

    await actions.createSession();
}
</script>

<template>
    <section class="h-full overflow-y-auto bg-app-background">
        <div class="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
            <div class="min-w-0">
                <h2 class="text-base font-semibold text-ink">
                    {{ t("history.title") }}
                </h2>
                <p class="mt-1 text-xs text-ink-muted">
                    {{ t("history.description") }}
                </p>
            </div>

            <ul v-if="store.hasSessions" class="mt-5 space-y-2">
                <SessionListItem
                    v-for="session in store.sortedSessions"
                    :key="session.id"
                    :session="session"
                    :active="session.id === store.currentSessionId"
                    @select="handleSelectSession"
                    @delete="handleDeleteSession"
                />
            </ul>

            <div
                v-else
                class="mt-8 flex flex-col items-center justify-center rounded-2xl border border-line bg-app-surface px-6 py-12 text-center"
            >
                <p class="text-sm text-ink-muted">{{ t("history.empty") }}</p>
                <button
                    type="button"
                    class="mt-4 inline-flex h-10 items-center gap-1.5 rounded-2xl bg-brand px-4 text-sm font-medium text-brand-ink hover:bg-brand-hover active:bg-brand-active"
                    @click="handleCreateSession"
                >
                    <Plus :size="16" aria-hidden="true" />
                    <span>{{ t("history.newChat") }}</span>
                </button>
            </div>
        </div>
    </section>
</template>
