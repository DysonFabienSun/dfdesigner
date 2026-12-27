const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");

const [port, ...args] = process.argv.slice(2);
const evidenceIndex = args.indexOf("--evidence");
const evidence = evidenceIndex < 0 ? null : args[evidenceIndex + 1];

const server = http.createServer((request, response) => {
    const url = new URL(request.url, "http://127.0.0.1");
    if (url.pathname === "/ready") {
        response.writeHead(204).end();
    } else if (url.pathname === "/") {
        response.setHeader("Content-Type", "text/html; charset=utf-8");
        response.end(fs.readFileSync(path.join(__dirname, "index.html")));
    } else if (url.pathname === "/seen" && evidence) {
        const run = url.searchParams.get("run") ?? "";
        const visits = url.searchParams.get("visits") ?? "";
        if (/^[A-Za-z0-9_-]+$/.test(run) && /^\d+$/.test(visits)) {
            fs.writeFileSync(path.join(evidence, run + ".txt"), visits);
        }
        response.end("seen");
    } else {
        response.writeHead(404).end();
    }
});

server.listen(Number(port), "127.0.0.1", () => {
    if (evidence) fs.writeFileSync(path.join(evidence, "pid.txt"), String(process.pid));
    if (args.includes("--managed")) {
        process.stdin.resume();
        process.stdin.on("end", () => server.close());
    }
});
