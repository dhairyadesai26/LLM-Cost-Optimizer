// Loaded only by the local sign-in test child process. No HTTP server or test
// endpoint can read this mailbox. Deliver the synthetic code over the IPC pipe.
if (!process.send || process.env.RESEND_API_KEY !== "offline-test")
  throw Error("Test process required");
const original = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" ? input : (input.url ?? input.href));
  if (url.hostname === "127.0.0.1") return original(input, init);
  if (url.href !== "https://api.resend.com/emails")
    throw Error("External service disabled in tests");
  const request = new Request(input, init);
  const body = await request.json();
  if (body.to.length !== 1 || body.to[0] !== "reader@example.invalid")
    throw Error("Unexpected recipient");
  const code = body.text.match(/\b\d{8}\b/)?.[0];
  if (!code) throw Error("Missing code");
  process.send({ code });
  return Response.json({ id: "local-mail" });
};
