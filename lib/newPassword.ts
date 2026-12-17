/** Supabase Auth's default minimum. The server may enforce more and says so. */
export const MIN_PASSWORD_LENGTH = 6;

export type NewPasswordErrors = { password?: string; confirm?: string };

export function validateNewPassword(password: string, confirm: string): NewPasswordErrors {
  const errors: NewPasswordErrors = {};
  if (password.length < MIN_PASSWORD_LENGTH) errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  if (confirm !== password) errors.confirm = 'Passwords do not match.';
  return errors;
}
