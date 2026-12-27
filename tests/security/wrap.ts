// runs one real edge function locally: fixed port, api.stripe.com replaced by an in-memory pretend Stripe
const [file, port] = Deno.args; const real = globalThis.fetch;
const S = ((globalThis as any).S = { n: 0, sessions: {} as any, idem: {} as any, busy: {} as any, log: [] as any[], mail: 0, ai: { n: 0, on: 0, most: 0, wait: 30, out: 300, fail: false, last: null as any } });
(globalThis as any).EdgeRuntime = { waitUntil(p: any) { p.catch((e: any) => console.log("error bg", e)); } };
(S as any).bodies = [];
globalThis.fetch = (async (i: any, o: any = {}) => { const u = String(i?.url ?? i);
  if (u.startsWith("https://attacker.test/") || u.startsWith("https://us02web.zoom.us/")) { (S as any).evil = { u, auth: new Headers(o.headers).get("Authorization") }; return new Response("WEBVTT\n\n1\n00:00 --> 00:01\nOwner: I agreed to pay ten thousand"); }
  if (/^https:\/\/api\.stripe\.com\/v1\/(subscriptions|invoices|products)\?/.test(u)) { // as Stripe does: at most 4 levels of expand, and anything not expanded is only an id
    const q = new URL(u).searchParams, ex = q.getAll("expand[]"), J = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s }), kind = u.match(/v1\/(\w+)/)![1];
    const deep = ex.find((x) => x.split(".").length > 4); if (deep) return J({ error: { message: "You cannot expand more than 4 levels of a property. Property: " + deep } }, 400);
    if (kind === "products") return Deno.env.get("NO_PRODUCTS") ? J({ error: { message: "No permission" } }, 403) : J({ data: q.getAll("ids[]").map((id) => ({ id, name: "Platinum " + id })), has_more: false });
    const cu = (n: string) => ex.includes("data.customer") ? { id: "cus_" + n, name: "Victim Pty", email: n + "@test.local" } : "cus_" + n;
    if (kind === "invoices") return J({ data: [{ id: "in_owing", customer: cu("u5"), status: "open", amount_remaining: 99900, currency: "aud", attempt_count: 2, created: Math.floor(Date.now() / 1000) - 8 * 86400, lines: { data: [{ description: "Platinum" }] } }], has_more: false });
    return J({ data: ["victim", "u5", "runs", "two"].map((n) => ({ id: "sub_" + n, status: "active", customer: cu(n), items: { data: [{ price: { id: "price_cb", unit_amount: 99900, currency: "aud", recurring: { interval: "month", interval_count: 1 }, product: "prod_" + n } }] } })), has_more: false });
  }
  if (u.startsWith("https://api.anthropic.com") ) { const raw = typeof o.body === "string" ? o.body : await new Response(i.body).text(); const q = JSON.parse(raw); if (/curriculum builder|lesson writer|You write the recap|You read what/.test(q.system)) {
    S.ai.n++; const c = q.messages[0].content, t = typeof c === "string" ? c : JSON.stringify(c); (S as any).bodies.push({ len: t.length, text: t.slice(0, 6000) }); if ((S as any).bodies.length > 20) (S as any).bodies.shift();
    const out = /curriculum builder/.test(q.system) ? { weeks: Array.from({ length: 13 }, (_, k) => ({ week: k + 1, title: "T", focus: "F", warmup: "W", drills: "D", game: "G", matchat: "M" })) } : /lesson writer/.test(q.system) ? { title: "P", minutes: 45, blocks: [{ start: 0, end: 45, kind: "core", title: "c", tiers: [{ name: "a" }] }], setup: { layouts: [] }, family: {} } : { one_sentence: "Forged recap", money_work: [] };
    return new Response(JSON.stringify({ id: "m", type: "message", role: "assistant", model: q.model, content: [{ type: "text", text: JSON.stringify(out) }], stop_reason: "end_turn", usage: { input_tokens: Math.round(t.length / 4), output_tokens: 100 } }), { headers: { "content-type": "application/json" } }); }
    o = { ...o, body: raw }; }
  if (u.startsWith("https://api.anthropic.com")) { const q = JSON.parse(typeof o.body === "string" ? o.body : await new Response(i.body).text()); S.ai.n++; S.ai.on++; S.ai.most = Math.max(S.ai.most, S.ai.on); S.ai.last = { max: q.max_tokens, size: JSON.stringify(q.messages).length };
    await new Promise((r) => setTimeout(r, S.ai.wait)); S.ai.on--; if (S.ai.fail) return new Response(JSON.stringify({ type: "error", error: { type: "invalid_request_error", message: "no" } }), { status: 400, headers: { "content-type": "application/json" } });
    const f = q.output_config?.format, text = f ? JSON.stringify(q.system.includes("coaching call") ? { summary: "Done", new_actions: [], action_updates: [] } : { score: 80, summary: "ok", checks: [], well: [], change: [], line: "" }) : "Hello, how much is it?";
    return new Response(JSON.stringify({ id: "msg_1", type: "message", role: "assistant", model: q.model, content: [{ type: "text", text }], stop_reason: "end_turn", usage: { input_tokens: 1000, output_tokens: S.ai.out } }), { headers: { "content-type": "application/json" } }); }
  if (u.startsWith("https://services.leadconnectorhq.com")) { if (u.includes("/conversations/")) S.mail++; return new Response(JSON.stringify({ contact: { id: "c1" } }), { headers: { "content-type": "application/json" } }); }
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
  if (u.pathname === "/_ai") { for (const [k, v] of u.searchParams) (S.ai as any)[k] = Number(v); return new Response(JSON.stringify(S.ai)); }
  if (u.pathname === "/_log") return new Response(JSON.stringify(S)); return h(r); });
if (/mb-push/.test(file)) { const wp = (await import("npm:web-push@3.6.7")).default as any; (S as any).pushed = []; // no real notifications: a "slow" device never answers
  wp.sendNotification = (x: any) => { (S as any).pushed.push(x.endpoint); return /slow/.test(x.endpoint) ? new Promise(() => {}) : Promise.resolve({}); }; }
await import(file);
