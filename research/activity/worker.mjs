// One row per UTC day. Only these literal column names can enter the SQL.
const columns = new Map([
  ["load","page_loads"], ["market","free_agents"], ["player","player_fits"],
  ["roster","organization_roster"], ["system","compare_systems"],
  ["target","organization_targets"], ["international","international"],
  ["transactions","transactions"], ["profile","profile_opens"]
]);

function empty(status) {
  return new Response(null,{status,headers:{"Cache-Control":"no-store"}});
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/activity/")) {
      if (!["GET","HEAD"].includes(request.method)) return empty(405);
      return env.ASSETS ? env.ASSETS.fetch(request) : empty(404);
    }
    const column = columns.get(url.pathname.slice("/activity/".length));
    if (!column || url.search || request.method !== "POST") return empty(404);
    const headers = request.headers;
    if (headers.get("Origin") !== url.origin || headers.get("Sec-Fetch-Site") !== "same-origin") {
      return empty(403);
    }
    if (headers.get("Sec-GPC") === "1" || headers.get("DNT") === "1") return empty(204);
    if (request.body || Number(headers.get("Content-Length")) > 0) return empty(400);
    try {
      await env.DB.prepare(
        "INSERT INTO daily_activity (day_utc, " + column + ") VALUES (date('now'), 1) " +
        "ON CONFLICT(day_utc) DO UPDATE SET " + column + " = " + column + " + 1"
      ).run();
      return empty(204);
    } catch {
      return empty(503);
    }
  }
};
