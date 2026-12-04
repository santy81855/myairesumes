/** Templates available on the free plan (resume and cover-letter template keys). */
export const FREE_TEMPLATES = ["basic", "velocity", "triumph", "sharp", "compact"] as const;

export const isFreeTemplate = (template: unknown) =>
    typeof template === "string" && (FREE_TEMPLATES as readonly string[]).includes(template.toLowerCase());

/**
 * Whether a user may save a document with `nextTemplate`. Free users may keep a premium
 * template the saved document already uses (for example after downgrading), but cannot
 * switch to one.
 */
export const canUseTemplate = (status: string | null | undefined, nextTemplate: unknown, savedTemplate?: unknown) =>
    status !== "free" || isFreeTemplate(nextTemplate) || nextTemplate === savedTemplate;
