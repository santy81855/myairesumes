// Summarise thumbs up/down on AI text: `DATABASE_URL=... node scripts/ai-feedback-report.mjs [days]`
import { PrismaClient } from "@prisma/client";

const days = Number(process.argv[2]) || 30;
const prisma = new PrismaClient();
try {
    const since = new Date(Date.now() - days * 86_400_000);
    const rows = await prisma.aIFeedback.findMany({ where: { createdAt: { gte: since } }, orderBy: { createdAt: "desc" } });
    const byPrompt = new Map();
    for (const r of rows) {
        const key = `${r.promptId} (${r.operation})`;
        const s = byPrompt.get(key) ?? { up: 0, down: 0, worst: [] };
        if (r.rating > 0) s.up++; else { s.down++; if (s.worst.length < 3) s.worst.push(r.output); }
        byPrompt.set(key, s);
    }
    console.log(`AI feedback, last ${days} days: ${rows.length} votes\n`);
    for (const [key, s] of [...byPrompt].sort((a, b) => b[1].down - a[1].down)) {
        const pct = Math.round((s.up / (s.up + s.down)) * 100);
        console.log(`${key.padEnd(34)} ${String(s.up).padStart(4)} up ${String(s.down).padStart(4)} down  ${pct}% helpful`);
        for (const text of s.worst) console.log(`    - ${text.replace(/\s+/g, " ").slice(0, 140)}`);
    }
} finally {
    await prisma.$disconnect();
}
