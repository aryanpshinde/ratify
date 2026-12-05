import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { loginSchema, type LoginInput } from '@ratify/shared';
import { signIn } from '@/lib/auth-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

export function LoginForm() {
  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
    },
  });

  const { isSubmitting, errors } = form.formState;

  const onSubmit = async (values: LoginInput) => {
    try {
      const res = await signIn.email({
        email: values.email,
        password: values.password,
      });
      if (res.error) {
        form.setError('root', {
          message: res.error.message || 'Invalid email or password. Try again.',
        });
        return;
      }
    } catch {
      form.setError('root', {
        message: 'Network error. Check your connection and try again.',
      });
    }
  };

  return (
    <Card className="w-full max-w-md bg-card [--card-spacing:--spacing(6)]">
      <CardHeader>
        <CardTitle className="text-h2">Welcome back</CardTitle>
        <CardDescription>Sign in to your Ratify account</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={form.handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
          <div className="flex flex-col gap-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              aria-describedby={errors.email ? 'email-error' : undefined}
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              className="h-9"
              aria-invalid={!!errors.email}
              {...form.register('email')}
            />
            {errors.email && (
              <p id="email-error" className="text-caption text-error">
                {errors.email.message}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              aria-describedby={errors.password ? 'password-error' : undefined}
              type="password"
              autoComplete="current-password"
              className="h-9"
              aria-invalid={!!errors.password}
              {...form.register('password')}
            />
            {errors.password && (
              <p id="password-error" className="text-caption text-error">
                {errors.password.message}
              </p>
            )}
          </div>
          {errors.root?.message && (
            <p role="alert" className="text-caption text-error">
              {errors.root.message}
            </p>
          )}
          <Button type="submit" size="lg" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? 'Signing in…' : 'Sign in'}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
