import type { Metadata } from 'next';
import { RegisterForm } from '@/components/auth/register-form';

export const metadata: Metadata = {
  title: 'Create your account',
  description: 'Join DevLink and start publishing.',
};

export default function RegisterPage() {
  return <RegisterForm />;
}
