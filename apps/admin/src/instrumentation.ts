/* If the machine's DNS can't resolve a host (flaky or stale local resolvers are common), retry the
   lookup against public resolvers so the console's server keeps reaching Supabase. */
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { installDnsFallback } = await import('./instrumentation-node');
    installDnsFallback();
  }
}
