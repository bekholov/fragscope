import { parseCs2DemoFile } from "./cs2Parser.js";

type ParserRequest = { filePath: string };

let input = "";
for await (const chunk of process.stdin) {
  input += Buffer.isBuffer(chunk) ? chunk.toString("utf8") : String(chunk);
}

try {
  const request = JSON.parse(input) as Partial<ParserRequest>;
  if (typeof request.filePath !== "string" || !request.filePath) {
    process.stdout.write(JSON.stringify({
      ok: false,
      code: "invalid_parser_request",
    }));
  } else {
    const result = parseCs2DemoFile(request.filePath);
    process.stdout.write(JSON.stringify({ ok: true, result }));
  }
} catch {
  process.stdout.write(JSON.stringify({
    ok: false,
    code: "invalid_or_corrupt_demo",
  }));
}
