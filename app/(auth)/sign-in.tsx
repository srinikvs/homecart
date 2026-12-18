import { AuthLink, AuthScreen } from '@/components/AuthScreen';
import { useAuth } from '@/contexts/AuthContext';

export default function SignInScreen() {
  const { signIn } = useAuth();

  return (
    <AuthScreen
      title="Sign in to RestockBuddy"
      submitLabel="Sign in"
      onSubmit={signIn}
      footer={
        <>
          <AuthLink href="/(auth)/sign-up">Create an account</AuthLink>
          <AuthLink href="/(auth)/reset-password">Forgot password?</AuthLink>
        </>
      }
    />
  );
}
