export const aiPromptIds = [
    "summary",
    "experienceSummary",
    "experienceBullet",
    "skills",
    "skillCategory",
    "skillCategorySkill",
    "projectSummary",
    "body",
] as const;

export type AIPromptId = (typeof aiPromptIds)[number];
export type AIOperation = "generate" | "enhance";

export type AICompletionRequest = {
    documentId: string;
    promptId: AIPromptId;
    operation: AIOperation;
    desiredWords: number;
    currentText: string;
    positionTitle: string;
    existingItems: string[];
    /**
     * The experience/project entry the field belongs to, taken from the editor's
     * form so unsaved roles and bullets are included.
     */
    selectedItem?: AISelectedItem;
};

export type AISelectedItem = {
    company?: string;
    position?: string;
    name?: string;
    startDate?: string;
    endDate?: string;
    summary?: string;
    current?: boolean;
    bullets?: string[];
};

const selectedItemFields = ["company", "position", "name", "startDate", "endDate", "summary"] as const;

const cleanSelectedItem = (value: unknown): AISelectedItem | undefined => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
    const source = value as Record<string, unknown>;
    const item: AISelectedItem = {};
    for (const key of selectedItemFields) {
        const cleaned = cleanText(source[key], key === "summary" ? 1200 : 160);
        if (cleaned) item[key] = cleaned;
    }
    if (source.current === true) item.current = true;
    const bullets = Array.isArray(source.bullets)
        ? source.bullets.map((bullet) => cleanText(bullet, 500)).filter(Boolean).slice(0, 10)
        : [];
    if (bullets.length) item.bullets = bullets;
    return Object.keys(item).length ? item : undefined;
};

const cleanText = (value: unknown, maxLength: number) =>
    typeof value === "string" ? value.trim().slice(0, maxLength) : "";

export const createAICompletionRequest = (data: {
    documentId: unknown;
    promptId: string;
    operation: AIOperation;
    desiredWords: number;
    currentText?: unknown;
    positionTitle?: unknown;
    existingItems?: unknown[];
    selectedItem?: unknown;
}): AICompletionRequest => {
    if (!aiPromptIds.includes(data.promptId as AIPromptId)) {
        throw new Error("Unsupported AI prompt type");
    }

    return {
        documentId: cleanText(data.documentId, 128),
        promptId: data.promptId as AIPromptId,
        operation: data.operation,
        desiredWords: Math.min(Math.max(Math.round(data.desiredWords), 1), 600),
        currentText: cleanText(data.currentText, 8000),
        positionTitle: cleanText(data.positionTitle, 200),
        existingItems: Array.isArray(data.existingItems)
            ? data.existingItems
                  .map((item) => cleanText(item, 500))
                  .filter(Boolean)
                  .slice(0, 30)
            : [],
        selectedItem: cleanSelectedItem(data.selectedItem),
    };
};
