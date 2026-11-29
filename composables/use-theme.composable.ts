import { computed, getCurrentScope, onScopeDispose, watch } from "vue";

export type ThemeMode = "light" | "dark";

const THEME_COOKIE_KEY = "ai-chat-theme";
const THEME_STATE_KEY = "ai-chat-theme";

/**
 * UI 主题状态仅用于外观，不承载任何会话数据。
 * Cookie 用于持久化偏好，useHead 在 SSR 首屏直接写入 html.dark，避免闪烁。
 */
export function useTheme() {
    const themeCookie = useCookie<ThemeMode>(THEME_COOKIE_KEY, {
        default: () => "light",
        sameSite: "lax",
        maxAge: 60 * 60 * 24 * 365,
        path: "/",
    });

    const theme = useState<ThemeMode>(THEME_STATE_KEY, () =>
        themeCookie.value === "dark" ? "dark" : "light",
    );

    const stopThemeWatch = watch(theme, (value) => {
        themeCookie.value = value;
    });

    if (getCurrentScope() !== undefined) {
        onScopeDispose(stopThemeWatch);
    }

    const isDark = computed(() => theme.value === "dark");

    function toggleTheme(): void {
        theme.value = isDark.value ? "light" : "dark";
    }

    useHead({
        htmlAttrs: {
            class: computed(() => (isDark.value ? "dark" : "")),
        },
    });

    return {
        theme,
        isDark,
        toggleTheme,
    };
}
