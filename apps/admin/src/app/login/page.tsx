import LoginForm from './LoginForm';
export const metadata = { title: 'Sign in' };

export default function Login({ searchParams }: { searchParams: { next?: string; denied?: string } }) {
  return (
    <main className="login">
      <section className="login-art">
        <div className="brand-row"><span className="mark">TD</span>Tamale Delivery</div>
        <h1 className="display">Dispatch, for Tamale.</h1>
        <div className="tick" aria-hidden="true">
          <div style={{ ['--r' as any]: '-2deg' }}>🛵 Kofi accepted · Choggu → Central Market</div>
          <div style={{ ['--r' as any]: '1.5deg' }}>✅ Delivered to Ama · code matched</div>
          <div style={{ ['--r' as any]: '-1deg' }}>📞 New phone order · Lamashegu</div>
        </div>
      </section>
      <section className="login-form">
        <LoginForm next={searchParams.next || '/'} denied={!!searchParams.denied} />
      </section>
    </main>
  );
}
