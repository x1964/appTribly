import { z } from "zod";
import { usernameProblem, usernameProblemMessage } from "@/lib/username";

/**
 * Authentication input schemas.
 *
 * Every schema here validates *untrusted* form input before it reaches Supabase
 * Auth. They are intentionally strict about shape and generous about wording:
 * the messages are what a member reads when something is wrong.
 *
 * Password rules must be at least as strict as the Supabase project settings
 * (see docs/SETUP.md) — if the project requires more, Supabase rejects the
 * submission and we surface its message.
 */

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "Enter your email address.")
  .max(254, "That email address is too long.")
  .pipe(z.email("Enter a valid email address."));

export const passwordSchema = z
  .string()
  .min(8, "Use at least 8 characters.")
  .max(72, "Passwords can be at most 72 characters.")
  .regex(/[A-Za-z]/, "Include at least one letter.")
  .regex(/[0-9]/, "Include at least one number.");

export const displayNameSchema = z
  .string()
  .trim()
  .min(2, "Use at least 2 characters.")
  .max(60, "Use at most 60 characters.");

/**
 * The username a member chooses while registering.
 *
 * Normalising comes first (`trim`, then lowercase) so `Kareem_Dev` is accepted
 * and stored as `kareem_dev` rather than rejected for its capitals, and the rule
 * itself comes from `@/lib/username` — the same rule the availability check, the
 * profile editor and the database trigger apply.
 */
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .superRefine((value, ctx) => {
    const problem = usernameProblem(value);
    if (problem) {
      ctx.addIssue({ code: "custom", message: usernameProblemMessage(problem) });
    }
  });

export const signInSchema = z.object({
  email: emailSchema,
  // Signing in must not reveal the password policy; only require presence.
  password: z.string().min(1, "Enter your password."),
});

export const signUpSchema = z
  .object({
    displayName: displayNameSchema,
    username: usernameSchema,
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

export type SignInInput = z.infer<typeof signInSchema>;
export type SignUpInput = z.infer<typeof signUpSchema>;
export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
