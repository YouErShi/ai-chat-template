import tailwindcss from "@tailwindcss/vite";

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
    compatibilityDate: "2025-07-15",
    devtools: { enabled: true },
    css: ["~/assets/css/global.css"],
    modules: ["@pinia/nuxt", "@nuxtjs/i18n"],
    i18n: {
        strategy: "no_prefix",
        defaultLocale: "zh-CN",
        locales: [
            {
                code: "zh-CN",
                language: "zh-CN",
                name: "简体中文",
                file: "zh-CN.json",
            },
            {
                code: "en",
                language: "en",
                name: "English",
                file: "en.json",
            },
        ],
        langDir: "locales",
        detectBrowserLanguage: {
            useCookie: true,
            cookieKey: "ai-chat-locale",
            redirectOn: "root",
            fallbackLocale: "zh-CN",
        },
        bundle: {
            optimizeTranslationDirective: false,
        },
    },
    typescript: {
        strict: true,
    },
    hooks: {
        "pages:extend"(pages) {
            const historyPage = pages.find((page) => {
                const filePath = page.file?.replaceAll("\\", "/") ?? "";

                return filePath.endsWith("/pages/chat-history.page.vue");
            });

            if (historyPage === undefined) {
                return;
            }

            historyPage.name = "chat-history";
            historyPage.path = "/chat-history";
        },
    },
    vite: {
        plugins: [tailwindcss() as any],
    },
});
