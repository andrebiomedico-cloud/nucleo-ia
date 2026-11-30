export async function onRequestPost(context) {
  const { request, env } = context;

  try {
    const { prompt, mode } = await request.json();

    if (!prompt || prompt.trim().length < 2) {
      return new Response(JSON.stringify({ error: "Digite um comando válido." }), {
        status: 400,
        headers: { "Content-Type": "application/json" }
      });
    }

    const isImage = /imagem|foto|desenh|logo|ilustra|arte|wallpaper|banner|ícone|icone|retrato|pintura/i.test(prompt);

    if (isImage) {
      let enhancedPrompt = prompt;
      if (env.GEMINI_API_KEY) {
        const visionModels = ["gemini-3.5-flash-lite", "gemini-3.8-flash"];
        for (const m of visionModels) {
          try {
            const res = await fetch(
              `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${env.GEMINI_API_KEY}`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                signal: AbortSignal.timeout(12000),
                body: JSON.stringify({
                  contents: [{
                    parts: [{
                      text: `Traduza e melhore este pedido de imagem para um prompt detalhado em inglês para geração de arte digital (responda APENAS o prompt em inglês, sem aspas): "${prompt}"`
                    }]
                  }]
                })
              }
            );
            const data = await res.json();
            const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
            if (res.ok && text) {
              enhancedPrompt = text.trim();
              break;
            }
          } catch (e) {}
        }
      }

      const seed = Math.floor(Math.random() * 999999);
      const imageUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(enhancedPrompt)}?width=1024&height=768&seed=${seed}&nologo=true`;

      return new Response(JSON.stringify({
        type: "image",
        provider: "Pollinations AI + Núcleo Vision",
        imageUrl,
        promptUsed: enhancedPrompt
      }), {
        headers: { "Content-Type": "application/json" }
      });
    }

    const systemPrompt = `Você é o motor criativo da plataforma Núcleo IA.
Crie um ${mode === "pro" ? "jogo ou aplicativo web completo, polido, com efeitos visuais, sons sintetizados (Web Audio API) e excelente jogabilidade" : "jogo ou aplicativo web funcional, divertido e responsivo"} em UM ÚNICO ARQUIVO HTML completo (com CSS e JavaScript embutidos).
Regras obrigatórias:
- Responda EXCLUSIVAMENTE com o código HTML puro, começando com <!DOCTYPE html> e terminando com </html>.
- NÃO coloque blocos markdown (\`\`\`html), explicações antes ou depois.
- Tudo deve funcionar offline dentro de um iframe sem depender de imagens externas quebradas (use Canvas, SVG ou CSS).
- Interface em Português do Brasil, visual moderno e controles intuitivos (teclado e toque/mouse).
- REGRA DE JOGABILIDADE OBRIGATÓRIA: Todo jogo criado DEVE ter uma função funcional de "Voltar jogada" (Undo), com um botão bem visível na tela (ex.: "↩ Voltar Jogada") e atalho na tecla Z, salvando o histórico de movimentos/estados anteriores para o jogador desfazer a última ação sem precisar reiniciar a fase.`;

    const debugErrors = [];

    if (env.GEMINI_API_KEY) {
      const geminiCandidates = mode === "pro"
        ? ["gemini-3.8-flash", "gemini-3.5-flash-lite"]
        : ["gemini-3.5-flash-lite", "gemini-3.8-flash"];

      for (const geminiModel of geminiCandidates) {
        try {
          const res = await fetch(
            `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${env.GEMINI_API_KEY}`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              signal: AbortSignal.timeout(15000),
              body: JSON.stringify({
                systemInstruction: { parts: [{ text: systemPrompt }] },
                contents: [{ parts: [{ text: `Crie agora: ${prompt}` }] }],
                generationConfig: { temperature: 0.7 }
              })
            }
          );

          const rawText = await res.text();
          let data;
          try {
            data = JSON.parse(rawText);
          } catch {
            debugErrors.push(`${geminiModel} retornou resposta não-JSON (${res.status}): ${rawText.slice(0, 120)}`);
            continue;
          }

          if (res.ok) {
            let code = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
            code = code.replace(/^```html\s*/i, "").replace(/```\s*$/i, "").trim();
            if (code.includes("<html")) {
              return new Response(JSON.stringify({
                type: "code",
                provider: `Google ${geminiModel}`,
                code
              }), { headers: { "Content-Type": "application/json" } });
            }
            debugErrors.push(`${geminiModel} respondeu sem HTML.`);
          } else {
            debugErrors.push(`${geminiModel} (${res.status}): ${data?.error?.message || "Erro"}`);
          }
        } catch (err) {
          debugErrors.push(`${geminiModel} Falha: ${err.message}`);
        }
      }
    } else {
      debugErrors.push("GEMINI_API_KEY ausente na Cloudflare.");
    }

    if (env.GROQ_API_KEY) {
      try {
        const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Authorization": `Bearer ${env.GROQ_API_KEY}`
          },
          signal: AbortSignal.timeout(15000),
          body: JSON.stringify({
            model: "llama-3.3-70b-versatile",
            messages: [
              { role: "system", content: systemPrompt },
              { role: "user", content: `Crie agora: ${prompt}` }
            ],
            temperature: 0.7
          })
        });

        const data = await res.json();
        if (res.ok) {
          let code = data?.choices?.[0]?.message?.content || "";
          code = code.replace(/^```html\s*/i, "").replace(/```\s*$/i, "").trim();
          if (code.includes("<html")) {
            return new Response(JSON.stringify({
              type: "code",
              provider: "Groq Llama 3.3 70B",
              code
            }), { headers: { "Content-Type": "application/json" } });
          }
          debugErrors.push("Groq respondeu sem HTML.");
        } else {
          debugErrors.push(`Groq (${res.status}): ${data?.error?.message || "Erro"}`);
        }
      } catch (err) {
        debugErrors.push(`Groq Falha: ${err.message}`);
      }
    } else {
      debugErrors.push("GROQ_API_KEY ausente na Cloudflare.");
    }

    return new Response(JSON.stringify({
      error: `Detalhe técnico: ${debugErrors.join(" | ")}`
    }), {
      status: 503,
      headers: { "Content-Type": "application/json" }
    });

  } catch (error) {
    return new Response(JSON.stringify({ error: `Erro interno: ${error.message}` }), {
      status: 500,
      headers: { "Content-Type": "application/json" }
    });
  }
}
