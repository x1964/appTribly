import { z } from "zod";

const itemSchema = z.object({
  title: z.string().trim().min(1).max(80),
  emoji: z.string().trim().min(1).max(8).default("✓"),
});

export const checkInFormSchema = z.object({
  checkInId: z.string().uuid().optional().or(z.literal("")),
  checkInDate: z.string().date(),
  note: z.string().trim().max(2000).optional().or(z.literal("")),
  visibility: z.enum(["everyone", "friends", "only_me"]),
  items: z
    .array(itemSchema)
    .min(1, "Add at least one activity.")
    .max(8, "You can add up to eight activities."),
});

export const favoriteSchema = z.object({ checkInId: z.string().uuid(), favorite: z.boolean() });

export const friendFavoriteSchema = z.object({ friendId: z.string().uuid(), favorite: z.boolean() });

export const reminderSchema = z.object({
  enabled: z.boolean(),
  firstReminderTime: z.string().regex(/^\d{2}:\d{2}$/),
  secondReminderTime: z.string().regex(/^\d{2}:\d{2}$/),
  timezone: z.string().trim().min(1).max(80),
});

export type CheckInFormValues = z.infer<typeof checkInFormSchema>;
