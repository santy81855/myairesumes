// Server-only data access for server components. Every query is scoped to the given
// user id, which callers must take from the session (validateRequest), never from input.
import { prisma } from "@/lib/prisma";
import { publicUser } from "@/lib/session";

// Typed as any to keep the contract of the fetch-based helper it replaced.
export const getUser = async (userId: string): Promise<any> =>
    publicUser(await prisma.user.findUnique({ where: { id: userId } }));

export const getSubscription = (userId: string) =>
    prisma.subscription.findFirst({ where: { userId } });

export const getAllUserJobs = (userId: string) =>
    prisma.job.findMany({ where: { userId }, include: { resume: true, coverLetter: true } });

export const getAllUserResumes = (userId: string) =>
    prisma.resume.findMany({ where: { userId }, include: { job: true } });

export const getAllUserCoverLetters = (userId: string) =>
    prisma.coverLetter.findMany({ where: { userId }, include: { job: true } });

export const getResume = (userId: string, resumeId: string) =>
    prisma.resume.findFirst({ where: { id: resumeId, userId } });

export const getCoverLetter = (userId: string, coverLetterId: string) =>
    prisma.coverLetter.findFirst({ where: { id: coverLetterId, userId } });
