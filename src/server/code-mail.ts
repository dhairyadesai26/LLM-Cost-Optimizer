export async function sendCode(
  send: typeof fetch,
  apiKey: string,
  from: string,
  email: string,
  code: string,
) {
  try {
    const response = await send("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(5500),
      redirect: "error",
      cache: "no-store",
      body: JSON.stringify({
        from,
        to: [email],
        subject: "Your InferWise sign-in code",
        text: `Your InferWise sign-in code is ${code}.\n\nEnter it in the browser where you requested it. It expires in 10 minutes and works once. Never share this code.\n\nIf you didn’t request it, ignore this email. Nobody can sign in with your address alone.`,
      }),
    });
    const data = response.ok ? await response.json() : null;
    return typeof data?.id === "string" && !!data.id.trim();
  } catch {
    return false;
  }
}
