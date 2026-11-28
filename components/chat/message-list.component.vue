<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";
import { ArrowDown } from "lucide-vue-next";

import MessageBubble from "~/components/chat/message-bubble.component.vue";
import { useAutoScroll } from "~/composables/use-auto-scroll.composable";
import { useChatSessionStore } from "~/stores/chat-session.store";
import type { ChatMessage } from "~/types/chat-message.type";

const props = defineProps<{
    messages: ChatMessage[];
}>();

const store = useChatSessionStore();
const { t } = useI18n();

const scrollContainer = ref<HTMLElement | null>(null);
const contentContainer = ref<HTMLElement | null>(null);

const lastMessageContentLength = computed(() => {
    const messages = props.messages;
    const lastMessage = messages[messages.length - 1];

    return lastMessage?.content.length ?? 0;
});

const { showScrollToBottom, scrollToBottom } = useAutoScroll(
    scrollContainer,
    contentContainer,
    {
        watchSource: () =>
            `${store.currentSessionId ?? "none"}:${props.messages.length}:${lastMessageContentLength.value}`,
    },
);

watch(
    () => store.currentSessionId,
    async () => {
        await nextTick();
        scrollToBottom();
    },
);
</script>

<template>
    <div class="relative h-full min-h-0 bg-app-background">
        <div
            ref="scrollContainer"
            class="h-full overflow-y-auto overscroll-contain"
            :aria-label="t('messageList.label')"
        >
            <div
                ref="contentContainer"
                class="mx-auto flex w-full max-w-3xl flex-col gap-4 px-3 py-5 sm:px-5"
            >
                <MessageBubble
                    v-for="message in messages"
                    :key="message.id"
                    :message="message"
                />
            </div>
        </div>

        <button
            v-if="showScrollToBottom"
            type="button"
            class="absolute bottom-4 right-4 z-10 inline-flex h-9 items-center gap-1 rounded-2xl border border-line bg-app-surface px-3 text-xs text-ink-muted hover:bg-assistant-bubble hover:text-ink"
            @click="scrollToBottom()"
        >
            <ArrowDown :size="15" aria-hidden="true" />
            <span>{{ t("messageList.backToBottom") }}</span>
        </button>
    </div>
</template>
