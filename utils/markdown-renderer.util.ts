import MarkdownIt from "markdown-it";
import hljs from "highlight.js/lib/common";
import DOMPurify from "isomorphic-dompurify";

const LANGUAGE_ALIASES: Record<string, string> = {
    bash: "bash",
    console: "bash",
    html: "xml",
    js: "javascript",
    json: "json",
    sh: "bash",
    shell: "bash",
    ts: "typescript",
    vue: "xml",
    zsh: "bash",
};

const ALLOWED_TAGS = [
    "a",
    "blockquote",
    "br",
    "button",
    "code",
    "del",
    "div",
    "em",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "hr",
    "li",
    "ol",
    "p",
    "pre",
    "span",
    "strong",
    "table",
    "tbody",
    "td",
    "th",
    "thead",
    "tr",
    "ul",
];

const ALLOWED_ATTR = [
    "aria-label",
    "class",
    "colspan",
    "href",
    "rel",
    "rowspan",
    "start",
    "target",
    "title",
    "type",
];

const SANITIZE_CONFIG = {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    ALLOWED_URI_REGEXP: /^(?:https?:|mailto:)/iu,
};

DOMPurify.addHook("afterSanitizeAttributes", (node) => {
    if (node.tagName === "BUTTON") {
        if (!node.classList.contains("terminal-copy")) {
            node.parentNode?.removeChild(node);
            return;
        }

        node.setAttribute("type", "button");
    }

    if (node.tagName === "A" && node.getAttribute("target") === "_blank") {
        node.setAttribute("rel", "noopener noreferrer");
    }
});

const markdown = new MarkdownIt({
    breaks: true,
    html: false,
    linkify: true,
    typographer: false,
});

/**
 * 平衡流式输出中尚未闭合的围栏代码块。
 * 只追加结束围栏，不修改用户已经输出的代码内容。
 */
function closeUnclosedCodeFences(content: string): string {
    let openFence: string | null = null;

    for (const line of content.split("\n")) {
        const match = /^\s{0,3}(`{3,}|~{3,})(.*)$/u.exec(line);

        if (match === null) {
            continue;
        }

        const marker = match[1] ?? "";
        const info = (match[2] ?? "").trim();

        if (openFence === null) {
            openFence = marker;
            continue;
        }

        if (
            marker.startsWith(openFence[0] ?? "") &&
            marker.length >= openFence.length &&
            info.length === 0
        ) {
            openFence = null;
        }
    }

    if (openFence === null) {
        return content;
    }

    return `${content}${content.endsWith("\n") ? "" : "\n"}${openFence}`;
}

function highlightCode(code: string, language: string): string {
    const targetLanguage = LANGUAGE_ALIASES[language] ?? language;

    if (
        targetLanguage.length > 0 &&
        hljs.getLanguage(targetLanguage) !== undefined
    ) {
        try {
            return hljs.highlight(code, {
                language: targetLanguage,
                ignoreIllegals: true,
            }).value;
        } catch {
            // 异常时退回安全转义，不阻断流式输出。
        }
    }

    return markdown.utils.escapeHtml(code);
}

export interface MarkdownRenderLabels {
    copyCodeLabel: string;
    copyCodeAriaLabel: string;
}

interface MarkdownRenderEnv extends MarkdownRenderLabels {
    [key: string]: string;
}

const DEFAULT_MARKDOWN_LABELS: MarkdownRenderLabels = {
    copyCodeLabel: "Copy code",
    copyCodeAriaLabel: "Copy code",
};

function isMarkdownRenderEnv(value: unknown): value is MarkdownRenderEnv {
    return (
        typeof value === "object" &&
        value !== null &&
        typeof (value as Record<string, unknown>).copyCodeLabel === "string" &&
        typeof (value as Record<string, unknown>).copyCodeAriaLabel ===
            "string"
    );
}

function resolveMarkdownLabels(env: unknown): MarkdownRenderLabels {
    if (isMarkdownRenderEnv(env)) {
        return {
            copyCodeLabel: env.copyCodeLabel,
            copyCodeAriaLabel: env.copyCodeAriaLabel,
        };
    }

    return DEFAULT_MARKDOWN_LABELS;
}

function renderTerminalCodeBlock(
    code: string,
    language: string,
    labels: MarkdownRenderLabels,
): string {
    const safeLanguage =
        language.replace(/[^a-z0-9-]/giu, "").toLowerCase() || "text";
    const highlighted = highlightCode(code, safeLanguage);
    const escapedLanguage = markdown.utils.escapeHtml(safeLanguage);
    const escapedCopyLabel = markdown.utils.escapeHtml(labels.copyCodeLabel);
    const escapedCopyAria = markdown.utils.escapeHtml(
        labels.copyCodeAriaLabel,
    );

    return [
        '<div class="terminal-code rounded-2xl">',
        '<div class="terminal-bar">',
        '<span class="terminal-dots" aria-hidden="true">',
        '<span class="terminal-dot terminal-dot--red"></span>',
        '<span class="terminal-dot terminal-dot--yellow"></span>',
        '<span class="terminal-dot terminal-dot--green"></span>',
        "</span>",
        `<span class="terminal-language">${escapedLanguage}</span>`,
        `<button type="button" class="terminal-copy" aria-label="${escapedCopyAria}">${escapedCopyLabel}</button>`,
        "</div>",
        `<pre class="terminal-pre"><code class="hljs language-${escapedLanguage}">${highlighted}</code></pre>`,
        "</div>",
    ].join("");
}

markdown.renderer.rules.fence = (tokens, index, _options, env) => {
    const token = tokens[index];

    if (token === undefined) {
        return "";
    }

    const rawLanguage = (token.info.trim().split(/\s+/u)[0] ?? "").toLowerCase();

    return renderTerminalCodeBlock(
        token.content,
        rawLanguage,
        resolveMarkdownLabels(env),
    );
};

/**
 * 同步渲染助手 Markdown：平衡未闭合围栏代码块、语法高亮并执行 XSS 消毒。
 * 返回值可直接用于已消毒的 v-html；代码块按钮文案由当前语言注入。
 */
export function renderMarkdown(
    content: string,
    labels: MarkdownRenderLabels = DEFAULT_MARKDOWN_LABELS,
): string {
    if (content.length === 0) {
        return "";
    }

    const balancedContent = closeUnclosedCodeFences(content);
    const rawHtml = markdown.render(balancedContent, {
        ...labels,
    } satisfies MarkdownRenderEnv);

    return DOMPurify.sanitize(rawHtml, SANITIZE_CONFIG);
}
