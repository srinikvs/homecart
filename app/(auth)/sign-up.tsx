import { AuthLink, AuthScreen } from '@/components/AuthScreen';
import { useAuth } from '@/contexts/AuthContext';

export default function SignUpScreen() {
  const { signUp } = useAuth();

  return (
    <AuthScreen
      title="Create your account"
      submitLabel="Sign up"
      onSubmit={async (email, password) =>
        (await signUp(email, password)) ? 'Check your email to confirm your account. Open the link on this device.' : undefined
      }
      footer={<AuthLink href="/(auth)/sign-in">Already have an account? Sign in</AuthLink>}
    />
  );
}
