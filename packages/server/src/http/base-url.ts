import { configuredBaseUrl } from "../env";

export function appBaseUrl(request: Request): string {
  const configured = configuredBaseUrl();
  if (configured !== null) {
    return configured;
  }
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? new URL(request.url).host;
  const forwarded = request.headers.get("x-forwarded-proto");
  const protocol = forwarded ?? new URL(request.url).protocol.replace(":", "");
  return `${protocol}://${host}`;
}
