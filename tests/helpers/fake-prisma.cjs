// A tiny in-memory stand-in for the Prisma client, enough for server-action tests.
// Supports where-equality (plus { lt, gte } on dates), select, and the common methods.
function matches(row, where = {}) {
    return Object.entries(where).every(([key, condition]) => {
        if (condition && typeof condition === "object" && !(condition instanceof Date)) {
            if ("lt" in condition && !(row[key] < condition.lt)) return false;
            if ("gte" in condition && !(row[key] >= condition.gte)) return false;
            if ("in" in condition && !condition.in.includes(row[key])) return false;
            return true;
        }
        return row[key] === condition;
    });
}

function pick(row, select) {
    if (!row || !select) return row ? { ...row } : row;
    return Object.fromEntries(Object.entries(select).filter(([, on]) => on).map(([key]) => [key, row[key]]));
}

function createFakePrisma(seed = {}) {
    const calls = [];
    let nextId = 1;
    const tables = {};
    const model = (name) => {
        const rows = (tables[name] = (seed[name] || []).map((row) => ({ ...row })));
        const record = (method, args) => calls.push({ model: name, method, args });
        return {
            rows,
            async findUnique(args) { record("findUnique", args); return pick(rows.find((r) => matches(r, args.where)) ?? null, args.select); },
            async findFirst(args = {}) { record("findFirst", args); return pick(rows.find((r) => matches(r, args.where)) ?? null, args.select); },
            async findMany(args = {}) { record("findMany", args); return rows.filter((r) => matches(r, args.where)).map((r) => pick(r, args.select)); },
            async count(args = {}) { record("count", args); return rows.filter((r) => matches(r, args.where)).length; },
            async create(args) { record("create", args); const row = { id: `id${nextId++}`, createdAt: new Date(), ...args.data }; rows.push(row); return pick(row, args.select); },
            async update(args) {
                record("update", args);
                const row = rows.find((r) => matches(r, args.where));
                if (!row) throw new Error(`${name}.update: record not found`);
                if ("updatedAt" in row) row.updatedAt = new Date(row.updatedAt.getTime() + 1000);
                for (const [key, value] of Object.entries(args.data)) {
                    if (value && typeof value === "object" && "increment" in value) row[key] = (row[key] || 0) + value.increment;
                    else if (value && typeof value === "object" && "decrement" in value) row[key] = (row[key] || 0) - value.decrement;
                    else row[key] = value;
                }
                return pick(row, args.select);
            },
            async updateMany(args) {
                record("updateMany", args);
                const hit = rows.filter((r) => matches(r, args.where));
                hit.forEach((row) => Object.assign(row, args.data));
                return { count: hit.length };
            },
            async delete(args) {
                record("delete", args);
                const index = rows.findIndex((r) => matches(r, args.where));
                if (index < 0) throw new Error(`${name}.delete: record not found`);
                return rows.splice(index, 1)[0];
            },
            async deleteMany(args = {}) {
                record("deleteMany", args);
                let count = 0;
                for (let i = rows.length - 1; i >= 0; i--) if (matches(rows[i], args.where)) { rows.splice(i, 1); count++; }
                return { count };
            },
        };
    };
    const prisma = {
        calls,
        user: model("user"), resume: model("resume"), coverLetter: model("coverLetter"), job: model("job"),
        subscription: model("subscription"), rateLimitHit: model("rateLimitHit"),
        emailVerificationCode: model("emailVerificationCode"), emailVerificationToken: model("emailVerificationToken"),
        passwordResetToken: model("passwordResetToken"), session: model("session"),
        aIFeedback: model("aIFeedback"), documentVersion: model("documentVersion"),
        async $transaction(work) { return typeof work === "function" ? work(prisma) : Promise.all(work); },
    };
    return prisma;
}

module.exports = { createFakePrisma };
