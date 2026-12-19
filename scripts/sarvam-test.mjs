import { SarvamAIClient } from "sarvamai";

const apiKey = process.env.SARVAM_API_KEY;
if (!apiKey?.trim()) {
  console.error("SARVAM_API_KEY is missing. Add your real key after SARVAM_API_KEY= in the project-root .env file.");
  process.exit(1);
}

const client = new SarvamAIClient({ apiSubscriptionKey: apiKey });
const response = await client.chat.completions({
  model: "sarvam-105b-conversations",
  messages: [
    { role: "user", content: "Say hello and introduce yourself in one short sentence." },
  ],
});

const reply = response.choices?.[0]?.message?.content;
if (typeof reply !== "string") {
  throw new Error("Sarvam returned no assistant reply.");
}
process.stdout.write(`${reply}\n`);
