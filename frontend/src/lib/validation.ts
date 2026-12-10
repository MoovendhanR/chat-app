import { z } from 'zod';

export const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

export const loginSchema = z.object({
  username: z.string().trim().min(1, 'Enter your username'),
  password: z.string().min(1, 'Enter your password'),
});

export const signupSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Name must be at least 2 characters').max(50, 'Name is too long'),
    username: z
      .string()
      .trim()
      .toLowerCase()
      .regex(USERNAME_RE, '3–20 characters: lowercase letters, numbers or _'),
    password: z.string().min(8, 'Use at least 8 characters').max(128, 'Password is too long'),
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, { path: ['confirmPassword'], message: "Passwords don't match" });

export const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Name must be at least 2 characters').max(50, 'Name is too long'),
  bio: z.string().trim().max(160, 'Keep your bio under 160 characters'),
});

export type FieldErrors<T> = Partial<Record<keyof T & string, string>>;

/** Runs a zod schema and returns either parsed data or the first error per field. */
export function validate<S extends z.ZodTypeAny>(
  schema: S,
  values: unknown,
): { ok: true; data: z.infer<S> } | { ok: false; errors: Record<string, string> } {
  const result = schema.safeParse(values);
  if (result.success) return { ok: true, data: result.data };
  const errors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const key = issue.path.join('.');
    if (key && !errors[key]) errors[key] = issue.message;
  }
  return { ok: false, errors };
}
