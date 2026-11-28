<script setup lang="ts">
import { computed } from "vue";
import {
    ArrowLeft,
    History,
    Menu,
    Moon,
    Sun,
} from "lucide-vue-next";

import { useChatSessionStore } from "~/stores/chat-session.store";
import { DEFAULT_SESSION_TITLE } from "~/utils/chat-title.util";

const emit = defineEmits<{
    "toggle-sidebar": [];
}>();

const route = useRoute();
const store = useChatSessionStore();
const { t, locale, setLocale } = useI18n();
const { isDark, toggleTheme } = useTheme();

useHead({
    htmlAttrs: {
        lang: computed(() => locale.value),
    },
});

const isHistoryRoute = computed(() => route.path === "/chat-history");

const title = computed(() => {
    if (isHistoryRoute.value) {
        return t("header.historyTitle");
    }

    const session = store.currentSession;

    if (session === null || session.title === DEFAULT_SESSION_TITLE) {
        return t("session.newTitle");
    }

    return session.title;
});

const languageLabel = computed(() =>
    locale.value === "zh-CN"
        ? t("header.switchLanguageToEn")
        : t("header.switchLanguageToZh"),
);

const languageAriaLabel = computed(() =>
    locale.value === "zh-CN"
        ? t("header.switchToEnglish")
        : t("header.switchToChinese"),
);

async function toggleLocale(): Promise<void> {
    await setLocale(locale.value === "zh-CN" ? "en" : "zh-CN");
}
</script>

<template>
    <header
        class="flex h-14 shrink-0 items-center gap-2 border-b border-line bg-app-surface px-3 sm:h-16 sm:px-4"
    >
        <button
            type="button"
            class="flex h-9 min-h-[36px] w-9 min-w-[36px] shrink-0 items-center justify-center rounded-2xl text-ink-muted hover:bg-assistant-bubble hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-hover lg:hidden"
            :aria-label="t('header.openSidebar')"
            @click="emit('toggle-sidebar')"
        >
            <Menu :size="20" aria-hidden="true" />
        </button>

        <div class="min-w-0 flex-1">
            <h1 class="truncate text-[15px] font-semibold text-ink sm:text-base">
                {{ title }}
            </h1>
        </div>

        <div class="flex shrink-0 items-center gap-1.5">
            <NuxtLink
                v-if="isHistoryRoute"
                to="/"
                class="inline-flex h-9 min-h-[36px] shrink-0 items-center gap-1.5 rounded-2xl border border-line bg-app-surface px-3 text-xs font-medium text-ink-muted hover:bg-assistant-bubble hover:text-ink"
                :aria-label="t('header.backToChat')"
            >
                <ArrowLeft :size="16" aria-hidden="true" />
                <span>{{ t("header.backToChat") }}</span>
            </NuxtLink>

            <NuxtLink
                v-else
                to="/chat-history"
                class="inline-flex h-9 min-h-[36px] shrink-0 items-center gap-1.5 rounded-2xl border border-line bg-app-surface px-3 text-xs font-medium text-ink-muted hover:bg-assistant-bubble hover:text-ink"
                :aria-label="t('header.historyLink')"
            >
                <History :size="16" aria-hidden="true" />
                <span>{{ t("header.historyLink") }}</span>
            </NuxtLink>

            <button
                type="button"
                class="inline-flex h-9 min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-2xl border border-line bg-app-surface px-2.5 text-xs font-semibold text-ink-muted hover:bg-assistant-bubble hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-hover"
                :aria-label="languageAriaLabel"
                @click="toggleLocale"
            >
                {{ languageLabel }}
            </button>

            <button
                type="button"
                class="flex h-9 min-h-[36px] w-9 min-w-[36px] shrink-0 items-center justify-center rounded-2xl border border-line bg-app-surface text-ink-muted hover:bg-assistant-bubble hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-hover"
                :aria-label="
                    isDark
                        ? t('header.switchToLight')
                        : t('header.switchToDark')
                "
                @click="toggleTheme"
            >
                <Sun v-if="isDark" :size="17" aria-hidden="true" />
                <Moon v-else :size="17" aria-hidden="true" />
            </button>
        </div>
    </header>
</template>
