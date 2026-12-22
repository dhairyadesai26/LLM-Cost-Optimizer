import { z } from "zod";

export const passwordMinimum = 15;
export const passwordMaximum = 128;
export const credentials = z.strictObject({
  action: z.enum(["signup", "login"]),
  email: z.string().trim().max(254).toLowerCase().pipe(z.email()),
  password: z
    .string()
    .max(passwordMaximum)
    .refine((value) => Array.from(value).length >= passwordMinimum && value.trim().length > 0),
});
export type Credentials = z.infer<typeof credentials>;
