export type CredentialErrors = {
  email?: string;
  password?: string;
};

export type CredentialValidation = {
  valid: boolean;
  errors: CredentialErrors;
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateCredentials(email: string, password: string): CredentialValidation {
  const errors: CredentialErrors = {};
  const trimmedEmail = email.trim();

  if (trimmedEmail.length === 0) {
    errors.email = 'Enter your email address.';
  } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = 'Enter a valid email address.';
  }

  if (password.length === 0) {
    errors.password = 'Enter your password.';
  }

  return { valid: Object.keys(errors).length === 0, errors };
}
