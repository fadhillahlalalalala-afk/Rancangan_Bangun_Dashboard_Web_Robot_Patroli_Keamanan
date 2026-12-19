export function problem(status: number, title: string, extra: object = {}) {
  return Response.json({ type: "about:blank", title, status, ...extra },
    { status, headers: { "Content-Type": "application/problem+json" } });
}
