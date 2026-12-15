'use client';
import { useFormState, useFormStatus } from 'react-dom';
import { signIn, type Result } from '@/lib/actions';

function Submit() {
  const { pending } = useFormStatus();
  return <button className="btn lg block" disabled={pending}>{pending ? 'Signing in…' : 'Sign in'}</button>;
}

export default function LoginForm({ next, denied }: { next: string; denied: boolean }) {
  const [state, action] = useFormState<Result | null, FormData>(signIn, null);
  const error = state && !state.ok ? state.error : denied ? 'This account doesn’t have console access.' : '';
  return (
    <form action={action}>
      <div>
        <h2 className="display h1" style={{ marginBottom: 8 }}>Welcome back.</h2>
        <p className="muted" style={{ margin: 0 }}>Staff sign-in for dispatchers and admins.</p>
      </div>
      <input type="hidden" name="next" value={next} />
      <label className="field"><span className="label">Work email</span>
        <input className="input" name="email" type="email" autoComplete="username" required autoFocus /></label>
      <label className="field"><span className="label">Password</span>
        <input className="input" name="password" type="password" autoComplete="current-password" required /></label>
      {error && <div className="err" role="alert">{error}</div>}
      <Submit />
      <p className="hint" style={{ margin: 0 }}>No account? An admin adds staff under Settings. Every action you take here is recorded.</p>
    </form>
  );
}
