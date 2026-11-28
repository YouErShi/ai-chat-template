import {
    computed,
    nextTick,
    onScopeDispose,
    ref,
    watch,
    type ComputedRef,
    type Ref,
    type WatchSource,
} from "vue";

export interface UseAutoScrollOptions {
    /** 消息数量、当前会话等响应式来源，变化后在 DOM 更新完成时重新测量。 */
    watchSource?: WatchSource<unknown>;
    /** 距底部多少像素内视为仍在跟随最新消息。 */
    threshold?: number;
    /** 默认滚动行为；默认即时滚动。 */
    behavior?: ScrollBehavior;
}

export interface UseAutoScrollReturn {
    isFollowing: Ref<boolean>;
    hasOverflow: Ref<boolean>;
    showScrollToBottom: ComputedRef<boolean>;
    scrollToBottom: (behavior?: ScrollBehavior) => void;
}

const DEFAULT_BOTTOM_THRESHOLD = 96;

/**
 * 消息滚动管理：仅在用户仍处于底部阈值内时自动跟随；
 * 用户主动向上浏览后暂停，直到调用 scrollToBottom 或重新滚到底部。
 */
export function useAutoScroll(
    scrollContainer: Ref<HTMLElement | null>,
    contentContainer: Ref<HTMLElement | null>,
    options: UseAutoScrollOptions = {},
): UseAutoScrollReturn {
    const threshold = Math.max(
        0,
        options.threshold ?? DEFAULT_BOTTOM_THRESHOLD,
    );

    const isFollowing = ref(true);
    const hasOverflow = ref(false);
    const showScrollToBottom = computed(
        () => !isFollowing.value && hasOverflow.value,
    );

    let frameId: number | null = null;
    let observedScrollElement: HTMLElement | null = null;
    let resizeObserver: ResizeObserver | null = null;

    function cancelScheduledScroll(): void {
        if (frameId !== null) {
            cancelAnimationFrame(frameId);
            frameId = null;
        }
    }

    function updateOverflow(element: HTMLElement): void {
        hasOverflow.value = element.scrollHeight > element.clientHeight;
    }

    function isNearBottom(element: HTMLElement): boolean {
        const distanceToBottom =
            element.scrollHeight - element.scrollTop - element.clientHeight;

        return distanceToBottom <= threshold;
    }

    function scrollToBottom(
        behavior: ScrollBehavior = options.behavior ?? "auto",
    ): void {
        const element = scrollContainer.value;

        if (element === null) {
            return;
        }

        cancelScheduledScroll();
        isFollowing.value = true;

        frameId = requestAnimationFrame(() => {
            frameId = null;

            const target = scrollContainer.value;

            if (target === null) {
                return;
            }

            if (behavior === "smooth") {
                target.scrollTo({
                    top: target.scrollHeight,
                    behavior,
                });
            } else {
                target.scrollTop = target.scrollHeight;
            }

            updateOverflow(target);
        });
    }

    function handleScroll(): void {
        const element = scrollContainer.value;

        if (element === null) {
            return;
        }

        isFollowing.value = isNearBottom(element);
        updateOverflow(element);
    }

    function attachScrollListener(element: HTMLElement | null): void {
        if (observedScrollElement === element) {
            return;
        }

        if (observedScrollElement !== null) {
            observedScrollElement.removeEventListener(
                "scroll",
                handleScroll,
            );
        }

        observedScrollElement = element;

        if (element !== null) {
            element.addEventListener("scroll", handleScroll, {
                passive: true,
            });
        }
    }

    function observeContent(element: HTMLElement | null): void {
        resizeObserver?.disconnect();
        resizeObserver = null;

        if (element === null || typeof ResizeObserver === "undefined") {
            return;
        }

        resizeObserver = new ResizeObserver(() => {
            const scroller = scrollContainer.value;

            if (scroller === null) {
                return;
            }

            updateOverflow(scroller);

            if (isFollowing.value) {
                scrollToBottom();
            }
        });

        resizeObserver.observe(element);
    }

    function refreshAfterContentChange(): void {
        const scroller = scrollContainer.value;

        if (scroller === null) {
            return;
        }

        updateOverflow(scroller);

        if (isFollowing.value) {
            scrollToBottom();
        }
    }

    if (import.meta.client) {
        watch(
            scrollContainer,
            (element) => {
                attachScrollListener(element);

                if (element !== null) {
                    updateOverflow(element);

                    if (isFollowing.value) {
                        scrollToBottom();
                    }
                }
            },
            { immediate: true, flush: "post" },
        );

        watch(
            contentContainer,
            (element) => {
                observeContent(element);
            },
            { immediate: true, flush: "post" },
        );

        if (options.watchSource !== undefined) {
            watch(
                options.watchSource,
                () => {
                    void nextTick(refreshAfterContentChange);
                },
                { flush: "post" },
            );
        }
    }

    function dispose(): void {
        cancelScheduledScroll();
        attachScrollListener(null);
        resizeObserver?.disconnect();
        resizeObserver = null;
    }

    onScopeDispose(dispose);

    return {
        isFollowing,
        hasOverflow,
        showScrollToBottom,
        scrollToBottom,
    };
}
