import { z } from "zod";

/**
 * Notification settings input validation.
 *
 * The four switches are the whole payload: each is a plain boolean and the
 * server action re-derives the member from the session, so nothing else a
 * client could send is ever trusted.
 */
export const notificationPreferencesSchema = z.object({
  meetupUpdates: z.boolean(),
  socialActivity: z.boolean(),
  communityActivity: z.boolean(),
  productUpdates: z.boolean(),
});

export type NotificationPreferencesInput = z.infer<typeof notificationPreferencesSchema>;

/**
 * A Web Push subscription as the Push API hands it to the page: an https
 * endpoint plus the two encryption keys. The endpoint length and key names
 * mirror the CHECK constraints in 0078 so a malformed payload fails here
 * rather than at the database.
 */
export const pushSubscriptionSchema = z.object({
  endpoint: z
    .string()
    .min(20)
    .max(2000)
    .regex(/^https:\/\//, "Push endpoints are always https"),
  keys: z.object({
    p256dh: z.string().min(1).max(512),
    auth: z.string().min(1).max(512),
  }),
  userAgent: z.string().max(512).nullable().optional(),
});

export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;
