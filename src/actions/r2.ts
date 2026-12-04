"use server";
import { r2 } from "@/lib/r2";
import { PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { validateRequest } from "@/features/authentication/lib/auth";

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/gif"];

/** Profile-picture keys are "<userId>-<uploadNumber>"; a user may only touch their own. */
const isOwnKey = (key: unknown, userId: string) =>
    typeof key === "string" && key.startsWith(`${userId}-`) && /^\d+$/.test(key.slice(userId.length + 1));

export const createSignedUrl = async (key: string, contentType: string) => {
    try {
        const { user } = await validateRequest();
        if (!user || !isOwnKey(key, user.id) || !IMAGE_TYPES.includes(contentType)) return null;
        const command = new PutObjectCommand({
            Bucket: process.env.R2_BUCKET_NAME,
            Key: key,
            ContentType: contentType,
        });
        return await getSignedUrl(r2, command, { expiresIn: 600 });
    } catch (e) {
        return null;
    }
};

export const deleteObject = async (key: string) => {
    const { user } = await validateRequest();
    if (!user || !isOwnKey(key, user.id)) throw new Error("Not allowed");
    const command = new DeleteObjectCommand({
        Bucket: process.env.R2_BUCKET_NAME,
        Key: key,
    });
    return r2.send(command);
};
