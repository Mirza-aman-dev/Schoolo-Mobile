const GROQ_API_KEY = (process.env.EXPO_PUBLIC_GROQ_API_KEY || '');
const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

async function run() {
  const dummyText = "A".repeat(100000); 
  try {
    const res = await fetch(GROQ_URL, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${GROQ_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: "llama-3.1-8b-instant",
        messages: [{ role: "user", content: dummyText }],
        temperature: 0,
        max_tokens: 4000
      })
    });
    
    if (!res.ok) {
      console.error(await res.text());
    } else {
      console.log("Success with 8b-instant!");
    }
  } catch(e) {
    console.error(e);
  }
}

run();
