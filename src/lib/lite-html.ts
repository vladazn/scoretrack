/**
 * The /lite views are hand-written HTML served straight from route handlers:
 * no React runtime, no stylesheet, no webfont, no JavaScript of any kind.
 * That is the point — they are meant to work on a feature phone, a watch
 * browser, a text browser, or anything else that cannot run the main app.
 *
 * Everything here must stay legible at 176px wide.
 */

export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const CSS = `
*{box-sizing:border-box}
body{margin:0;padding:8px;font:16px/1.4 system-ui,-apple-system,sans-serif;background:#fff8e7;color:#1f2430}
h1{font-size:19px;margin:0 0 8px}
h2{font-size:15px;margin:14px 0 6px;text-transform:uppercase;letter-spacing:.04em;color:#6b7183}
a{color:#2b47d6}
p{margin:6px 0}
hr{border:0;border-top:1px solid #d9d4c4;margin:12px 0}
.bar{display:table;width:100%;table-layout:fixed;border:2px solid #1f2430;margin:8px 0}
.bar>span{display:table-cell;padding:6px 4px;text-align:center;vertical-align:middle}
.bar b{display:block;font-size:30px;line-height:1}
.bar .nm{font-size:12px;word-break:break-all}
.bar>span+span{border-left:2px solid #1f2430}
ul{list-style:none;margin:0;padding:0}
li{border:1px solid #cfc9b8;background:#fff;padding:7px;margin:0 0 7px}
.who{font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:.03em}
.when{font-size:12px;color:#6b7183}
.ttl{font-weight:700;margin:2px 0}
.note{margin:3px 0 0;font-size:14px}
.pts{float:right;font-weight:700}
form{margin:0 0 10px}
label{display:block;font-size:13px;font-weight:700;margin:8px 0 2px}
input,select,textarea,button{width:100%;font:inherit;padding:8px;border:2px solid #1f2430;background:#fff;color:#1f2430}
button{background:#1f2430;color:#fff8e7;font-weight:700;cursor:pointer;margin-top:10px}
button.sec{background:#fff;color:#1f2430}
.err{border:2px solid #c0392b;background:#fdeaea;padding:7px;margin:0 0 10px;font-size:14px}
.ok{border:2px solid #0a5c47;background:#e6f7f1;padding:7px;margin:0 0 10px;font-size:14px}
.foot{margin-top:16px;font-size:12px;color:#6b7183}
`.trim();

export function litePage(args: { title: string; body: string }): Response {
  const html = `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(args.title)}</title>
<style>${CSS}</style>
</head><body>
${args.body}
<p class="foot"><a href="/">Full version</a></p>
</body></html>`;

  return new Response(html, {
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}

/** 303 so the browser follows a POST with a GET and refresh does not re-post. */
export function seeOther(path: string, request: Request): Response {
  return Response.redirect(new URL(path, request.url), 303);
}
