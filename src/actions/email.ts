"use server";
import { headers } from "next/headers";
import { send } from "@/lib/email";
import { authRateLimits, checkRateLimit, clientIp, formatWait } from "@/lib/rateLimit";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The contact form. Mail only ever goes to the team inbox, never to the address entered. */
export async function sendContactMessage({ email, subject, message }: { email: string; subject: string; message: string }) {
    if (typeof email !== "string" || !EMAIL_PATTERN.test(email) || email.length > 254) {
        return { error: "Enter a valid email address." };
    }
    if (typeof message !== "string" || !message.trim() || message.length > 5000) {
        return { error: "Write a message of up to 5,000 characters." };
    }
    const rate = await checkRateLimit(authRateLimits.contact(clientIp(headers())));
    if (!rate.ok) return { error: `Too many messages. Try again in ${formatWait(rate.retryAfterSeconds)}.` };
    return send({
        email,
        firstName: "",
        lastName: "",
        subject: String(subject ?? "").slice(0, 150),
        type: "general-message",
        content: message,
    });
}
