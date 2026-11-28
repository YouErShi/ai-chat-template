/**
 * 全项目共享的聊天领域类型契约。
 * 其他模块必须引用此处定义，禁止重复声明同名结构。
 */

/** 消息角色：本阶段仅支持用户与模拟助手。 */
export type ChatRole = "user" | "assistant";

/** 单条消息自身的生命周期状态。 */
export type ChatMessageStatus =
    | "complete"
    | "streaming"
    | "interrupted"
    | "error";

/** 全局生成任务状态；首版同一时刻最多一个活动任务。 */
export type GenerationStatus =
    | "idle"
    | "generating"
    | "stopped"
    | "completed";

/** 单条聊天消息。 */
export interface ChatMessage {
    id: string;
    sessionId: string;
    role: ChatRole;
    content: string;
    status: ChatMessageStatus;
    createdAt: number;
    updatedAt: number;
    errorMessage?: string;
}

/** 单个聊天会话；消息作为会话的子数据维护。 */
export interface ChatSession {
    id: string;
    title: string;
    messages: ChatMessage[];
    createdAt: number;
    updatedAt: number;
    lastMessageAt: number | null;
}

/**
 * 活动生成任务定位信息。
 * 严禁将 AbortController、定时器或 DOM 引用放入此结构。
 */
export interface ActiveGeneration {
    generationId: string;
    sessionId: string;
    assistantMessageId: string;
    startedAt: number;
}

/** Zod 输入校验成功结果：text 为已清理首尾空白的正式文本。 */
export interface PromptInputSuccess {
    success: true;
    text: string;
}

/** 用户输入校验失败的 i18n 词条 key。 */
export type PromptInputErrorKey =
    | "validation.invalidType"
    | "validation.empty"
    | "validation.tooLong";

/** Zod 输入校验失败结果：errorKey 交给界面层按当前语言翻译。 */
export interface PromptInputFailure {
    success: false;
    errorKey: PromptInputErrorKey;
}

/** 用户输入校验结果的判别联合。 */
export type PromptInputValidationResult =
    | PromptInputSuccess
    | PromptInputFailure;

/** 布局层向页面提供的统一会话操作入口。 */
export interface ChatSessionActions {
    switchSession: (sessionId: string) => Promise<boolean>;
    createSession: () => Promise<void>;
    deleteSession: (sessionId: string) => Promise<boolean>;
}

/** 布局层向空状态与输入区提供的统一提交入口。 */
export type ChatPromptSubmitter = (text: string) => {
    success: boolean;
    errorMessage?: string;
};
