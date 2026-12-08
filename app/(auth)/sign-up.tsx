import { View } from 'react-native';

import { AuthLink, AuthScreen } from '@/components/AuthScreen';
import { useAuth } from '@/contexts/AuthContext';

export default function SignUpScreen() {
  const { signUp } = useAuth();

  return (
    <View style={{ flex: 1 }}>
      <AuthScreen
        title="Create your account"
        submitLabel="Sign up"
        onSubmit={signUp}
        footer={<AuthLink href="/(auth)/sign-in">Already have an account? Sign in</AuthLink>}
      />
    </View>
  );
}