<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from "vue";
import { Trash2 } from "lucide-vue-next";

import type { ChatSession } from "~/types/chat-message.type";
import { DEFAULT_SESSION_TITLE } from "~/utils/chat-title.util";
import { formatSessionTime } from "~/utils/time-format.util";

const props = defineProps<{
    session: ChatSession;
    active: boolean;
}>();

const emit = defineEmits<{
    select: [sessionId: string];
    delete: [sessionId: string];
}>();

const { t, locale } = useI18n();

const isConfirming = ref(false);
const confirmRegion = ref<HTMLDivElement | null>(null);
const confirmButton = ref<HTMLButtonElement | null>(null);
const deleteButton = ref<HTMLButtonElement | null>(null);

const displayTitle = computed(() =>
    props.session.title === DEFAULT_SESSION_TITLE
        ? t("session.newTitle")
        : props.session.title,
);

const timeLabel = computed(() =>
    formatSessionTime(props.session.updatedAt, Date.now(), locale.value),
);

const summary = computed(() => {
    const messages = props.session.messages;
    const lastMessage = messages[messages.length - 1];

    if (lastMessage === undefined) {
        return t("session.noMessages");
    }

    const text = lastMessage.content.replace(/\s+/gu, " ").trim();

    if (text.length === 0) {
        return t("session.noMessages");
    }

    const characters = Array.from(text);

    return characters.length > 36
        ? `${characters.slice(0, 36).join("")}…`
        : text;
});

async function requestDelete(): Promise<void> {
    if (isConfirming.value) {
        return;
    }

    isConfirming.value = true;
    await nextTick();
    confirmButton.value?.focus();
}

function cancelDelete(restoreFocus = false): void {
    if (!isConfirming.value) {
        return;
    }

    isConfirming.value = false;

    if (restoreFocus) {
        void nextTick(() => {
            deleteButton.value?.focus();
        });
    }
}

function confirmDelete(): void {
    const sessionId = props.session.id;

    isConfirming.value = false;
    emit("delete", sessionId);
}

function handleConfirmFocusOut(event: FocusEvent): void {
    const nextTarget = event.relatedTarget;

    if (
        nextTarget instanceof Node &&
        confirmRegion.value?.contains(nextTarget)
    ) {
        return;
    }

    cancelDelete();
}

function handleDocumentPointerDown(event: PointerEvent): void {
    if (!isConfirming.value) {
        return;
    }

    const target = event.target;

    if (!(target instanceof Node)) {
        return;
    }

    if (confirmRegion.value?.contains(target)) {
        return;
    }

    cancelDelete();
}

function handleDocumentKeydown(event: KeyboardEvent): void {
    if (event.key !== "Escape" || !isConfirming.value) {
        return;
    }

    event.preventDefault();
    cancelDelete(true);
}

function removeDocumentListeners(): void {
    if (!import.meta.client) {
        return;
    }

    document.removeEventListener(
        "pointerdown",
        handleDocumentPointerDown,
        true,
    );
    document.removeEventListener("keydown", handleDocumentKeydown);
}

watch(isConfirming, (confirming) => {
    if (!import.meta.client) {
        return;
    }

    if (confirming) {
        document.addEventListener(
            "pointerdown",
            handleDocumentPointerDown,
            true,
        );
        document.addEventListener("keydown", handleDocumentKeydown);
    } else {
        removeDocumentListeners();
    }
});

onBeforeUnmount(removeDocumentListeners);
</script>

<template>
    <li
        class="group rounded-2xl border transition-colors"
        :class="
            active
                ? 'border-brand-hover/50 bg-brand/10'
                : 'border-transparent hover:bg-assistant-bubble'
        "
    >
        <div class="flex items-start gap-0.5 p-1.5">
            <button
                type="button"
                class="min-w-0 flex-1 rounded-2xl px-2.5 py-2 text-left"
                :aria-current="active ? 'true' : undefined"
                @click="emit('select', session.id)"
            >
                <span class="flex items-baseline gap-2">
                    <span
                        class="min-w-0 flex-1 truncate text-sm font-medium text-ink"
                    >
                        {{ displayTitle }}
                    </span>
                    <span
                        class="shrink-0 text-[11px] tabular-nums text-ink-subtle"
                    >
                        {{ timeLabel }}
                    </span>
                </span>
                <span
                    class="mt-0.5 block truncate text-xs leading-5 text-ink-muted"
                >
                    {{ summary }}
                </span>
            </button>

            <button
                v-show="!isConfirming"
                ref="deleteButton"
                type="button"
                class="mt-0.5 flex h-9 min-h-[36px] w-9 min-w-[36px] shrink-0 items-center justify-center rounded-2xl text-ink-subtle hover:bg-black/5 hover:text-ink dark:hover:bg-white/10"
                :aria-label="t('session.delete', { title: displayTitle })"
                @click.stop="requestDelete"
            >
                <Trash2 :size="16" aria-hidden="true" />
            </button>
        </div>

        <div
            v-if="isConfirming"
            ref="confirmRegion"
            class="mx-2 mb-2 rounded-2xl border border-line bg-app-elevated p-2"
            role="group"
            :aria-label="t('session.deleteConfirmGroup')"
            @focusout="handleConfirmFocusOut"
        >
            <p class="truncate px-1 pb-2 text-xs text-ink-muted">
                {{ t("session.deleteConfirm", { title: displayTitle }) }}
            </p>
            <div class="flex items-center justify-end gap-2">
                <button
                    type="button"
                    class="min-h-9 rounded-2xl border border-line bg-app-surface px-3 text-xs text-ink-muted hover:bg-assistant-bubble hover:text-ink"
                    @click.stop="cancelDelete(true)"
                >
                    {{ t("session.cancel") }}
                </button>
                <button
                    ref="confirmButton"
                    type="button"
                    class="min-h-9 rounded-2xl bg-brand px-3 text-xs font-medium text-brand-ink hover:bg-brand-hover active:bg-brand-active"
                    @click.stop="confirmDelete"
                >
                    {{ t("session.confirmDelete") }}
                </button>
            </div>
        </div>
    </li>
</template>
