import type { Metadata } from 'next';
import { RegisterForm } from '../register/register-form';

export const metadata: Metadata = { title: 'Вход | Video CRM' };

export default function LoginPage() {
  return <RegisterForm mode="login" />;
}
