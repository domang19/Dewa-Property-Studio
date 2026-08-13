// Proxy aman ke Gemini API untuk Text-to-Speech (narasi dubbing video).
// API key TIDAK pernah dikirim ke browser — hanya hidup di environment
// variable server Netlify (GEMINI_API_KEY).

exports.handler = async (event) => {
  const cors = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
  };

  if (event.httpMethod === "OPTIONS") return { statusCode: 204, headers: cors, body: "" };
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, headers: cors, body: JSON.stringify({ ok: false, error: "Method not allowed" }) };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 200, headers: { ...cors, "Content-Type": "application/json" },
      body: JSON.stringify({ ok: false, error: "GEMINI_API_KEY belum diset di Netlify (Site settings > Environment variables)." }),
    };
  }

  let payload;
  try { payload = JSON.parse(event.body || "{}"); }
  catch { return { statusCode: 200, headers: cors, body: JSON.stringify({ ok: false, error: "Body request tidak valid" }) }; }

  const { teks, suara, models = [] } = payload;
  if (!teks) {
    return { statusCode: 200, headers: cors, body: JSON.stringify({ ok: false, error: "teks kosong" }) };
  }

  const badan = {
    contents: [{ parts: [{ text: `Bacakan dengan gaya menarik dan ramah: ${teks}` }] }],
    generationConfig: {
      responseModalities: ["AUDIO"],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: suara || "Kore" } } },
    },
  };

  const daftarModel = models.length ? models : ["gemini-3.1-flash-tts-preview"];
  let lastErr = "Suara gagal dibuat.";

  for (const model of daftarModel) {
    try {
      const alamat = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
      const res = await fetch(alamat, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
        body: JSON.stringify(badan),
      });
      const d = await res.json();

      if (res.ok) {
        const inl = d?.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
        if (!inl?.data) { lastErr = "Model tidak mengembalikan audio."; continue; }
        return {
          statusCode: 200, headers: { ...cors, "Content-Type": "application/json" },
          body: JSON.stringify({ ok: true, data: inl.data, mimeType: inl.mimeType || "" }),
        };
      }
      lastErr = d?.error?.message || `kode ${res.status}`;
      if (!/no longer available|is not found|not supported/i.test(lastErr)) break;
    } catch (e) {
      lastErr = e.message;
    }
  }

  return {
    statusCode: 200, headers: { ...cors, "Content-Type": "application/json" },
    body: JSON.stringify({ ok: false, error: lastErr }),
  };
};
