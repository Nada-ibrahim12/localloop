const BASE = "http://localhost:3000";

let passed = 0;
let failed = 0;

function check(name, actual, expected) {
    const ok = actual === expected;
    if (ok) {
        passed++;
        console.log(`  ✅ ${name}: ${actual}`);
    } else {
        failed++;
        console.log(`  ❌ ${name}: expected ${expected}, got ${actual}`);
    }
}

async function req(method, path, body, token) {
    const headers = {};
    if (body) headers["Content-Type"] = "application/json";
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const res = await fetch(`${BASE}${path}`, {
        method,
        headers,
        body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: res.status, data };
}

const uniqueEmail = () => `test_${Date.now()}_${Math.random().toString(36).slice(2)}@example.com`;

async function run() {
    console.log("═══ REGISTER TESTS ═══");

    const email = uniqueEmail();
    const password = "password123";

    console.log("═══ A: register valid (201) ═══");
    let r = await req("POST", "/auth/register", {
        email,
        password,
        displayName: "Test User",
        neighborhood: "Downtown",
    });
    check("status", r.status, 201);
    check("no password_hash in response", "password_hash" in (r.data?.user || {}), false);
    console.log(`  user.id = ${r.data?.user?.id}`);

    console.log("═══ B: register duplicate (409) ═══");
    r = await req("POST", "/auth/register", {
        email,
        password,
        displayName: "Test User",
    });
    check("status", r.status, 409);

    console.log("═══ C: register missing fields (400) ═══");
    r = await req("POST", "/auth/register", { email: uniqueEmail() });
    check("status", r.status, 400);

    console.log("═══ D: register short password (400) ═══");
    r = await req("POST", "/auth/register", {
        email: uniqueEmail(),
        password: "short",
        displayName: "X",
    });
    check("status", r.status, 400);

    console.log("═══ E: register invalid email (400) ═══");
    r = await req("POST", "/auth/register", {
        email: "not-an-email",
        password: "password123",
        displayName: "X",
    });
    check("status", r.status, 400);

    console.log("\n═══ LOGIN TESTS ═══");

    console.log("═══ F: login valid (200 + token) ═══");
    r = await req("POST", "/auth/login", { email, password });
    check("status", r.status, 200);
    const token = r.data?.token;
    check("token present", typeof token, "string");
    check("token is JWT (3 segments)", token?.split(".").length, 3);
    if (token) {
        const payload = JSON.parse(Buffer.from(token.split(".")[1], "base64url").toString());
        console.log(`  decoded payload = ${JSON.stringify(payload)}`);
        check("payload has userId", "userId" in payload, true);
        check("payload has exp", "exp" in payload, true);
    }

    console.log("═══ G: login wrong password (401) ═══");
    r = await req("POST", "/auth/login", { email, password: "wrongpassword123" });
    check("status", r.status, 401);
    check("generic error message", r.data?.error, "Invalid email or password");

    console.log("═══ H: login nonexistent email (401) ═══");
    r = await req("POST", "/auth/login", {
        email: "nobody@example.com",
        password: "password123",
    });
    check("status", r.status, 401);
    check("generic error message (no user enumeration)", r.data?.error, "Invalid email or password");

    console.log(`\n═══ Results: ${passed} passed, ${failed} failed ═══`);
    process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => {
    console.error("Test runner crashed:", err);
    process.exit(1);
});