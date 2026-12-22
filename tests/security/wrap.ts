// runs one real edge function locally: fixed port, api.stripe.com replaced by an in-memory pretend Stripe
const [file, port] = Deno.args; const real = globalThis.fetch;
const S = ((globalThis as any).S = { n: 0, sessions: {} as any, idem: {} as any, busy: {} as any, log: [] as any[] });
globalThis.fetch = (async (i: any, o: any = {}) => { const u = String(i?.url ?? i);
  if (!u.startsWith("https://api.stripe.com")) return real(i, o);
  const p = u.slice(26).split("?")[0], b = Object.fromEntries(new URLSearchParams(String(o.body ?? ""))), k = new Headers(o.headers).get("Idempotency-Key"); S.log.push({ m: o.method, p, b, k });
  const J = (x: any, s = 200) => new Response(JSON.stringify(x), { status: s });
  if (p.startsWith("prices/")) return J({ id: p.slice(7), type: "recurring" });
  if (p === "checkout/sessions" && o.method === "POST") { if (k && S.busy[k]) return J({ error: { type: "idempotency_error", code: "idempotency_key_in_use", message: "in use" } }, 409); if (k && S.idem[k]) return J(S.idem[k]); if (k) { S.busy[k] = 1; await new Promise((r) => setTimeout(r, 150)); delete S.busy[k]; } const id = "cs_test_" + (++S.n); const meta: any = {}; for (const [a, v] of Object.entries(b)) { const m = /^metadata\[(\w+)\]$/.exec(a); if (m) meta[m[1]] = v; }
    const s: any = S.sessions[id] = { id, url: "https://checkout.stripe.test/" + id, status: "open", payment_status: "unpaid", amount_total: Number(b["line_items[0][price_data][unit_amount]"] ?? 0), metadata: meta, success_url: b.success_url }; if (k) S.idem[k] = s; return J(s); }
  let m = /^checkout\/sessions\/(\w+)\/expire$/.exec(p); if (m) { const s = S.sessions[m[1]]; if (s.status !== "open") return J({ error: { message: "not open" } }, 400); s.status = "expired"; return J(s); }
  m = /^checkout\/sessions\/(\w+)$/.exec(p); if (m) return S.sessions[m[1]] ? J(S.sessions[m[1]]) : J({ error: { message: "none" } }, 404);
  if (p === "billing_portal/sessions") return J({ url: "https://billing.stripe.test/", return_url: b.return_url });
  return J({ id: "x" });
}) as any;
const ds = Deno.serve; (Deno as any).serve = (h: any) => ds({ port: Number(port), hostname: "127.0.0.1", onListen() {} }, async (r: Request) => {
  const u = new URL(r.url); if (u.pathname === "/_pay") { const s = S.sessions[u.searchParams.get("id")!]; if (s.status !== "open") return new Response("refused:" + s.status); s.status = "complete"; s.payment_status = "paid"; return new Response("paid"); }
  if (u.pathname === "/_log") return new Response(JSON.stringify(S)); return h(r); });
await import(file);
