const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;

function startOfLocalDay(date: Date): number {
    return new Date(
        date.getFullYear(),
        date.getMonth(),
        date.getDate(),
    ).getTime();
}

function capitalize(value: string): string {
    return value.length > 0
        ? `${value.charAt(0).toUpperCase()}${value.slice(1)}`
        : value;
}

/**
 * 将会话时间戳格式化为侧边栏可读时间：
 * 今天显示时分，昨天显示相对日期，一周内显示星期，今年内显示月日，其余显示完整日期。
 * 使用 Intl 按当前 locale 输出，避免硬编码中文时间文案。
 */
export function formatSessionTime(
    timestamp: number,
    now: number = Date.now(),
    locale: string = "zh-CN",
): string {
    if (!Number.isFinite(timestamp) || !Number.isFinite(now)) {
        return "";
    }

    const date = new Date(timestamp);
    const nowDate = new Date(now);

    if (Number.isNaN(date.getTime()) || Number.isNaN(nowDate.getTime())) {
        return "";
    }

    const dayDifference = Math.round(
        (startOfLocalDay(nowDate) - startOfLocalDay(date)) /
            MILLISECONDS_PER_DAY,
    );

    if (dayDifference <= 0) {
        return new Intl.DateTimeFormat(locale, {
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23",
        }).format(date);
    }

    if (dayDifference === 1) {
        const relative = new Intl.RelativeTimeFormat(locale, {
            numeric: "auto",
        }).format(-1, "day");

        return locale.startsWith("en") ? capitalize(relative) : relative;
    }

    if (dayDifference < 7) {
        return new Intl.DateTimeFormat(locale, {
            weekday: "short",
        }).format(date);
    }

    if (date.getFullYear() === nowDate.getFullYear()) {
        return new Intl.DateTimeFormat(locale, {
            month: "short",
            day: "numeric",
        }).format(date);
    }

    return new Intl.DateTimeFormat(locale, {
        year: "numeric",
        month: "short",
        day: "numeric",
    }).format(date);
}
