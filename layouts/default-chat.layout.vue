<script setup lang="ts">
import {
    onBeforeUnmount,
    onMounted,
    provide,
    ref,
    watch,
} from "vue";
import { AnimatePresence, Motion } from "motion-v";

import ChatHeader from "~/components/chat/chat-header.component.vue";
import SessionSidebar from "~/components/chat/session-sidebar.component.vue";
import { useMockStream } from "~/composables/use-mock-stream.composable";
import { useChatSessionStore } from "~/stores/chat-session.store";
import type {
    ChatPromptSubmitter,
    ChatSessionActions,
} from "~/types/chat-message.type";

const CHAT_SESSION_ACTIONS_KEY = "chat-session-actions";
const CHAT_SUBMIT_PROMPT_KEY = "chat-submit-prompt";
const CHAT_STOP_GENERATION_KEY = "chat-stop-generation";

const store = useChatSessionStore();
const stream = useMockStream();
const route = useRoute();

const isSidebarOpen = ref(false);
let previousBodyOverflow = "";
let desktopMediaQuery: MediaQueryList | null = null;

function openSidebar(): void {
    isSidebarOpen.value = true;
}

function closeSidebar(): void {
    isSidebarOpen.value = false;
}

async function stopActiveGeneration(): Promise<void> {
    if (store.activeGeneration !== null) {
        await stream.stop();
    }
}

const submitPrompt: ChatPromptSubmitter = (text) => stream.start(text);

async function handleSwitchSession(sessionId: string): Promise<boolean> {
    if (sessionId === store.currentSessionId) {
        closeSidebar();

        if (route.path !== "/") {
            await navigateTo("/");
        }

        return true;
    }

    if (!store.sessions.some((session) => session.id === sessionId)) {
        return false;
    }

    await stopActiveGeneration();

    const switched = store.switchSession(sessionId);

    if (switched) {
        closeSidebar();

        if (route.path !== "/") {
            await navigateTo("/");
        }
    }

    return switched;
}

async function handleCreateSession(): Promise<void> {
    await stopActiveGeneration();
    store.createSession();
    closeSidebar();

    if (route.path !== "/") {
        await navigateTo("/");
    }
}

async function handleDeleteSession(sessionId: string): Promise<boolean> {
    if (!store.sessions.some((session) => session.id === sessionId)) {
        return false;
    }

    if (store.activeGeneration?.sessionId === sessionId) {
        await stream.stop();
    }

    return store.deleteSession(sessionId);
}

const sessionActions: ChatSessionActions = {
    switchSession: handleSwitchSession,
    createSession: handleCreateSession,
    deleteSession: handleDeleteSession,
};

provide(CHAT_SESSION_ACTIONS_KEY, sessionActions);
provide(CHAT_SUBMIT_PROMPT_KEY, submitPrompt);
provide(CHAT_STOP_GENERATION_KEY, stopActiveGeneration);

function handleWindowKeydown(event: KeyboardEvent): void {
    if (event.defaultPrevented || event.key !== "Escape") {
        return;
    }

    if (isSidebarOpen.value) {
        event.preventDefault();
        closeSidebar();
    }
}

function handleDesktopViewportChange(event: MediaQueryListEvent): void {
    if (event.matches) {
        closeSidebar();
    }
}

watch(isSidebarOpen, (open) => {
    if (!import.meta.client) {
        return;
    }

    if (open) {
        previousBodyOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
    } else {
        document.body.style.overflow = previousBodyOverflow;
    }
});

watch(
    () => route.fullPath,
    () => {
        closeSidebar();
    },
);

onMounted(() => {
    window.addEventListener("keydown", handleWindowKeydown);
    desktopMediaQuery = window.matchMedia("(min-width: 1024px)");
    desktopMediaQuery.addEventListener("change", handleDesktopViewportChange);
});

onBeforeUnmount(() => {
    if (!import.meta.client) {
        return;
    }

    window.removeEventListener("keydown", handleWindowKeydown);
    desktopMediaQuery?.removeEventListener(
        "change",
        handleDesktopViewportChange,
    );
    desktopMediaQuery = null;

    if (isSidebarOpen.value) {
        document.body.style.overflow = previousBodyOverflow;
    }
});
</script>

<template>
    <div class="flex h-dvh w-full overflow-hidden bg-app-background text-ink">
        <aside
            class="hidden w-72 shrink-0 border-r border-line bg-app-surface lg:flex xl:w-80"
        >
            <SessionSidebar
                @close="closeSidebar"
                @create="handleCreateSession"
                @select="handleSwitchSession"
                @delete="handleDeleteSession"
            />
        </aside>

        <div class="flex min-w-0 flex-1 flex-col overflow-hidden bg-app-background">
            <ChatHeader @toggle-sidebar="openSidebar" />

            <main class="min-h-0 flex-1 overflow-hidden">
                <NuxtPage />
            </main>
        </div>

        <AnimatePresence>
            <Motion
                v-if="isSidebarOpen"
                key="sidebar-overlay"
                as="div"
                class="fixed inset-0 z-40 bg-black/25 lg:hidden"
                :initial="{ opacity: 0 }"
                :animate="{ opacity: 1 }"
                :exit="{ opacity: 0 }"
                :transition="{ duration: 0.18, ease: 'easeOut' }"
                aria-hidden="true"
                @click="closeSidebar"
            />
        </AnimatePresence>

        <AnimatePresence>
            <Motion
                v-if="isSidebarOpen"
                key="sidebar-drawer"
                as="aside"
                class="fixed inset-y-0 left-0 z-50 flex w-80 max-w-[86vw] flex-col border-r border-line bg-app-surface lg:hidden"
                :initial="{ x: '-100%' }"
                :animate="{ x: '0%' }"
                :exit="{ x: '-100%' }"
                :transition="{
                    type: 'tween',
                    duration: 0.24,
                    ease: [0.22, 1, 0.36, 1],
                }"
            >
                <SessionSidebar
                    @close="closeSidebar"
                    @create="handleCreateSession"
                    @select="handleSwitchSession"
                    @delete="handleDeleteSession"
                />
            </Motion>
        </AnimatePresence>
    </div>
</template>
