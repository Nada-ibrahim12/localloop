const BASE = "http://localhost:3000";
const VALID_UUID = "00000000-0000-0000-0000-000000000000";

let passed = 0;
let failed = 0;

function check(name, actualStatus, expectedStatus) {
    const ok = actualStatus === expectedStatus;
    if (ok) {
        passed++;
        console.log(`  ✅ ${name}: ${actualStatus}`);
    } else {
        failed++;
        console.log(`  ❌ ${name}: expected ${expectedStatus}, got ${actualStatus}`);
    }
}

async function req(method, path, body) {
    const res = await fetch(`${BASE}${path}`, {
        method,
        headers: body ? { "Content-Type": "application/json" } : {},
        body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    return { status: res.status, data };
}

async function run() {
    console.log("═══ Test 1: GET /listings (status only) ═══");
    let r = await req("GET", "/listings");
    check("status", r.status, 200);
    console.log(`  count = ${r.data.length} (not asserted — depends on current DB state)`);

    console.log("═══ Test 2: POST valid listing (201) ═══");
    r = await req("POST", "/listings", {
        title: "Camping Tent",
        type: "tool",
        description: "2-person tent",
        ownerName: "Sara",
    });
    check("status", r.status, 201);
    const newId = r.data.listing.id;
    console.log(`  new id = ${newId}`);

    console.log("═══ Test 3: POST missing fields (400) ═══");
    r = await req("POST", "/listings", { title: "Broken" });
    check("status", r.status, 400);

    console.log("═══ Test 4: POST invalid type (400) ═══");
    r = await req("POST", "/listings", {
        title: "X", type: "weapon", description: "Y", ownerName: "Z",
    });
    check("status", r.status, 400);

    console.log("═══ Test 5: GET /listings after POST ═══");
    r = await req("GET", "/listings");
    check("status", r.status, 200);
    console.log(`  count = ${r.data.length}`);

    console.log("═══ Test 6: PATCH title only (200) ═══");
    r = await req("PATCH", `/listings/${newId}`, { title: "4-Person Tent" });
    check("status", r.status, 200);
    const updated = r.data.listing;
    console.log(`  title = ${updated.title}, type = ${updated.type} (should be "tool")`);

    console.log("═══ Test 7: PATCH forbidden id (400) ═══");
    r = await req("PATCH", `/listings/${newId}`, { id: "hacked", title: "Hacked" });
    check("status", r.status, 400);

    console.log("═══ Test 8: PATCH invalid type (400) ═══");
    r = await req("PATCH", `/listings/${newId}`, { type: "weapon" });
    check("status", r.status, 400);

    // ── NEW: malformed vs nonexistent ids ──
    console.log("═══ Test 9: PATCH malformed id (400) ═══");
    r = await req("PATCH", "/listings/nope", { title: "X" });
    check("status", r.status, 400);

    console.log("═══ Test 9b: PATCH valid-but-nonexistent uuid (404) ═══");
    r = await req("PATCH", `/listings/${VALID_UUID}`, { title: "X" });
    check("status", r.status, 404);

    console.log("═══ Test 9c: GET malformed id (400) ═══");
    r = await req("GET", "/listings/nope");
    check("status", r.status, 400);

    console.log("═══ Test 9d: GET valid-but-nonexistent uuid (404) ═══");
    r = await req("GET", `/listings/${VALID_UUID}`);
    check("status", r.status, 404);

    console.log("═══ Test 9e: DELETE malformed id (400) ═══");
    r = await req("DELETE", "/listings/nope");
    check("status", r.status, 400);

    console.log("═══ Test 9f: DELETE valid-but-nonexistent uuid (404) ═══");
    r = await req("DELETE", `/listings/${VALID_UUID}`);
    check("status", r.status, 404);

    console.log("═══ Test 10: DELETE valid id (204) ═══");
    r = await req("DELETE", `/listings/${newId}`);
    check("status", r.status, 204);

    console.log("═══ Test 11: GET /listings after DELETE ═══");
    r = await req("GET", "/listings");
    check("status", r.status, 200);
    console.log(`  count = ${r.data.length} (should be one less than Test 5)`);

    console.log("═══ Test 12: DELETE same id again (404) ═══");
    r = await req("DELETE", `/listings/${newId}`);
    check("status", r.status, 404);

    console.log(`\n═══ Results: ${passed} passed, ${failed} failed ═══`);
    process.exit(failed > 0 ? 1 : 0);
}

run().catch(err => {
    console.error("Test runner crashed:", err);
    process.exit(1);
});