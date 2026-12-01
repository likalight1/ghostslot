import handler from "vinext/server/fetch-handler";
import { runWithConnectorBinding } from "../lib/connector-context";
import type { ConnectorBinding } from "../lib/connector-contract.mjs";

const worker = {
  fetch(request: Request, env: Cloudflare.Env, ctx: ExecutionContext<{ CONNECTORS?: ConnectorBinding }>) {
    let binding = ctx.props?.CONNECTORS;
    // Local preview emulates the same request-scoped capability. This branch and
    // the auxiliary service binding are absent from production builds.
    if (import.meta.env.DEV && !binding && env.CONNECTORS) {
      const preview = env.CONNECTORS;
      const expiresAt = Date.now() + 60_000;
      binding = {
        async getContext() {
          if (Date.now() >= expiresAt) return { status: "request_context_expired" };
          return preview.getContext?.() ?? { status: "binding_unavailable" };
        },
        async invoke(connectorId, actionName, args) {
          if (Date.now() >= expiresAt) {
            return { status: "request_context_expired", message: "This request has expired. Please try again." };
          }
          return preview.invoke(connectorId, actionName, args);
        },
      };
    }
    return Promise.resolve(runWithConnectorBinding(binding, () => handler.fetch(request, env, ctx))).then((response: Response) => secure(request, response));
  },
};

// Private links (offers, claims, waitlist status, dashboards, the API) are never indexed. Every page refuses framing,
// sniffing and unneeded device APIs. Stripe Checkout is a full-page redirect, so none of this affects payments.
const PRIVATE = /^\/(api|dashboard|offer|claim|waitlist\/status|setup|first-100)(\/|$)/;
function secure(request: Request, response: Response) {
  if (response.status === 101 || response.webSocket) return response;
  const secured = new Response(response.body, response);
  const h = secured.headers;
  h.set("X-Content-Type-Options", "nosniff");
  h.set("Referrer-Policy", "strict-origin-when-cross-origin");
  h.set("X-Frame-Options", "DENY");
  h.set("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'self'; form-action 'self' https://checkout.stripe.com");
  h.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=(self \"https://checkout.stripe.com\")");
  h.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  if (PRIVATE.test(new URL(request.url).pathname)) h.set("X-Robots-Tag", "noindex, nofollow");
  return secured;
}

export default worker;
