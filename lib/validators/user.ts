import { z } from "zod";
import { Role } from "@prisma/client";

export const inviteUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).max(80).optional(),
  role: z.nativeEnum(Role),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(72, "Password too long")
    .regex(/[A-Z]/, "Must contain an uppercase letter")
    .regex(/[a-z]/, "Must contain a lowercase letter")
    .regex(/[0-9]/, "Must contain a digit"),
});

export const updateUserSchema = z.object({
  name: z.string().min(1).max(80).optional(),
  role: z.nativeEnum(Role).optional(),
  password: z
    .string()
    .min(8)
    .max(72)
    .regex(/[A-Z]/)
    .regex(/[a-z]/)
    .regex(/[0-9]/)
    .optional(),
});

export type InviteUserInput = z.infer<typeof inviteUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
