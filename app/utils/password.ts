/**
 * The local password policy, as the backend checks it (BE `services/auth/passwords.py`): the
 * same messages, so a form can name the problem under the field before sending anything.
 */
export const PASSWORD_MIN_LENGTH = 12

/** Why `value` is not an acceptable new password, or undefined. */
export function passwordProblem(value: string): string | undefined {
  if (value.length < PASSWORD_MIN_LENGTH) return `Use at least ${PASSWORD_MIN_LENGTH} characters.`
  if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) return 'Use both letters and digits.'
  return undefined
}
