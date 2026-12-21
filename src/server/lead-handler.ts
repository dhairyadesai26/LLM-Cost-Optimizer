import { type Lead, parseLead } from "../domain/lead.ts";
import type { reserveRequest } from "./limits.ts";
import { error, privateHeaders, readBody, tooLarge } from "./request.ts";

export type LeadServices = {
  origin: string;
  from: string;
  apiKey: string;
  reserve: () => ReturnType<typeof reserveRequest>;
  save: (lead: Lead, monthlySavings: number) => Promise<string>;
  accepted: (id: string) => Promise<void>;
  send: typeof fetch;
  timeoutMs?: number;
};

// A Host or forwarding header must never choose the destination in an email.
export function emailOrigin(value: string | undefined) {
  const url = URL.parse(value ?? "");
  if (
    url?.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  )
    return null;
  return url.origin;
}

export async function handleLead(request: Request, services: LeadServices | null) {
  if (!services) return error(503, "disabled");
  const input = await readBody(request);
  if (input === tooLarge) return error(413, "too_large");
  const parsed = parseLead(input);
  if (!parsed) return error(400, "invalid_input");
  const { lead, monthlySavings } = parsed;
  let id: string;
  try {
    const decision = await services.reserve();
    if (decision === "rate_limit") return error(429, "rate_limit");
    if (decision !== "allowed" || request.signal.aborted) return error(503, "unavailable");
    id = await services.save(lead, monthlySavings);
  } catch {
    return error(503, "unavailable");
  }

  // Keep the message identical across retries. Only the validated token
  // goes in the link, never an email address or free text.
  const url = new URL(`/r/${lead.token}`, services.origin).href;
  const privacy =
    "Anyone with the link can see your models, usage and costs. Share it only with people you trust.";
  try {
    const response = await services.send("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${services.apiKey}`,
        "Idempotency-Key": `report/${id}`,
      },
      signal: AbortSignal.timeout(services.timeoutMs ?? 5500),
      redirect: "error",
      cache: "no-store",
      body: JSON.stringify({
        from: services.from,
        to: [lead.email],
        subject: "Your InferWise savings report",
        text: `Here is your InferWise report.\n\n${url}\n\n${privacy}`,
        html: `<p>Here is your InferWise report.</p><p><a href="${url}">Open your savings report</a></p><p>${privacy}</p>`,
      }),
    });
    const result = response.ok ? await response.json() : null;
    if (typeof result?.id !== "string" || !result.id.trim()) return error(502, "mail_unconfirmed");
  } catch {
    return error(502, "mail_unconfirmed");
  }

  try {
    await services.accepted(id);
  } catch {
    // The provider already accepted this email. Do not prompt a second send.
    console.warn("Could not record report email acceptance.");
  }
  return Response.json({ status: "accepted" }, { headers: privateHeaders });
}
