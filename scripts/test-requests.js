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

const uniq = () => `${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;

async function registerAndLogin(displayName) {
    const email = uniq();
    const password = "password123";
    await req("POST", "/auth/register", { email, password, displayName });
    const login = await req("POST", "/auth/login", { email, password });
    return login.data.token;
}

async function createListing(token, ownerName) {
    const r = await req("POST", "/listings", {
        title: "Drill", type: "tool", description: "18V", ownerName,
    }, token);
    return r.data.listing.id;
}

async function run() {
    console.log("═══ SETUP: owner, requester, outsider ═══");
    const ownerToken = await registerAndLogin("Owner");
    const requesterToken = await registerAndLogin("Requester");
    const outsiderToken = await registerAndLogin("Outsider");

    const listingId = await createListing(ownerToken, "Owner");
    console.log(`  listing = ${listingId}`);

    console.log("\n═══ 1: owner cannot request own listing (400) ═══");
    let r = await req("POST", `/listings/${listingId}/requests`, { dueDate: "2026-12-20" }, ownerToken);
    check("status", r.status, 400);

    console.log("═══ 2: requester creates request (201) ═══");
    r = await req("POST", `/listings/${listingId}/requests`, { dueDate: "2026-12-20" }, requesterToken);
    check("status", r.status, 201);
    const requestId = r.data?.request?.id;
    console.log(`  request = ${requestId}`);
    check("status is pending", r.data?.request?.status, "pending");
    console.log(`  owner_id = ${r.data?.request?.owner_id}`);

    console.log("═══ 3: duplicate request rejected (409) ═══");
    r = await req("POST", `/listings/${listingId}/requests`, { dueDate: "2026-12-21" }, requesterToken);
    check("status", r.status, 409);

    console.log("═══ 4: outsider cannot approve (403) ═══");
    r = await req("PATCH", `/requests/${requestId}/status`, { status: "approved" }, outsiderToken);
    check("status", r.status, 403);

    console.log("═══ 5: requester cannot approve own request (403) ═══");
    r = await req("PATCH", `/requests/${requestId}/status`, { status: "approved" }, requesterToken);
    check("status", r.status, 403);

    console.log("═══ 6: owner approves (200) ═══");
    r = await req("PATCH", `/requests/${requestId}/status`, { status: "approved" }, ownerToken);
    check("status", r.status, 200);
    check("new status", r.data?.request?.status, "approved");

    console.log("═══ 7: cannot approve twice (400) ═══");
    r = await req("PATCH", `/requests/${requestId}/status`, { status: "approved" }, ownerToken);
    check("status", r.status, 400);

    console.log("═══ 8: cannot jump approved→returned (400) ═══");
    r = await req("PATCH", `/requests/${requestId}/status`, { status: "returned" }, ownerToken);
    check("status", r.status, 400);

    console.log("═══ 9: requester marks active (200) ═══");
    r = await req("PATCH", `/requests/${requestId}/status`, { status: "active" }, requesterToken);
    check("status", r.status, 200);
    check("new status", r.data?.request?.status, "active");

    console.log("═══ 10: owner marks returned (200) ═══");
    r = await req("PATCH", `/requests/${requestId}/status`, { status: "returned" }, ownerToken);
    check("status", r.status, 200);
    check("new status", r.data?.request?.status, "returned");
    check("resolved_at set", typeof r.data?.request?.resolved_at, "string");

    console.log("═══ 11: cannot transition from terminal (400) ═══");
    r = await req("PATCH", `/requests/${requestId}/status`, { status: "approved" }, ownerToken);
    check("status", r.status, 400);

    console.log("═══ 12: invalid target status (400) ═══");
    r = await req("PATCH", `/requests/${requestId}/status`, { status: "weird" }, ownerToken);
    check("status", r.status, 400);

    console.log("═══ 13: nonexistent request (404) ═══");
    r = await req("PATCH", `/requests/00000000-0000-0000-0000-000000000000/status`, { status: "approved" }, ownerToken);
    check("status", r.status, 404);

    console.log(`\n═══ Results: ${passed} passed, ${failed} failed ═══`);
    process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => { console.error(err); process.exit(1); });