/**
 * FormData readers.
 *
 * Every Server Action in Tribly reads its input from FormData, and every one of
 * them has to cope with a field that is absent, repeated (a checkbox group) or
 * not a string at all (a file part). These two helpers make that explicit once,
 * instead of each feature writing its own `typeof value === "string"` dance.
 *
 * Nothing here validates: the value still goes through the feature's Zod schema,
 * which is what produces the message a member reads.
 */

/** A single field, or `""` when it is missing or is not text. */
export function formValue(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

/** Every value of a repeated field, ignoring anything that is not text. */
export function formList(formData: FormData, key: string): string[] {
  return formData.getAll(key).filter((value): value is string => typeof value === "string");
}
