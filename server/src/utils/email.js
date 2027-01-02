// Email sender. Uses Brevo (free: 300 emails/day) when BREVO_API_KEY is set,
// otherwise just logs the email (local development).
// Env: BREVO_API_KEY, EMAIL_FROM (a sender address verified in Brevo), EMAIL_FROM_NAME (optional)
async function sendEmail({ to, subject, text, html }) {
  if (process.env.NODE_ENV === "test") return;
  const key = process.env.BREVO_API_KEY;
  if (!key || !process.env.EMAIL_FROM) {
    console.log(`[email] to=${to} subject="${subject}"\n${text}`);
    return;
  }
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: { "api-key": key, "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({
      sender: { email: process.env.EMAIL_FROM, name: process.env.EMAIL_FROM_NAME || "OdiPrep" },
      to: [{ email: to }],
      subject,
      textContent: text,
      ...(html && { htmlContent: html }),
    }),
  });
  if (!res.ok) console.error(`[email] Brevo error ${res.status}: ${await res.text()}`);
}

module.exports = { sendEmail };
