import { View } from 'react-native';

import { AuthLink, AuthScreen } from '@/components/AuthScreen';
import { useAuth } from '@/contexts/AuthContext';

export default function SignInScreen() {
  const { signIn } = useAuth();

  return (
    <View style={{ flex: 1 }}>
      <AuthScreen
        title="Sign in to HomeCart"
        subtitle="Shared lists for your household"
        submitLabel="Sign in"
        onSubmit={signIn}
        footer={
          <>
            <AuthLink href="/(auth)/sign-up">Create an account</AuthLink>
            <AuthLink href="/(auth)/reset-password">Forgot password?</AuthLink>
          </>
        }
      />
    </View>
  );
}