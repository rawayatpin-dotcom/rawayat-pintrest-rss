// Mock Pinterest CAPI: behaviour controlled per event via custom_data / event_id markers.
import http from "node:http";
process.on("exit", c => console.log("mock exit", c));
for (const sig of ["SIGTERM","SIGINT","SIGHUP"]) process.on(sig, () => { console.log("mock got", sig); process.exit(0); });
process.on("uncaughtException", e => console.log("mock uncaught", e && e.stack));
const received = [];
let mode = { next: [] }; // queue of forced statuses
const server = http.createServer((req, res) => {
  let body = "";
  req.on("data", c => body += c);
  req.on("end", () => {
    if (req.url === "/__received") { res.end(JSON.stringify(received)); return; }
    if (req.url === "/__reset") { received.length = 0; mode.next = []; res.end("ok"); return; }
    if (req.url.startsWith("/__force/")) { mode.next.push(req.url.split("/")[2]); res.end("ok"); return; }
    const j = JSON.parse(body || "{}");
    const ev = (j.data || [])[0] || {};
    received.push({ url: req.url, auth: !!req.headers.authorization, ev });
    const f = mode.next.shift();
    if (f === "hang") { setTimeout(() => { try { res.end("{}"); } catch (e) {} }, 15000); return; }
    if (f === "500") { res.writeHead(500); res.end('{"code":1,"message":"server error"}'); return; }
    if (f === "429") { res.writeHead(429); res.end('{"code":8,"message":"rate limited"}'); return; }
    if (f === "400") { res.writeHead(400); res.end('{"code":4161,"message":"Invalid event_name"}'); return; }
    if (f === "fail200") { res.end(JSON.stringify({ num_events_received: 1, num_events_processed: 0, events: [{ status: "failed", error_message: "event_time too old" }] })); return; }
    const okName = ["page_visit","view_category","search","add_to_cart","checkout","initiate_checkout"].includes(ev.event_name);
    if (!okName) { res.writeHead(400); res.end('{"message":"bad event"}'); return; }
    res.end(JSON.stringify({ num_events_received: 1, num_events_processed: 1, events: [{ status: "processed", error_message: null, warning_message: ev.user_data && ev.user_data.click_id ? null : "Missing click_id" }] }));
  });
});
server.keepAliveTimeout = 120000;
server.headersTimeout = 125000;
server.listen(8790, "127.0.0.1", () => console.log("mock pinterest on 8790"));
