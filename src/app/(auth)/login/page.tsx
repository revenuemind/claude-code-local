import { redirect } from 'next/navigation';
import { isLocal } from '@/lib/rm/local';
import { AuthForm } from '../AuthForm';

export const dynamic = 'force-dynamic';

export default function LoginPage() { if (isLocal()) redirect('/enter'); return <AuthForm mode="login" />; }
