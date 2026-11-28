/** 新建但尚无消息的会话默认标题。 */
export const DEFAULT_SESSION_TITLE = "新对话";

/** 会话标题的最大展示字符数（按 Unicode code point 计）。 */
export const SESSION_TITLE_MAX_LENGTH = 24;

/**
 * 根据首条用户消息生成会话标题。
 * 保留句内空格，折叠换行、制表符与连续空白，超长时按 Unicode code point 截断并追加省略号。
 */
export function createSessionTitle(
    content: string,
    maxLength: number = SESSION_TITLE_MAX_LENGTH,
): string {
    const normalized = content.replace(/\s+/gu, " ").trim();

    if (normalized.length === 0) {
        return DEFAULT_SESSION_TITLE;
    }

    const safeMaxLength = Number.isFinite(maxLength)
        ? Math.max(1, Math.floor(maxLength))
        : SESSION_TITLE_MAX_LENGTH;
    const characters = Array.from(normalized);

    if (characters.length <= safeMaxLength) {
        return normalized;
    }

    return `${characters.slice(0, safeMaxLength).join("")}…`;
}
