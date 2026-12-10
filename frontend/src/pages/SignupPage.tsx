import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AtSign, KeyRound, User } from 'lucide-react';
import { AuthLayout } from '@/components/auth/AuthLayout';
import { FormAlert } from '@/components/auth/FormAlert';
import { PasswordInput } from '@/components/auth/PasswordInput';
import { Button, Input } from '@/components/ui';
import { useSignup } from '@/hooks/useAuth';
import { errorMessage, isApiError } from '@/lib/api';
import { signupSchema, validate } from '@/lib/validation';

const empty = { fullName: '', username: '', password: '', confirmPassword: '' };

export function SignupPage() {
  const signup = useSignup();
  const [values, setValues] = useState(empty);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const set = (key: keyof typeof empty) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = key === 'username' ? e.target.value.toLowerCase() : e.target.value;
    setValues((v) => ({ ...v, [key]: value }));
    if (errors[key]) setErrors(({ [key]: _, ...rest }) => rest);
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const result = validate(signupSchema, values);
    if (!result.ok) {
      setErrors(result.errors);
      return;
    }
    setErrors({});
    signup.mutate(result.data, {
      onError: (err) => {
        if (!isApiError(err)) return;
        const fields = err.fieldErrors;
        if (err.status === 409 && !fields.username) fields.username = err.message || 'That username is taken';
        setErrors(fields);
      },
    });
  };

  // Field-level server errors are shown inline; only show the banner for anything else.
  const showBanner = signup.error && !(isApiError(signup.error) && Object.keys(errors).length > 0);

  return (
    <AuthLayout
      title="Create your account"
      subtitle="It takes less than a minute."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-medium text-accent hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4" aria-label="Create account">
        {showBanner && <FormAlert>{errorMessage(signup.error)}</FormAlert>}
        <Input
          label="Full name"
          name="fullName"
          autoComplete="name"
          leftIcon={<User className="h-4 w-4" />}
          value={values.fullName}
          onChange={set('fullName')}
          error={errors.fullName}
          autoFocus
        />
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
          hint="3–20 characters: lowercase letters, numbers or _"
        />
        <PasswordInput
          label="Password"
          name="password"
          autoComplete="new-password"
          leftIcon={<KeyRound className="h-4 w-4" />}
          value={values.password}
          onChange={set('password')}
          error={errors.password}
          hint="At least 8 characters"
        />
        <PasswordInput
          label="Confirm password"
          name="confirmPassword"
          autoComplete="new-password"
          leftIcon={<KeyRound className="h-4 w-4" />}
          value={values.confirmPassword}
          onChange={set('confirmPassword')}
          error={errors.confirmPassword}
        />
        <Button type="submit" size="lg" className="w-full" loading={signup.isPending}>
          Create account
        </Button>
      </form>
    </AuthLayout>
  );
}
