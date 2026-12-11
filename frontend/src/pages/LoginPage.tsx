import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AtSign, KeyRound } from 'lucide-react';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { FormAlert } from '@/components/auth/FormAlert';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Button, Input } from '@/components/ui';
import { useLogin } from '@/hooks/useAuth';
import { errorMessage, isApiError } from '@/lib/api';
import { loginSchema, validate } from '@/lib/validation';

export function LoginPage() {
  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to pick up where you left off."
      footer={
        <>
          New to Relay?{' '}
          <Link to="/signup" className="font-medium text-accent hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <LoginForm />
    </AuthLayout>
  );
}

export function LoginForm() {
  const login = useLogin();
  const [values, setValues] = useState({ username: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = (key: keyof typeof values) => (e: React.ChangeEvent<HTMLInputElement>) => {
    setValues((v) => ({ ...v, [key]: e.target.value }));
    if (errors[key]) setErrors(({ [key]: _, ...rest }) => rest);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const result = validate(loginSchema, values);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    login.mutate(result.data, {
      onError: (err) => {
        if (isApiError(err)) setErrors(err.fieldErrors);
      },
    });
  };

  const serverError = login.error
    ? isApiError(login.error) && login.error.status === 401
      ? 'Incorrect username or password.'
      : errorMessage(login.error)
    : null;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4" aria-label="Sign in">
      {serverError && <FormAlert>{serverError}</FormAlert>}
      <Input
        label="Username"
        name="username"
        autoComplete="username"
        autoCapitalize="none"
        spellCheck={false}
        leftIcon={<AtSign className="h-4 w-4" />}
        value={values.username}
        onChange={set('username')}
        error={errors.username}
        autoFocus
      />
      <PasswordInput
        label="Password"
        name="password"
        autoComplete="current-password"
        leftIcon={<KeyRound className="h-4 w-4" />}
        value={values.password}
        onChange={set('password')}
        error={errors.password}
      />
      <Button type="submit" size="lg" className="w-full" loading={login.isPending}>
        Sign in
      </Button>
    </form>
  );
}
