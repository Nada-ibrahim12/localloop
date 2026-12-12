const BASE = "http://localhost:3000";

let passed = 0;
let failed = 0;

function check(name, actual, expected) {
    const ok = actual === expected;
    if (ok) { passed++; console.log(`  ✅ ${name}: ${actual}`); }
    else { failed++; console.log(`  ❌ ${name}: expected ${expected}, got ${actual}`); }
}

async function req(method, path, body, token) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(`${BASE}${path}`, {
        method, headers,
        body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: res.status, data };
}

const uniqueEmail = () => `u_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;

async function registerAndLogin(displayName) {
    const email = uniqueEmail();
    const password = "password123";
    await req("POST", "/auth/register", { email, password, displayName, neighborhood: "X" });
    const login = await req("POST", "/auth/login", { email, password });
    return login.data.token;
}

async function run() {
    console.log("═══ SETUP: two users ═══");
    const tokenA = await registerAndLogin("User A");
    const tokenB = await registerAndLogin("User B");
    console.log(`  user A token: ${tokenA ? "✅" : "❌"}`);
    console.log(`  user B token: ${tokenB ? "✅" : "❌"}`);

    console.log("\n═══ 1: unauthenticated create (401) ═══");
    let r = await req("POST", "/listings", {
        title: "X", type: "tool", description: "Y", ownerName: "Z",
    });
    check("status", r.status, 401);

    console.log("═══ 2: create as A (201) ═══");
    r = await req("POST", "/listings", {
        title: "A's Drill", type: "tool", description: "A's tool", ownerName: "User A",
    }, tokenA);
    check("status", r.status, 201);
    const listingId = r.data?.listing?.id;
    console.log(`  listing id = ${listingId}`);
    console.log(`  owner_id = ${r.data?.listing?.owner_id}`);

    console.log("═══ 3: A can PATCH own listing (200) ═══");
    r = await req("PATCH", `/listings/${listingId}`, { title: "Updated Title" }, tokenA);
    check("status", r.status, 200);

    console.log("═══ 4: B CANNOT PATCH A's listing (403) ═══");
    r = await req("PATCH", `/listings/${listingId}`, { title: "Hacked" }, tokenB);
    check("status", r.status, 403);

    console.log("═══ 5: B CANNOT DELETE A's listing (403) ═══");
    r = await req("DELETE", `/listings/${listingId}`, null, tokenB);
    check("status", r.status, 403);

    console.log("═══ 6: A CAN DELETE own listing (204) ═══");
    r = await req("DELETE", `/listings/${listingId}`, null, tokenA);
    check("status", r.status, 204);

    console.log(`\n═══ Results: ${passed} passed, ${failed} failed ═══`);
    process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => { console.error(err); process.exit(1); });