/**
 * 本地模拟 AI 回复服务。
 * 只使用项目内预设文本，不发起任何网络请求，不依赖 Vue、Pinia、Nuxt 页面或 DOM。
 */

/** 单个流式分片及其播放前延迟。 */
export interface MockStreamChunk {
    text: string;
    delayMs: number;
}

/** 集中的流式节奏参数，避免延迟值散落到组件事件中。 */
export const MOCK_STREAM_TIMING = {
    minChunkDelayMs: 28,
    maxChunkDelayMs: 52,
    punctuationPauseMs: 95,
    sentencePauseMs: 125,
    lineBreakPauseMs: 110,
} as const;

const CHUNK_SIZE_PATTERN = [2, 1, 3] as const;
const BASE_DELAY_PATTERN = [32, 44, 29, 51, 37] as const;

const AI_REPLY = [
    "## 人工智能速览",
    "",
    "人工智能让计算机从数据中学习规律，并完成**识别、预测或生成**任务。它并不真正“理解”世界，而是通过样本调整参数。",
    "",
    "### 三个关键词",
    "",
    "- **数据**：模型学习的原材料",
    "- **参数**：训练过程中被调整的数值",
    "- **推理**：用训练好的模型处理新的 `prompt`",
    "",
    "> 把模型输出当作参考，而不是唯一答案。",
    "",
    "```bash",
    "pnpm dev",
    "pnpm nuxi typecheck",
    "```",
].join("\n");

const STUDY_PLAN_REPLY = [
    "## 学习计划模板",
    "",
    "可以按 **目标 → 拆解 → 执行 → 复盘** 四步安排：",
    "",
    "1. 用一句话写清目标",
    "2. 拆成每周可完成的小任务",
    "3. 每天固定 45 分钟专注时段",
    "4. 每周日复盘并调整任务量",
    "",
    "### 一周节奏",
    "",
    "| 时间 | 任务 | 产出 |",
    "| --- | --- | --- |",
    "| 周一 | 阅读基础概念 | 笔记 |",
    "| 周三 | 完成练习 | 可运行示例 |",
    "| 周日 | 复盘 | 下周清单 |",
    "",
    "> 计划留出缓冲，比排满更容易坚持。",
].join("\n");

const JAVASCRIPT_REPLY = [
    "## Promise 快速上手",
    "",
    "把 Promise 看成一张**未来会兑现的结果凭证**。成功调用 `resolve`，失败调用 `reject`。",
    "",
    "### TypeScript",
    "",
    "```typescript",
    "type Task = { id: number; title: string };",
    "",
    "async function loadTasks(): Promise<Task[]> {",
    '  const response = await fetch("/api/tasks");',
    "  return response.json() as Promise<Task[]>;",
    "}",
    "```",
    "",
    "### Vue 组件",
    "",
    "```vue",
    '<script setup lang="ts">',
    'import { computed, ref } from "vue";',
    "",
    "const count = ref(0);",
    "const doubled = computed(() => count.value * 2);",
    "</script>",
    "",
    "<template>",
    '  <button @click="count += 1">{{ doubled }}</button>',
    "</template>",
    "```",
    "",
    "### 常用命令",
    "",
    "```bash",
    "pnpm dev",
    "pnpm nuxi typecheck",
    "```",
    "",
    "> `async/await` 只是更接近同步的写法，底层仍然是 Promise。",
].join("\n");

const DEFAULT_REPLY = [
    "## 本地模拟助手",
    "",
    "我只会根据预设模板生成**前端本地回复**，不会连接真实模型，也不会读取外部数据。",
    "",
    "你可以试试：",
    "",
    "- 解释一个概念",
    "- 整理学习计划",
    "- 用 `Promise` 代码示例说明异步",
    "",
    "> 需要更具体的内容时，可以补充背景、目标和期望输出。",
].join("\n");

const SIMULATION_NOTICE = "（本回复由前端本地模拟生成，未调用真实模型。）";

/**
 * 根据用户输入的关键词选择本地预设回复。
 * 规则稳定可预测，不产生随机伪造内容。
 */
export function generateMockReply(prompt: string): string {
    const normalized = prompt.toLowerCase();

    if (/人工智能|机器学习|大模型|\bai\b/u.test(normalized)) {
        return `${AI_REPLY}\n\n${SIMULATION_NOTICE}`;
    }

    if (/学习计划|学习|复习|课程/u.test(normalized)) {
        return `${STUDY_PLAN_REPLY}\n\n${SIMULATION_NOTICE}`;
    }

    if (/promise|javascript|\bjs\b|前端|编程|代码/u.test(normalized)) {
        return `${JAVASCRIPT_REPLY}\n\n${SIMULATION_NOTICE}`;
    }

    return `${DEFAULT_REPLY}\n\n${SIMULATION_NOTICE}`;
}

/**
 * 按 grapheme cluster 切分文本，避免拆断代理对、emoji 组合序列或组合字符。
 * 运行环境不支持 Intl.Segmenter 时退回按 Unicode code point 切分。
 */
export function splitMockReplyGraphemes(text: string): string[] {
    if (
        typeof Intl !== "undefined" &&
        typeof Intl.Segmenter === "function"
    ) {
        const segmenter = new Intl.Segmenter("zh-CN", {
            granularity: "grapheme",
        });

        return Array.from(
            segmenter.segment(text),
            (segment) => segment.segment,
        );
    }

    return Array.from(text);
}

function resolveChunkDelay(chunk: string, patternIndex: number): number {
    if (/[\n\r]/u.test(chunk)) {
        return MOCK_STREAM_TIMING.lineBreakPauseMs;
    }

    if (/[。！？!?]$/u.test(chunk)) {
        return MOCK_STREAM_TIMING.sentencePauseMs;
    }

    if (/[，、；：,;:]$/u.test(chunk)) {
        return MOCK_STREAM_TIMING.punctuationPauseMs;
    }

    const delay =
        BASE_DELAY_PATTERN[patternIndex % BASE_DELAY_PATTERN.length] ??
        MOCK_STREAM_TIMING.minChunkDelayMs;

    return Math.min(
        MOCK_STREAM_TIMING.maxChunkDelayMs,
        Math.max(MOCK_STREAM_TIMING.minChunkDelayMs, delay),
    );
}

/**
 * 将完整模拟回复切分为 1 至 3 个可见字符的流式分片。
 * 拼接所有分片可无损还原原文。
 */
export function createMockReplyChunks(reply: string): MockStreamChunk[] {
    const graphemes = splitMockReplyGraphemes(reply);
    const chunks: MockStreamChunk[] = [];

    let cursor = 0;
    let patternIndex = 0;

    while (cursor < graphemes.length) {
        const chunkSize =
            CHUNK_SIZE_PATTERN[patternIndex % CHUNK_SIZE_PATTERN.length] ?? 2;
        const slice = graphemes.slice(cursor, cursor + chunkSize);

        if (slice.length === 0) {
            break;
        }

        const text = slice.join("");
        chunks.push({
            text,
            delayMs: resolveChunkDelay(text, patternIndex),
        });

        cursor += slice.length;
        patternIndex += 1;
    }

    return chunks;
}
