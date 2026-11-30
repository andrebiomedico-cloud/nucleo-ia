(function () {
  "use strict";

  const STORAGE_KEY_PERFIL = "lumen_operador_perfil_v2";
  const STORAGE_KEY_ADIADO = "lumen_convite_adiado_v1";

  const state = {
    escutaAtiva: false,
    naoSeEnvolva: false,
    falando: false,
    recognition: null,
    contextoConversa: [],
    timerFimConversa: null,
    vozesDisponiveis: [],
    etapaOnboarding: "convite", // "convite" | "sexo" | "idade" | "concluido"
    rascunhoPerfil: { nome: "", sexo: "masculino", anoNascimento: 1995 },
    perfil: carregarPerfil()
  };

  function carregarPerfil() {
    try {
      const salvo = localStorage.getItem(STORAGE_KEY_PERFIL);
      if (salvo) {
        const parsed = JSON.parse(salvo);
        if (parsed && parsed.configurado && parsed.sexo && parsed.anoNascimento) {
          return parsed;
        }
      }
    } catch (e) {
      console.warn("Lumen: erro ao ler perfil", e);
    }
    return {
      nome: "Operador",
      sexo: "masculino",
      anoNascimento: 1995,
      configurado: false
    };
  }

  function salvarPerfilCompleto(dados) {
    state.perfil = {
      nome: (dados.nome || "Operador").trim() || "Operador",
      sexo: dados.sexo === "feminino" ? "feminino" : "masculino",
      anoNascimento: Number(dados.anoNascimento) || 1995,
      configurado: true
    };
    try {
      localStorage.setItem(STORAGE_KEY_PERFIL, JSON.stringify(state.perfil));
      localStorage.removeItem(STORAGE_KEY_ADIADO);
    } catch (e) {
      console.warn("Lumen: erro ao salvar perfil", e);
    }
    state.etapaOnboarding = "concluido";
    renderizarEtapaOuCard();
  }

  function adiarConviteTemporariamente() {
    try {
      localStorage.setItem(STORAGE_KEY_ADIADO, "1");
    } catch (_) {}
    state.etapaOnboarding = "concluido";
    renderizarEtapaOuCard();
  }

  function calcularIdadeAtual() {
    const anoAtual = new Date().getFullYear();
    const ano = Number(state.perfil.anoNascimento) || 2000;
    return Math.max(3, Math.min(110, anoAtual - ano));
  }

  function obterConfigVozEPostura() {
    const idade = calcularIdadeAtual();
    const sexo = state.perfil.sexo;
    const isCrianca = idade < 13;
    const isAdolescente = idade >= 13 && idade < 18;

    let generoVozAlvo = "female";
    let pitch = 1.0;
    let rate = 1.0;
    let estilo = "";

    if (isCrianca) {
      generoVozAlvo = sexo === "masculino" ? "male" : "female";
      pitch = Math.min(1.38, 1.15 + (13 - idade) * 0.025);
      rate = 1.04;
      estilo = `crianca de ${idade} anos (${sexo}), tom amigavel, educativo e compativel com a idade`;
    } else if (isAdolescente) {
      generoVozAlvo = sexo === "masculino" ? "male" : "female";
      pitch = (sexo === "masculino" ? 0.96 : 1.08) + (18 - idade) * 0.015;
      rate = 1.02;
      estilo = `jovem de ${idade} anos (${sexo}), tom parceiro, moderno e respeitoso`;
    } else if (sexo === "masculino") {
      generoVozAlvo = "female";
      pitch = 1.06;
      rate = 0.97;
      estilo = "operador homem adulto: voz feminina envolvente, segura, inteligente e respeitadora";
    } else {
      generoVozAlvo = "male";
      pitch = 0.82;
      rate = 0.95;
      estilo = "operadora mulher adulta: voz masculina em tom grave, acolhedor, calmo e respeitador";
    }

    return { idade, sexo, generoVozAlvo, pitch, rate, estilo };
  }

  function carregarVozes() {
    if (!("speechSynthesis" in window)) return;
    state.vozesDisponiveis = window.speechSynthesis.getVoices();
  }

  if ("speechSynthesis" in window) {
    carregarVozes();
    window.speechSynthesis.onvoiceschanged = carregarVozes;
  }

  function selecionarMelhorVoz(generoAlvo, langPrefix = "pt") {
    const vozes = state.vozesDisponiveis.length
      ? state.vozesDisponiveis
      : ("speechSynthesis" in window ? window.speechSynthesis.getVoices() : []);

    const doIdioma = vozes.filter((v) => v.lang.toLowerCase().startsWith(langPrefix.toLowerCase()));
    const pool = doIdioma.length ? doIdioma : vozes;

    const pistasFemininas = ["female", "mulher", "maria", "francisca", "luciana", "vitoria", "vitoria", "thalita", "camila", "google portugues"];
    const pistasMasculinas = ["male", "homem", "daniel", "antonio", "antonio", "ricardo", "felipe", "fabio", "fabio"];
    const pistas = generoAlvo === "female" ? pistasFemininas : pistasMasculinas;

    return pool.find((v) => pistas.some((p) => v.name.toLowerCase().includes(p))) || pool[0] || null;
  }

  function tocarSomSalto() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(340, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.23);
    } catch (_) {}
  }

  function injetarEstilosEInterface() {
    if (document.getElementById("lumen-root")) return;

    const style = document.createElement("style");
    style.textContent = `
      #lumen-root {
        position: fixed;
        right: 18px;
        bottom: 18px;
        z-index: 99999;
        font-family: 'Segoe UI', system-ui, sans-serif;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 10px;
      }

      #lumen-balao-convite {
        width: 310px;
        max-width: calc(100vw - 32px);
        background: #0f172a;
        border: 1px solid rgba(56, 189, 248, 0.6);
        border-radius: 16px;
        padding: 14px;
        color: #f8fafc;
        box-shadow: 0 18px 42px rgba(0, 0, 0, 0.78), 0 0 22px rgba(56, 189, 248, 0.25);
        display: none;
        flex-direction: column;
        gap: 10px;
        animation: lumenFlutuar 3s ease-in-out infinite;
      }

      #lumen-balao-convite.visivel {
        display: flex;
      }

      .lumen-balao-titulo {
        font-size: 13px;
        font-weight: 700;
        color: #38bdf8;
      }

      .lumen-balao-texto {
        font-size: 12.5px;
        line-height: 1.45;
        color: #e2e8f0;
      }

      .lumen-balao-botoes {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
      }

      #lumen-card {
        width: 325px;
        max-width: calc(100vw - 32px);
        background: rgba(11, 18, 32, 0.96);
        border: 1px solid rgba(56, 189, 248, 0.45);
        border-radius: 18px;
        padding: 14px;
        color: #e2e8f0;
        box-shadow: 0 18px 45px rgba(0, 0, 0, 0.7), 0 0 24px rgba(56, 189, 248, 0.2);
        backdrop-filter: blur(10px);
        display: none;
        flex-direction: column;
        transform-origin: bottom right;
        transition: transform 0.35s cubic-bezier(0.22, 1.35, 0.36, 1), box-shadow 0.35s ease, opacity 0.25s ease;
      }

      #lumen-card.visivel {
        display: flex;
      }

      #lumen-card.lumen-saltando {
        transform: translate(-18px, -18px) scale(1.07);
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.85), 0 0 38px rgba(56, 189, 248, 0.65);
        border-color: #38bdf8;
      }

      #lumen-card.lumen-discreto {
        opacity: 0.72;
        transform: scale(0.94);
      }

      .lumen-topo {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 10px;
        margin-bottom: 10px;
      }

      .lumen-identidade {
        display: flex;
        align-items: center;
        gap: 10px;
      }

      .lumen-avatar {
        width: 42px;
        height: 42px;
        border-radius: 50%;
        background: radial-gradient(circle at 35% 30%, #38bdf8, #0284c7 65%, #082f49);
        border: 2px solid #7dd3fc;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 0 16px rgba(56, 189, 248, 0.55);
        animation: lumenFlutuar 2.8s ease-in-out infinite;
      }

      .lumen-visor {
        width: 26px;
        height: 15px;
        background: #06101d;
        border-radius: 8px;
        display: flex;
        align-items: center;
        justify-content: space-around;
        padding: 0 4px;
      }

      .lumen-olho {
        width: 5px;
        height: 5px;
        border-radius: 50%;
        background: #38bdf8;
        box-shadow: 0 0 6px #38bdf8;
        transition: transform 0.15s;
      }

      #lumen-card.lumen-falando .lumen-olho {
        transform: scaleY(1.4);
      }

      @keyframes lumenFlutuar {
        0%, 100% { transform: translateY(0px); }
        50% { transform: translateY(-4px); }
      }

      .lumen-titulo strong {
        display: block;
        font-size: 14px;
        color: #fff;
      }

      .lumen-titulo span {
        font-size: 11px;
        color: #7dd3fc;
      }

      .lumen-icon-btn {
        background: rgba(255, 255, 255, 0.08);
        border: 1px solid rgba(255, 255, 255, 0.15);
        color: #cbd5e1;
        border-radius: 8px;
        padding: 5px 8px;
        font-size: 11px;
        cursor: pointer;
      }

      .lumen-fala-box {
        background: rgba(7, 11, 20, 0.85);
        border-left: 3px solid #38bdf8;
        border-radius: 10px;
        padding: 10px 12px;
        font-size: 12.5px;
        line-height: 1.45;
        color: #f1f5f9;
        margin-bottom: 10px;
        max-height: 125px;
        overflow-y: auto;
      }

      .lumen-acoes {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
      }

      .lumen-btn {
        flex: 1;
        min-width: 92px;
        padding: 7px 9px;
        border-radius: 9px;
        border: 1px solid rgba(56, 189, 248, 0.35);
        background: rgba(56, 189, 248, 0.14);
        color: #e0f2fe;
        font-size: 11.5px;
        font-weight: 600;
        cursor: pointer;
      }

      .lumen-btn:hover {
        background: rgba(56, 189, 248, 0.26);
      }

      .lumen-btn.ativo {
        background: rgba(16, 185, 129, 0.24);
        border-color: #10b981;
        color: #a7f3d0;
      }

      .lumen-btn.alerta {
        background: rgba(245, 158, 11, 0.2);
        border-color: #f59e0b;
        color: #fde68a;
      }

      .lumen-step-box {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
      }

      .lumen-step-box input,
      .lumen-step-box select {
        background: #070b14;
        border: 1px solid rgba(255, 255, 255, 0.16);
        border-radius: 8px;
        padding: 7px 9px;
        color: #fff;
        font-size: 12px;
        outline: none;
      }
    `;
    document.head.appendChild(style);

    const root = document.createElement("div");
    root.id = "lumen-root";
    root.setAttribute("translate", "no");
    root.innerHTML = `
      <div id="lumen-balao-convite">
        <div class="lumen-balao-titulo">✨ LÚMEN — Seu Amigo Assistente Pessoal</div>
        <div class="lumen-balao-texto">
          Quer configurar seu amigo assistente pessoal agora? Salvarei seu perfil neste navegador para adequar voz e respostas ao seu sexo e idade.
        </div>
        <div class="lumen-balao-botoes">
          <button id="lumen-btn-sim-config" class="lumen-btn ativo" type="button">Sim, configurar</button>
          <button id="lumen-btn-depois-config" class="lumen-btn" type="button">Depois</button>
        </div>
      </div>

      <div id="lumen-card">
        <div class="lumen-topo">
          <div class="lumen-identidade">
            <div class="lumen-avatar">
              <div class="lumen-visor">
                <span class="lumen-olho"></span>
                <span class="lumen-olho"></span>
              </div>
            </div>
            <div class="lumen-titulo">
              <strong>LÚMEN</strong>
              <span id="lumen-status-texto">Pronto</span>
            </div>
          </div>
          <button id="lumen-btn-perfil" class="lumen-icon-btn" type="button" title="Reconfigurar perfil">
            ⚙ Perfil
          </button>
        </div>

        <div id="lumen-fala" class="lumen-fala-box">
          Ola! Eu sou o LUMEN. Chame "Lumen" ou use os botoes abaixo.
        </div>

        <div id="lumen-step-container"></div>

        <div id="lumen-controles-principais" class="lumen-acoes">
          <button id="lumen-btn-escuta" class="lumen-btn" type="button">🎙 Ativar Escuta</button>
          <button id="lumen-btn-silencio" class="lumen-btn" type="button">🤫 Nao se envolva</button>
        </div>
      </div>
    `;

    document.body.appendChild(root);

    document.getElementById("lumen-btn-sim-config").addEventListener("click", () => {
      state.etapaOnboarding = "sexo";
      renderizarEtapaOuCard();
    });

    document.getElementById("lumen-btn-depois-config").addEventListener("click", adiarConviteTemporariamente);

    document.getElementById("lumen-btn-perfil").addEventListener("click", () => {
      state.etapaOnboarding = state.etapaOnboarding === "sexo" || state.etapaOnboarding === "idade" ? "concluido" : "sexo";
      renderizarEtapaOuCard();
    });

    document.getElementById("lumen-btn-escuta").addEventListener("click", alternarEscutaContinua);
    document.getElementById("lumen-btn-silencio").addEventListener("click", () => {
      alternarModoNaoSeEnvolva(!state.naoSeEnvolva);
    });

    let adiado = false;
    try {
      adiado = localStorage.getItem(STORAGE_KEY_ADIADO) === "1";
    } catch (_) {}

    if (!state.perfil.configurado && !adiado) {
      state.etapaOnboarding = "convite";
    } else {
      state.etapaOnboarding = "concluido";
    }

    renderizarEtapaOuCard();
  }

  function renderizarEtapaOuCard() {
    const balao = document.getElementById("lumen-balao-convite");
    const card = document.getElementById("lumen-card");
    const stepBox = document.getElementById("lumen-step-container");
    const falaBox = document.getElementById("lumen-fala");

    if (!balao || !card || !stepBox) return;

    if (state.etapaOnboarding === "convite") {
      balao.classList.add("visivel");
      card.classList.remove("visivel");
      return;
    }

    balao.classList.remove("visivel");
    card.classList.add("visivel");
    atualizarBadgePerfil();

    if (state.etapaOnboarding === "sexo") {
      if (falaBox) falaBox.textContent = "Passo 1 de 2: Qual e o sexo do operador para eu ajustar a voz e o tratamento?";
      stepBox.innerHTML = `
        <div class="lumen-step-box">
          <input id="lumen-draft-nome" type="text" placeholder="Seu nome (opcional)" value="${state.perfil.nome === "Operador" ? "" : state.perfil.nome}" />
          <select id="lumen-draft-sexo">
            <option value="masculino" ${state.perfil.sexo === "masculino" ? "selected" : ""}>Masculino</option>
            <option value="feminino" ${state.perfil.sexo === "feminino" ? "selected" : ""}>Feminino</option>
          </select>
          <button id="lumen-avancar-idade" class="lumen-btn ativo" type="button">Proximo: Idade →</button>
        </div>
      `;
      document.getElementById("lumen-avancar-idade").addEventListener("click", () => {
        const nomeInput = document.getElementById("lumen-draft-nome");
        const sexoSelect = document.getElementById("lumen-draft-sexo");
        state.rascunhoPerfil.nome = nomeInput ? nomeInput.value.trim() || "Operador" : "Operador";
        state.rascunhoPerfil.sexo = sexoSelect ? sexoSelect.value : "masculino";
        state.etapaOnboarding = "idade";
        renderizarEtapaOuCard();
      });
      return;
    }

    if (state.etapaOnboarding === "idade") {
      const idadeAtualSugerida = calcularIdadeAtual();
      if (falaBox) falaBox.textContent = "Passo 2 de 2: Qual e a sua idade (ou ano de nascimento)? Salvarei neste navegador para acompanhar sua fase.";
      stepBox.innerHTML = `
        <div class="lumen-step-box">
          <input id="lumen-draft-idade" type="number" min="3" max="110" placeholder="Idade atual (ex: 38 ou 10)" value="${idadeAtualSugerida}" />
          <button id="lumen-concluir-perfil" class="lumen-btn ativo" type="button">Salvar no Navegador</button>
        </div>
      `;
      document.getElementById("lumen-concluir-perfil").addEventListener("click", () => {
        const idadeVal = Number(document.getElementById("lumen-draft-idade").value) || 25;
        const anoNascimento = new Date().getFullYear() - Math.max(3, Math.min(110, idadeVal));
        salvarPerfilCompleto({
          nome: state.rascunhoPerfil.nome,
          sexo: state.rascunhoPerfil.sexo,
          anoNascimento
        });
        saltarNaTela();
        falar(`Pronto, ${state.perfil.nome}! Perfil salvo neste navegador para ${calcularIdadeAtual()} anos.`);
      });
      return;
    }

    stepBox.innerHTML = "";
  }

  function atualizarBadgePerfil() {
    const statusEl = document.getElementById("lumen-status-texto");
    if (!statusEl) return;
    const idade = calcularIdadeAtual();
    const modo = state.naoSeEnvolva ? "Discreto" : state.escutaAtiva ? "Ouvindo" : "Pronto";
    statusEl.textContent = `${modo} • ${state.perfil.nome} (${idade}a)`;
  }

  function saltarNaTela() {
    const card = document.getElementById("lumen-card");
    if (!card || !card.classList.contains("visivel")) return;
    tocarSomSalto();
    card.classList.remove("lumen-discreto");
    card.classList.add("lumen-saltando");
    setTimeout(() => card.classList.remove("lumen-saltando"), 1400);
  }

  function falar(texto, langPrefix = "pt") {
    const falaBox = document.getElementById("lumen-fala");
    const card = document.getElementById("lumen-card");
    if (falaBox) falaBox.textContent = texto;

    if (!("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();

    const cfg = obterConfigVozEPostura();
    const utter = new SpeechSynthesisUtterance(texto);
    const vozEscolhida = selecionarMelhorVoz(cfg.generoVozAlvo, langPrefix);
    if (vozEscolhida) utter.voice = vozEscolhida;

    utter.lang = langPrefix === "pt" ? "pt-BR" : langPrefix;
    utter.pitch = cfg.pitch;
    utter.rate = cfg.rate;

    utter.onstart = () => {
      state.falando = true;
      if (card) card.classList.add("lumen-falando");
    };

    utter.onend = utter.onerror = () => {
      state.falando = false;
      if (card) card.classList.remove("lumen-falando");
    };

    window.speechSynthesis.speak(utter);
  }

  function alternarModoNaoSeEnvolva(ativar) {
    state.naoSeEnvolva = ativar;
    const card = document.getElementById("lumen-card");
    const btn = document.getElementById("lumen-btn-silencio");
    if (card) card.classList.toggle("lumen-discreto", ativar);
    if (btn) {
      btn.classList.toggle("alerta", ativar);
      btn.textContent = ativar ? "👂 Pode falar agora" : "🤫 Nao se envolva";
    }
    atualizarBadgePerfil();

    if (ativar) {
      falar("Entendido. Nao vou me envolver na conversa e trarei sugestoes quando encerrarem.");
    } else {
      saltarNaTela();
      gerarSugestaoPosConversa();
    }
  }

  async function gerarSugestaoPosConversa() {
    if (!state.contextoConversa.length) {
      falar("Estou de volta e atento. Como posso ajudar?");
      return;
    }
    const resumo = state.contextoConversa.slice(-6).join(" | ");
    state.contextoConversa = [];
    await responderComIA(
      `A conversa humana terminou. De 2 sugestoes praticas e diretas sobre: "${resumo}".`,
      true
    );
  }

  async function processarFalaCapturada(frase) {
    const limpa = frase.trim();
    if (!limpa) return;

    const lower = limpa.toLowerCase();
    const chamouLumen = lower.includes("lúmen") || lower.includes("lumen");

    if (chamouLumen && (lower.includes("não se envolva") || lower.includes("nao se envolva") || lower.includes("fica quieto"))) {
      alternarModoNaoSeEnvolva(true);
      return;
    }

    if (chamouLumen && (lower.includes("pode falar") || lower.includes("o que você acha") || lower.includes("o que voce acha"))) {
      if (state.naoSeEnvolva) {
        alternarModoNaoSeEnvolva(false);
        return;
      }
    }

    if (state.naoSeEnvolva) {
      state.contextoConversa.push(limpa);
      clearTimeout(state.timerFimConversa);
      state.timerFimConversa = setTimeout(() => {
        if (state.naoSeEnvolva && state.contextoConversa.length > 0) {
          state.naoSeEnvolva = false;
          const card = document.getElementById("lumen-card");
          const btn = document.getElementById("lumen-btn-silencio");
          if (card) card.classList.remove("lumen-discreto");
          if (btn) {
            btn.classList.remove("alerta");
            btn.textContent = "🤫 Nao se envolva";
          }
          atualizarBadgePerfil();
          saltarNaTela();
          gerarSugestaoPosConversa();
        }
      }, 12000);
      return;
    }

    if (chamouLumen) saltarNaTela();

    if (lower.includes("mapa") || lower.includes("rota para") || lower.includes("como chegar")) {
      const destino = limpa.replace(/l[úu]men|abrir|mapa|rota para|como chegar/gi, "").trim();
      saltarNaTela();
      if (destino) {
        window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destino)}`, "_blank");
        falar(`Abrindo o mapa para ${destino}.`);
      } else {
        window.open("https://www.google.com/maps", "_blank");
        falar("Abrindo o Google Maps.");
      }
      return;
    }

    if (lower.includes("pesquise") || lower.includes("buscar na internet")) {
      const termo = limpa.replace(/l[úu]men|pesquise|buscar na internet/gi, "").trim();
      saltarNaTela();
      if (termo) {
        window.open(`https://www.google.com/search?q=${encodeURIComponent(termo)}`, "_blank");
        falar(`Pesquisando ${termo}.`);
        return;
      }
    }

    if (chamouLumen && (lower.includes("crie um jogo") || lower.includes("criar jogo") || lower.includes("faça um jogo"))) {
      const campo = document.getElementById("campoPrompt");
      const btnCriar = document.getElementById("btnCriar");
      if (campo && btnCriar) {
        campo.value = limpa.replace(/l[úu]men[,\s]*/gi, "");
        falar("Enviando comando para o Nucleo IA.");
        btnCriar.click();
        return;
      }
    }

    const parecePergunta = limpa.endsWith("?") || /\b(como|qual|quem|onde|por que|traduz|ajuda|saída|solução)\b/i.test(limpa);
    if (chamouLumen || parecePergunta) {
      if (!chamouLumen) saltarNaTela();
      await responderComIA(limpa, false);
    } else {
      state.contextoConversa.push(limpa);
    }
  }

  async function responderComIA(mensagemUsuario, isSugestaoPosConversa) {
    const cfg = obterConfigVozEPostura();
    const falaBox = document.getElementById("lumen-fala");
    if (falaBox) falaBox.textContent = "Pensando...";

    const instrucao = `Voce e LUMEN, assistente virtual do Nucleo IA.
Perfil: Nome "${state.perfil.nome}", ${cfg.estilo}.
Responda no mesmo idioma ou no idioma pedido, de forma curta (ate 2-3 frases) e util.
${isSugestaoPosConversa ? "De sugestoes sobre a conversa encerrada." : ""}
Mensagem: ${mensagemUsuario}`;

    try {
      const resp = await fetch("/api/gerar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: instrucao, mode: "free" })
      });
      const dados = await resp.json();
      const texto = (dados.reply || dados.text || dados.code || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
      falar(texto ? texto.slice(0, 380) : "Nao recebi resposta do servidor agora.");
    } catch (_) {
      falar("Estou sem acesso ao servidor no momento.");
    }
  }

  function alternarEscutaContinua() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const btn = document.getElementById("lumen-btn-escuta");

    if (!SpeechRecognition) {
      falar("Seu navegador nao suporta reconhecimento de voz continuo.");
      return;
    }

    if (state.escutaAtiva) {
      state.escutaAtiva = false;
      if (state.recognition) state.recognition.stop();
      if (btn) {
        btn.classList.remove("ativo");
        btn.textContent = "🎙 Ativar Escuta";
      }
      atualizarBadgePerfil();
      return;
    }

    state.escutaAtiva = true;
    if (btn) {
      btn.classList.add("ativo");
      btn.textContent = "🟢 Escuta Ativa";
    }
    atualizarBadgePerfil();

    const rec = new SpeechRecognition();
    rec.lang = "pt-BR";
    rec.continuous = true;
    rec.interimResults = false;

    rec.onresult = (event) => {
      const ultimo = event.results[event.results.length - 1];
      if (ultimo && ultimo.isFinal) {
        processarFalaCapturada(ultimo[0].transcript);
      }
    };

    rec.onerror = (event) => {
      if (event.error === "not-allowed") {
        state.escutaAtiva = false;
        if (btn) {
          btn.classList.remove("ativo");
          btn.textContent = "🎙 Ativar Escuta";
        }
        atualizarBadgePerfil();
        alert("Permissao de microfone bloqueada no navegador.");
      }
    };

    rec.onend = () => {
      if (state.escutaAtiva) {
        try {
          rec.start();
        } catch (_) {}
      }
    };

    state.recognition = rec;
    rec.start();
    saltarNaTela();
    falar(`Escuta sempre ativa ligada, ${state.perfil.nome}.`);
  }

  window.addEventListener("DOMContentLoaded", injetarEstilosEInterface);
})();
