// Only the page itself may call the API, since the server is the one process
// that touches devices. A page from another site can still send "simple"
// requests (form or text bodies skip the CORS preflight), and DNS rebinding
// can point another name at 127.0.0.1; both are refused here.

/** Whether `request` comes from this server's own page (or a non-browser client). */
export function isLocalRequest(request: Request, port: number): boolean {
  const own = [`127.0.0.1:${port}`, `localhost:${port}`];
  if (!own.includes(request.headers.get("host") ?? "")) return false;
  const origin = request.headers.get("origin");
  return origin === null || own.some((host) => origin === `http://${host}`);
}
