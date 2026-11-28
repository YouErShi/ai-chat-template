<script setup lang="ts">
import { computed } from "vue";

import ChatInput from "~/components/chat/chat-input.component.vue";
import EmptyState from "~/components/chat/empty-state.component.vue";
import GenerationIndicator from "~/components/chat/generation-indicator.component.vue";
import MessageList from "~/components/chat/message-list.component.vue";
import { useChatSessionStore } from "~/stores/chat-session.store";

const store = useChatSessionStore();

const messages = computed(() => store.currentMessages);
const hasMessages = computed(() => messages.value.length > 0);
</script>

<template>
    <section class="flex h-full min-h-0 flex-col bg-app-background">
        <div class="min-h-0 flex-1 overflow-hidden">
            <MessageList v-if="hasMessages" :messages="messages" />
            <EmptyState v-else />
        </div>

        <GenerationIndicator />
        <ChatInput />
    </section>
</template>
