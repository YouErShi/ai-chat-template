import { z } from "zod";

import type {
    PromptInputErrorKey,
    PromptInputValidationResult,
} from "~/types/chat-message.type";

/** 用户输入允许的最大长度，按 Unicode code point 统计。 */
export const PROMPT_INPUT_MAX_LENGTH = 4000;

const INVALID_TYPE_MESSAGE: PromptInputErrorKey = "validation.invalidType";
const EMPTY_INPUT_MESSAGE: PromptInputErrorKey = "validation.empty";
const TOO_LONG_MESSAGE: PromptInputErrorKey = "validation.tooLong";

function resolveErrorKey(message: string): PromptInputErrorKey {
    if (message === EMPTY_INPUT_MESSAGE) {
        return EMPTY_INPUT_MESSAGE;
    }

    if (message === TOO_LONG_MESSAGE) {
        return TOO_LONG_MESSAGE;
    }

    return INVALID_TYPE_MESSAGE;
}

/** 按 Unicode code point 统计字符数，避免 emoji 被 UTF-16 计为两个字符。 */
export function countPromptCharacters(value: string): number {
    return Array.from(value).length;
}

/**
 * 用户输入唯一校验规格：字符串、trim、非空、最大 4000 Unicode 字符。
 * 成功结果为已清理首尾空白的文本；失败结果为 i18n 词条 key。
 */
export const promptInputSchema = z
    .string({ error: INVALID_TYPE_MESSAGE })
    .transform((value) => value.trim())
    .refine((value) => value.length > 0, {
        error: EMPTY_INPUT_MESSAGE,
    })
    .refine(
        (value) => countPromptCharacters(value) <= PROMPT_INPUT_MAX_LENGTH,
        {
            error: TOO_LONG_MESSAGE,
        },
    );

/**
 * 安全解析用户输入，返回可交给界面翻译的校验结果。
 * 失败时不修改任何会话或消息状态。
 */
export function validatePromptInput(
    input: unknown,
): PromptInputValidationResult {
    const result = promptInputSchema.safeParse(input);

    if (result.success) {
        return {
            success: true,
            text: result.data,
        };
    }

    const [firstIssue] = result.error.issues;

    return {
        success: false,
        errorKey: resolveErrorKey(firstIssue?.message ?? ""),
    };
}
