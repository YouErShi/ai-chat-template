<script setup lang="ts">
import { Plus, X } from "lucide-vue-next";

import SessionListItem from "~/components/chat/session-list-item.component.vue";
import { useChatSessionStore } from "~/stores/chat-session.store";

const emit = defineEmits<{
    close: [];
    create: [];
    select: [sessionId: string];
    delete: [sessionId: string];
}>();

const store = useChatSessionStore();
const { t } = useI18n();
</script>

<template>
    <div
        class="flex h-full w-full flex-col overflow-hidden bg-app-surface"
        :aria-label="t('sidebar.label')"
    >
        <div class="flex items-center gap-2 border-b border-line px-3 py-3">
            <div class="min-w-0 flex-1">
                <p class="truncate text-sm font-semibold text-ink">
                    {{ t("app.name") }}
                </p>
                <p class="truncate text-xs text-ink-subtle">
                    {{ t("app.subtitle") }}
                </p>
            </div>
            <button
                type="button"
                class="flex h-9 min-h-[36px] w-9 min-w-[36px] shrink-0 items-center justify-center rounded-2xl text-ink-muted hover:bg-assistant-bubble hover:text-ink lg:hidden"
                :aria-label="t('sidebar.close')"
                @click="emit('close')"
            >
                <X :size="18" aria-hidden="true" />
            </button>
        </div>

        <div class="px-3 py-3">
            <button
                type="button"
                class="flex h-10 w-full items-center justify-center gap-1.5 rounded-2xl bg-brand px-3 text-sm font-medium text-brand-ink hover:bg-brand-hover active:bg-brand-active"
                @click="emit('create')"
            >
                <Plus :size="17" aria-hidden="true" />
                <span>{{ t("sidebar.newChat") }}</span>
            </button>
        </div>

        <div class="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            <ul v-if="store.hasSessions" class="space-y-1.5">
                <SessionListItem
                    v-for="session in store.sortedSessions"
                    :key="session.id"
                    :session="session"
                    :active="session.id === store.currentSessionId"
                    @select="emit('select', $event)"
                    @delete="emit('delete', $event)"
                />
            </ul>

            <p
                v-else
                class="px-3 py-10 text-center text-sm text-ink-muted"
            >
                {{ t("sidebar.empty") }}
            </p>
        </div>

        <div class="border-t border-line px-4 py-3">
            <p class="text-[11px] leading-5 text-ink-subtle">
                {{ t("sidebar.footnote") }}
            </p>
        </div>
    </div>
</template>
