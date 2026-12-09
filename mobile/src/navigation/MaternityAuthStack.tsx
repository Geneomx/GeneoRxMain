import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MaternalWelcomeScreen } from '@/screens/maternity/MaternalWelcomeScreen';
import { MaternalLoginScreen, MaternalRegisterScreen } from '@/screens/maternity/MaternalAuthScreens';
import { ForgotPasswordScreen } from '@/screens/ForgotPasswordScreen';
import { ResetPasswordScreen } from '@/screens/ResetPasswordScreen';

/** Signed-out screens for GeneoRx Maternal. Password reset reuses the shared screens (one account system). */
export type MaternityAuthParamList = {
  MaternalWelcome: undefined;
  Login: undefined;
  MaternalRegister: undefined;
  ForgotPassword: undefined;
  ResetPassword: { token: string; email: string };
};

const Stack = createNativeStackNavigator<MaternityAuthParamList>();

export const MaternityAuthStack: React.FC = () => (
  <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="MaternalWelcome" component={MaternalWelcomeScreen} />
    <Stack.Screen name="Login" component={MaternalLoginScreen} />
    <Stack.Screen name="MaternalRegister" component={MaternalRegisterScreen} />
    <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen as React.ComponentType<object>} />
    <Stack.Screen name="ResetPassword" component={ResetPasswordScreen as React.ComponentType<object>} />
  </Stack.Navigator>
);
