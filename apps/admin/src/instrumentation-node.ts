/* Node-only part of instrumentation.ts: public-DNS fallback for failed lookups. */
import dns from 'dns';

export function installDnsFallback() {
  const resolver = new dns.promises.Resolver({ timeout: 2500, tries: 2 });
  resolver.setServers(['1.1.1.1', '8.8.8.8']);
  const cache = new Map<string, { addr: string; until: number }>();
  const original = dns.lookup as any;
  (dns as any).lookup = function patched(host: string, options: any, cb?: any) {
    if (typeof options === 'function') { cb = options; options = {}; }
    const opts = typeof options === 'number' ? { family: options } : options || {};
    original.call(dns, host, opts, (err: any, address: any, family: any) => {
      if (!err || !['ENOTFOUND', 'EAI_AGAIN'].includes(err.code)) return cb(err, address, family);
      const hit = cache.get(host);
      const reply = (addr: string) => (opts.all ? cb(null, [{ address: addr, family: 4 }]) : cb(null, addr, 4));
      if (hit && hit.until > Date.now()) return reply(hit.addr);
      resolver.resolve4(host).then((list) => { cache.set(host, { addr: list[0], until: Date.now() + 5 * 60_000 }); reply(list[0]); }, () => cb(err, address, family));
    });
  };
}
