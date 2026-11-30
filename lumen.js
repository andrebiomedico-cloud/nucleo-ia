(function () {
  "use strict";

  const STORAGE_KEY_PERFIL = "lumen_operador_perfil_v2";
  const STORAGE_KEY_ADIADO = "lumen_convite_adiado_v1";

  const state = {
    escutaAtiva: false,
    naoSeEnvolva: false,
    falando: false,
    minimizado: false,
    despertouNaSessao: false,
    caminhandoNaTela: false,
    sentimento: "calmo", // "feliz" | "curioso" | "calmo" | "pensativo" | "empatico" | "discreto"
    posX: 0,
    posY: 0,
    velX: 1.35,
    velY: 0.95,
    evasaoX: 0,
    evasaoY: 0,
    ultimoMouseX: null,
    ultimoMouseY: null,
    rafCaminhada: null,
    timerPasso: null,
    recognition: null,
    ultimaFraseAcionada: "",
    contextoConversa: [],
    timerFimConversa: null,
    timerAutoMinimizar: null,
    timerTchau: null,
    vozesDisponiveis: [],
    etapaOnboarding: "convite",
    rascunhoPerfil: { nome: "", sexo: "masculino", anoNascimento: 1988 },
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
      anoNascimento: 1988,
      configurado: false
    };
  }

  function salvarPerfilCompleto(dados) {
    state.perfil = {
      nome: (dados.nome || "Operador").trim() || "Operador",
      sexo: dados.sexo === "feminino" ? "feminino" : "masculino",
      anoNascimento: Number(dados.anoNascimento) || 1988,
      configurado: true
    };
    try {
      localStorage.setItem(STORAGE_KEY_PERFIL, JSON.stringify(state.perfil));
      localStorage.removeItem(STORAGE_KEY_ADIADO);
    } catch (e) {
      console.warn("Lumen: erro ao salvar perfil", e);
    }

    // Fica visivel no canto em modo de espera ate o clique do operador
    state.etapaOnboarding = "concluido";
    state.minimizado = true;
    state.despertouNaSessao = false;
    definirSentimento("calmo");
    renderizarEtapaOuCard();
  }

  function adiarConviteTemporariamente() {
    try {
      localStorage.setItem(STORAGE_KEY_ADIADO, "1");
    } catch (_) {}
    state.etapaOnboarding = "concluido";
    state.minimizado = true;
    state.despertouNaSessao = false;
    definirSentimento("calmo");
    renderizarEtapaOuCard();
  }

  function despertarRoboPorClique() {
    state.despertouNaSessao = true;
    definirSentimento("feliz");
    saltarNaTela();
    acenarTchau(1700);
    iniciarEscutaContinua(false);
    iniciarCaminhadaConversa(14000);
    falar(`Oi, ${state.perfil.nome}! Estou aqui e ouvindo você.`);
  }

  function calcularIdadeAtual() {
    const anoAtual = new Date().getFullYear();
    const ano = Number(state.perfil.anoNascimento) || 1988;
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
      pitch = Math.min(1.28, 1.08 + (13 - idade) * 0.018);
      rate = 1.0;
      estilo = `crianca de ${idade} anos (${sexo}), tom amigavel, educativo e compativel com a idade`;
    } else if (isAdolescente) {
      generoVozAlvo = sexo === "masculino" ? "male" : "female";
      pitch = (sexo === "masculino" ? 0.96 : 1.05) + (18 - idade) * 0.01;
      rate = 0.99;
      estilo = `jovem de ${idade} anos (${sexo}), tom parceiro, moderno e respeitoso`;
    } else if (sexo === "masculino") {
      generoVozAlvo = "female";
      pitch = 1.03;
      rate = 0.95;
      estilo = "operador homem adulto: voz feminina envolvente, segura, inteligente e respeitadora";
    } else {
      generoVozAlvo = "male";
      pitch = 0.86;
      rate = 0.94;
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

    const ptBr = vozes.filter((v) => v.lang.toLowerCase() === "pt-br");
    const doIdioma = vozes.filter((v) => v.lang.toLowerCase().startsWith(langPrefix.toLowerCase()));
    const pool = ptBr.length ? ptBr : (doIdioma.length ? doIdioma : vozes);

    const pistasNaturais = [
      "natural",
      "neural",
      "online",
      "francisca",
      "thalita",
      "antonio",
      "antônio",
      "daniel",
      "camila",
      "vitoria",
      "vitória"
    ];
    const pistasFemininas = ["female", "mulher", "francisca", "thalita", "camila", "vitoria", "vitória", "luciana", "maria"];
    const pistasMasculinas = ["male", "homem", "antonio", "antônio", "daniel", "ricardo", "felipe", "fabio", "fábio"];
    const pistasGenero = generoAlvo === "female" ? pistasFemininas : pistasMasculinas;

    const naturalDoGenero = pool.find(
      (v) =>
        pistasNaturais.some((p) => v.name.toLowerCase().includes(p)) &&
        pistasGenero.some((p) => v.name.toLowerCase().includes(p))
    );
    if (naturalDoGenero) return naturalDoGenero;

    const qualquerNatural = pool.find((v) =>
      pistasNaturais.some((p) => v.name.toLowerCase().includes(p))
    );
    if (qualquerNatural) return qualquerNatural;

    return pool.find((v) => pistasGenero.some((p) => v.name.toLowerCase().includes(p))) || pool[0] || null;
  }

  function quebrarEmFrasesNaturais(texto) {
    const limpo = String(texto || "").replace(/\s+/g, " ").trim();
    if (!limpo) return [];

    const partes = limpo
      .split(/(?<=[.!?…])\s+|(?<=[:;—])\s+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const blocos = [];
    for (const parte of partes) {
      if (parte.length <= 135) {
        blocos.push(parte);
      } else {
        const subPartes = parte.split(/(?<=,)\s+/);
        let atual = "";
        for (const sub of subPartes) {
          if ((atual + " " + sub).trim().length <= 135) {
            atual = (atual + " " + sub).trim();
          } else {
            if (atual) blocos.push(atual);
            atual = sub.trim();
          }
        }
        if (atual) blocos.push(atual);
      }
    }
    return blocos;
  }

  function tocarSomSalto() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(360, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(920, ctx.currentTime + 0.16);
      gain.gain.setValueAtTime(0.07, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.21);
    } catch (_) {}
  }

  function detectarSentimentoTexto(texto) {
    const t = (texto || "").toLowerCase();
    if (state.naoSeEnvolva) return "discreto";
    if (/\b(parabéns|parabens|ótimo|otimo|legal|incrível|incrivel|feliz|alegria|boa|sucesso|adorei|tchau|até logo|ate logo)\b/.test(t)) {
      return "feliz";
    }
    if (/\b(difícil|dificil|problema|erro|triste|preocup|cansaço|cansaco|falha|duro|pesado)\b/.test(t)) {
      return "empatico";
    }
    if (/\b(como|qual|onde|por que|por quê|será|sera|explora|curios|descobrir|mapa|pesquis)\b|\?/.test(t)) {
      return "curioso";
    }
    if (/\b(analis|pensand|estratégia|estrategia|planej|sugest|alternativa|saída|saida)\b/.test(t)) {
      return "pensativo";
    }
    return "calmo";
  }

  function definirSentimento(novoSentimento) {
    state.sentimento = novoSentimento || "calmo";
    const root = document.getElementById("lumen-root");
    if (!root) return;
    root.dataset.sentimento = state.sentimento;
  }

  function acenarTchau(duracaoMs = 1700) {
    const root = document.getElementById("lumen-root");
    if (!root) return;
    definirSentimento("feliz");
    root.classList.add("dando-tchau");
    clearTimeout(state.timerTchau);
    state.timerTchau = setTimeout(() => {
      root.classList.remove("dando-tchau");
    }, duracaoMs);
  }

  document.addEventListener("mousemove", (ev) => {
    const mx = ev.clientX;
    const my = ev.clientY;

    if (state.ultimoMouseX !== null && state.ultimoMouseY !== null && state.despertouNaSessao) {
      const dx = mx - state.ultimoMouseX;
      const dy = my - state.ultimoMouseY;

      if (Math.hypot(dx, dy) > 1.5) {
        state.evasaoX = Math.max(-7.5, Math.min(7.5, state.evasaoX - dx * 0.24));
        state.evasaoY = Math.max(-7.5, Math.min(7.5, state.evasaoY - dy * 0.24));
      }
    }

    state.ultimoMouseX = mx;
    state.ultimoMouseY = my;

    const root = document.getElementById("lumen-root");
    if (!root || state.etapaOnboarding !== "concluido" || !state.despertouNaSessao) return;

    const r = root.getBoundingClientRect();
    const centroX = r.left + r.width / 2;
    const centroY = r.top + r.height / 2;
    const distX = centroX - mx;
    const distY = centroY - my;
    const dist = Math.hypot(distX, distY);

    if (dist < 190 && dist > 1) {
      if (!state.caminhandoNaTela && state.perfil.configurado) {
        iniciarCaminhadaConversa(10000);
      }
      const forca = ((190 - dist) / 190) * 4.5;
      state.evasaoX += (distX / dist) * forca;
      state.evasaoY += (distY / dist) * forca;
    }
  });

  function aplicarPosicaoCaminhada() {
    const root = document.getElementById("lumen-root");
    if (!root) return;
    root.style.transform = `translate3d(${Math.round(state.posX)}px, ${Math.round(state.posY)}px, 0)`;
  }

  function iniciarCaminhadaConversa(duracaoMs = 14000) {
    const root = document.getElementById("lumen-root");
    if (!root || !state.despertouNaSessao) return;

    if (!state.caminhandoNaTela) {
      const alvoX = -(Math.max(120, window.innerWidth * 0.35));
      const alvoY = -(Math.max(90, window.innerHeight * 0.28));
      state.posX = alvoX;
      state.posY = alvoY;
      state.velX = (Math.random() > 0.5 ? 1 : -1) * 1.35;
      state.velY = (Math.random() > 0.5 ? 1 : -1) * 0.9;
      state.evasaoX = 0;
      state.evasaoY = 0;
      state.caminhandoNaTela = true;
      root.classList.add("caminhando");
      aplicarPosicaoCaminhada();
    }

    const passoAnimacao = () => {
      if (!state.caminhandoNaTela || !state.despertouNaSessao) return;
      const r = root.getBoundingClientRect();
      const largura = r.width || 90;
      const altura = r.height || 120;

      const minX = -(window.innerWidth - largura - 24);
      const maxX = 0;
      const minY = -(window.innerHeight - altura - 24);
      const maxY = 0;

      const vxTotal = state.velX + state.evasaoX;
      const vyTotal = state.velY + state.evasaoY;

      state.posX += vxTotal;
      state.posY += vyTotal;

      state.evasaoX *= 0.88;
      state.evasaoY *= 0.88;

      if (state.posX <= minX) {
        state.posX = minX;
        state.velX = Math.abs(state.velX);
        state.evasaoX = Math.abs(state.evasaoX) * 0.5;
      } else if (state.posX >= maxX) {
        state.posX = maxX;
        state.velX = -Math.abs(state.velX);
        state.evasaoX = -Math.abs(state.evasaoX) * 0.5;
      }

      if (state.posY <= minY) {
        state.posY = minY;
        state.velY = Math.abs(state.velY);
        state.evasaoY = Math.abs(state.evasaoY) * 0.5;
      } else if (state.posY >= maxY) {
        state.posY = maxY;
        state.velY = -Math.abs(state.velY);
        state.evasaoY = -Math.abs(state.evasaoY) * 0.5;
      }

      aplicarPosicaoCaminhada();
      state.rafCaminhada = requestAnimationFrame(passoAnimacao);
    };

    cancelAnimationFrame(state.rafCaminhada);
    state.rafCaminhada = requestAnimationFrame(passoAnimacao);

    clearInterval(state.timerPasso);
    state.timerPasso = setInterval(() => {
      if (!state.caminhandoNaTela) return;
      state.velX = (Math.random() > 0.5 ? 1 : -1) * (1.05 + Math.random() * 0.55);
      state.velY = (Math.random() > 0.5 ? 1 : -1) * (0.7 + Math.random() * 0.45);
    }, 2600);

    clearTimeout(state.timerAutoMinimizar);
    state.timerAutoMinimizar = setTimeout(() => {
      if (!state.falando) {
        encerrarCaminhadaEMinimizar();
      }
    }, duracaoMs);
  }

  function encerrarCaminhadaEMinimizar() {
    state.caminhandoNaTela = false;
    state.despertouNaSessao = false;
    state.evasaoX = 0;
    state.evasaoY = 0;
    cancelAnimationFrame(state.rafCaminhada);
    clearInterval(state.timerPasso);

    const root = document.getElementById("lumen-root");
    if (root) {
      root.classList.remove("caminhando");
      root.style.transform = "translate3d(0px, 0px, 0)";
    }
    state.posX = 0;
    state.posY = 0;

    if (state.perfil.configurado && state.etapaOnboarding === "concluido") {
      state.minimizado = true;
      definirSentimento("calmo");
      renderizarEtapaOuCard();
    }
  }

  function templateRoboEvaExpressivo(modoBadge = false) {
    return `
      <div class="eva-figura ${modoBadge ? "eva-badge" : ""}">
        <div class="eva-cabeca">
          <div class="eva-visor">
            <div class="eva-olhos-linha">
              <span class="eva-olho esq"></span>
              <span class="eva-olho dir"></span>
            </div>
            <span class="eva-sorriso"></span>
          </div>
        </div>
        <div class="eva-corpo-linha">
          <span class="eva-braco esq"></span>
          <div class="eva-tronco">
            <span class="eva-anel"></span>
          </div>
          <span class="eva-braco dir"></span>
        </div>
      </div>
    `;
  }

  function injetarEstilosEInterface() {
    if (document.getElementById("lumen-root")) return;

    const style = document.createElement("style");
    style.textContent = `
      #lumen-root {
        position: fixed;
        right: 20px;
        bottom: 20px;
        z-index: 99999;
        font-family: 'Segoe UI', system-ui, sans-serif;
        display: flex;
        flex-direction: row;
        align-items: flex-end;
        gap: 12px;
        will-change: transform;
      }

      #lumen-root.caminhando #lumen-card {
        box-shadow: 0 22px 55px rgba(0, 0, 0, 0.85), 0 0 32px rgba(56, 189, 248, 0.45);
        border-color: rgba(56, 189, 248, 0.8);
      }

      #lumen-eva-mini {
        display: none;
        flex-direction: column;
        align-items: center;
        cursor: pointer;
        user-select: none;
        transition: transform 0.2s cubic-bezier(0.22, 1.35, 0.36, 1), opacity 0.2s ease;
        filter: drop-shadow(0 14px 24px rgba(0, 0, 0, 0.72));
      }

      #lumen-eva-mini:hover {
        transform: translateY(-4px) scale(1.06);
      }

      #lumen-eva-mini.visivel {
        display: flex;
      }

      #lumen-eva-mini.discreto {
        opacity: 0.94;
        transform: scale(0.98);
      }

      .eva-figura {
        display: flex;
        flex-direction: column;
        align-items: center;
        animation: evaFlutuar 3.2s ease-in-out infinite;
      }

      .eva-cabeca {
        width: 64px;
        height: 48px;
        background: radial-gradient(circle at 32% 24%, #ffffff 0%, #f1f5f9 58%, #cbd5e1 100%);
        border-radius: 32px 32px 24px 24px;
        border: 1px solid rgba(255, 255, 255, 0.95);
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: inset 0 -4px 9px rgba(148, 163, 184, 0.35), 0 6px 14px rgba(0, 0, 0, 0.25);
        transition: transform 0.2s ease;
      }

      .eva-visor {
        width: 48px;
        height: 28px;
        background: linear-gradient(180deg, #050b14, #0b192c);
        border-radius: 16px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 3px;
        border: 1px solid rgba(56, 189, 248, 0.4);
        box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.8);
      }

      .eva-olhos-linha {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 9px;
      }

      .eva-olho {
        width: 11px;
        height: 7px;
        border-radius: 999px;
        background: #22d3ee;
        box-shadow: 0 0 10px #22d3ee, 0 0 18px rgba(34, 211, 238, 0.75);
        transition: all 0.18s ease;
      }

      .eva-sorriso {
        width: 12px;
        height: 4px;
        border-bottom: 2px solid rgba(103, 232, 249, 0.85);
        border-radius: 0 0 10px 10px;
        opacity: 0.75;
        transition: all 0.18s ease;
      }

      #lumen-root[data-sentimento="feliz"] .eva-olho {
        height: 6px;
        border-radius: 12px 12px 2px 2px;
        background: #38bdf8;
      }

      #lumen-root[data-sentimento="feliz"] .eva-sorriso {
        width: 16px;
        height: 7px;
        border-bottom: 2.4px solid #67e8f9;
        border-radius: 0 0 14px 14px;
        opacity: 1;
      }

      #lumen-root[data-sentimento="curioso"] .eva-olho.esq {
        height: 9px;
        transform: translateY(-1px);
      }

      #lumen-root[data-sentimento="curioso"] .eva-olho.dir {
        height: 6px;
        transform: translateY(1px);
      }

      #lumen-root[data-sentimento="curioso"] .eva-cabeca {
        transform: rotate(-6deg);
      }

      #lumen-root[data-sentimento="curioso"] .eva-sorriso {
        width: 7px;
        height: 7px;
        border: 2px solid #67e8f9;
        border-radius: 50%;
        opacity: 0.95;
      }

      #lumen-root[data-sentimento="pensativo"] .eva-cabeca {
        transform: rotate(7deg);
      }

      #lumen-root[data-sentimento="pensativo"] .eva-olho {
        height: 5px;
        background: #7dd3fc;
      }

      #lumen-root[data-sentimento="pensativo"] .eva-sorriso {
        width: 10px;
        height: 0;
        border: none;
        border-top: 2px solid rgba(125, 211, 252, 0.8);
        border-radius: 999px;
      }

      #lumen-root[data-sentimento="empatico"] .eva-olho {
        height: 6px;
        background: #67e8f9;
      }

      #lumen-root[data-sentimento="empatico"] .eva-sorriso {
        width: 11px;
        height: 5px;
        border-bottom: 2px solid #a5f3fc;
        opacity: 0.9;
      }

      #lumen-root[data-sentimento="discreto"] .eva-olho {
        height: 2px;
        width: 9px;
        background: #94a3b8;
        box-shadow: none;
      }

      #lumen-root[data-sentimento="discreto"] .eva-sorriso {
        opacity: 0.25;
        width: 8px;
      }

      #lumen-root.falando .eva-sorriso {
        width: 12px;
        height: 7px;
        border: 2px solid #67e8f9;
        border-radius: 50%;
        opacity: 1;
        animation: lumenBocaArticulada 0.19s infinite alternate;
      }

      #lumen-root.falando .eva-olho {
        transform: scale(1.12);
      }

      #lumen-root.falando .eva-braco.esq {
        transform-origin: top center;
        animation: lumenGestoEsq 0.85s ease-in-out infinite alternate;
      }

      #lumen-root.falando .eva-braco.dir {
        transform-origin: top center;
        animation: lumenGestoDir 0.95s ease-in-out infinite alternate;
      }

      #lumen-root.dando-tchau .eva-braco.dir {
        transform-origin: top center;
        animation: lumenTchauAceno 0.32s ease-in-out infinite alternate;
      }

      #lumen-root.dando-tchau .eva-braco.esq {
        transform-origin: top center;
        transform: rotate(16deg);
      }

      @keyframes lumenBocaArticulada {
        from { transform: scaleY(0.55) scaleX(0.9); }
        to { transform: scaleY(1.25) scaleX(1.15); }
      }

      @keyframes lumenGestoEsq {
        from { transform: rotate(10deg); }
        to { transform: rotate(28deg) translateY(-2px); }
      }

      @keyframes lumenGestoDir {
        from { transform: rotate(-10deg); }
        to { transform: rotate(-26deg) translateY(-2px); }
      }

      @keyframes lumenTchauAceno {
        from { transform: rotate(-115deg); }
        to { transform: rotate(-155deg); }
      }

      .eva-corpo-linha {
        display: flex;
        align-items: flex-start;
        gap: 4px;
        margin-top: 3px;
      }

      .eva-braco {
        width: 7px;
        height: 28px;
        margin-top: 4px;
        border-radius: 999px;
        background: linear-gradient(180deg, #ffffff, #cbd5e1);
        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.35);
        transform-origin: top center;
        transition: transform 0.2s ease;
      }

      .eva-braco.esq { transform: rotate(11deg); }
      .eva-braco.dir { transform: rotate(-11deg); }

      .eva-tronco {
        width: 42px;
        height: 48px;
        background: radial-gradient(circle at 35% 22%, #ffffff 0%, #f1f5f9 62%, #cbd5e1 100%);
        border-radius: 14px 14px 28px 28px;
        border: 1px solid rgba(255, 255, 255, 0.9);
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: inset 0 -5px 10px rgba(148, 163, 184, 0.35);
      }

      .eva-anel {
        width: 15px;
        height: 15px;
        border-radius: 50%;
        border: 2.2px solid #38bdf8;
        background: rgba(56, 189, 248, 0.18);
        box-shadow: 0 0 10px rgba(56, 189, 248, 0.55);
        transition: border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
      }

      #lumen-root.em-espera .eva-anel {
        border-color: #ef4444;
        background: rgba(239, 68, 68, 0.22);
        box-shadow: 0 0 11px rgba(239, 68, 68, 0.72);
      }

      .eva-figura.eva-badge {
        animation: none;
        width: 38px;
        height: 38px;
        border-radius: 50%;
        background: radial-gradient(circle at 35% 30%, #ffffff, #cbd5e1);
        border: 2px solid #7dd3fc;
        justify-content: center;
        box-shadow: 0 0 14px rgba(56, 189, 248, 0.45);
      }

      .eva-figura.eva-badge .eva-cabeca {
        width: 30px;
        height: 22px;
        border-radius: 14px;
        box-shadow: none;
        border: none;
        background: transparent;
      }

      .eva-figura.eva-badge .eva-visor {
        width: 28px;
        height: 16px;
        gap: 1px;
        border-radius: 9px;
      }

      .eva-figura.eva-badge .eva-olhos-linha {
        gap: 6px;
      }

      .eva-figura.eva-badge .eva-olho {
        width: 6px;
        height: 4px;
      }

      .eva-figura.eva-badge .eva-sorriso {
        width: 8px;
        height: 2px;
      }

      .eva-figura.eva-badge .eva-corpo-linha {
        display: none;
      }

      @keyframes evaFlutuar {
        0%, 100% { transform: translateY(0px); }
        50% { transform: translateY(-6px); }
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
        transition: box-shadow 0.25s ease, opacity 0.2s ease, border-color 0.2s ease;
      }

      #lumen-card.visivel {
        display: flex;
      }

      #lumen-card.lumen-saltando {
        box-shadow: 0 24px 60px rgba(0, 0, 0, 0.85), 0 0 38px rgba(56, 189, 248, 0.65);
        border-color: #38bdf8;
      }

      #lumen-card.lumen-discreto {
        opacity: 0.72;
      }

      .lumen-topo {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-bottom: 10px;
      }

      .lumen-identidade {
        display: flex;
        align-items: center;
        gap: 10px;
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

      .lumen-topo-btns {
        display: flex;
        gap: 5px;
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

      .lumen-icon-btn:hover {
        border-color: #38bdf8;
        color: #fff;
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
    root.dataset.sentimento = state.sentimento;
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

      <div id="lumen-eva-mini" title="LÚMEN — Clique nele para acordar e conversar">
        ${templateRoboEvaExpressivo(false)}
      </div>

      <div id="lumen-card">
        <div class="lumen-topo">
          <div class="lumen-identidade">
            ${templateRoboEvaExpressivo(true)}
            <div class="lumen-titulo">
              <strong>LÚMEN</strong>
              <span id="lumen-status-texto">Em espera</span>
            </div>
          </div>
          <div class="lumen-topo-btns">
            <button id="lumen-btn-perfil" class="lumen-icon-btn" type="button" title="Reconfigurar perfil">
              ⚙ Perfil
            </button>
            <button id="lumen-btn-minimizar" class="lumen-icon-btn" type="button" title="Voltar ao descanso">
              —
            </button>
          </div>
        </div>

        <div id="lumen-fala" class="lumen-fala-box">
          Clique no robô para acordar e começar a conversar.
        </div>

        <div id="lumen-step-container"></div>

        <div id="lumen-controles-principais" class="lumen-acoes">
          <button id="lumen-btn-escuta" class="lumen-btn" type="button">🎙 Ativar Escuta</button>
          <button id="lumen-btn-silencio" class="lumen-btn" type="button">🤫 Não se envolva</button>
        </div>
      </div>
    `;

    document.body.appendChild(root);

    document.getElementById("lumen-btn-sim-config").addEventListener("click", () => {
      definirSentimento("curioso");
      state.etapaOnboarding = "sexo";
      state.minimizado = false;
      renderizarEtapaOuCard();
    });

    document.getElementById("lumen-btn-depois-config").addEventListener("click", adiarConviteTemporariamente);

    document.getElementById("lumen-eva-mini").addEventListener("click", despertarRoboPorClique);

    document.getElementById("lumen-btn-minimizar").addEventListener("click", () => {
      acenarTchau(1300);
      encerrarCaminhadaEMinimizar();
    });

    document.getElementById("lumen-btn-perfil").addEventListener("click", () => {
      definirSentimento("curioso");
      state.minimizado = false;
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
      state.minimizado = false;
    } else {
      state.etapaOnboarding = "concluido";
      state.minimizado = true;
      state.despertouNaSessao = false;
      definirSentimento("calmo");
    }

    renderizarEtapaOuCard();
  }

  function renderizarEtapaOuCard() {
    const balao = document.getElementById("lumen-balao-convite");
    const miniEva = document.getElementById("lumen-eva-mini");
    const card = document.getElementById("lumen-card");
    const stepBox = document.getElementById("lumen-step-container");
    const falaBox = document.getElementById("lumen-fala");

    if (!balao || !miniEva || !card || !stepBox) return;

    if (state.etapaOnboarding === "convite") {
      balao.classList.add("visivel");
      miniEva.classList.remove("visivel");
      card.classList.remove("visivel");
      return;
    }

    balao.classList.remove("visivel");
    atualizarBadgePerfil();

    const emConfiguracao = state.etapaOnboarding === "sexo" || state.etapaOnboarding === "idade";

    if (state.minimizado && state.etapaOnboarding === "concluido") {
      card.classList.remove("visivel");
      miniEva.classList.add("visivel");
      return;
    }

    if (emConfiguracao) {
      miniEva.classList.remove("visivel");
    } else {
      miniEva.classList.add("visivel");
    }
    card.classList.add("visivel");

    if (state.etapaOnboarding === "sexo") {
      if (falaBox) falaBox.textContent = "Passo 1 de 2: Qual é o sexo do operador para eu ajustar a voz e o tratamento?";
      stepBox.innerHTML = `
        <div class="lumen-step-box">
          <input id="lumen-draft-nome" type="text" placeholder="Seu nome (opcional)" value="${state.perfil.nome === "Operador" ? "" : state.perfil.nome}" />
          <select id="lumen-draft-sexo">
            <option value="masculino" ${state.perfil.sexo === "masculino" ? "selected" : ""}>Masculino</option>
            <option value="feminino" ${state.perfil.sexo === "feminino" ? "selected" : ""}>Feminino</option>
          </select>
          <button id="lumen-avancar-idade" class="lumen-btn ativo" type="button">Próximo: Idade →</button>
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
      if (falaBox) falaBox.textContent = "Passo 2 de 2: Qual é a sua idade? Ao salvar, fico pronto e espero seu clique para despertar.";
      stepBox.innerHTML = `
        <div class="lumen-step-box">
          <input id="lumen-draft-idade" type="number" min="3" max="110" placeholder="Idade atual (ex: 38 ou 10)" value="${idadeAtualSugerida}" />
          <button id="lumen-concluir-perfil" class="lumen-btn ativo" type="button">Salvar e Deixar em Espera</button>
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
      });
      return;
    }

    stepBox.innerHTML = "";
  }

  function atualizarBadgePerfil() {
    const root = document.getElementById("lumen-root");
    const statusEl = document.getElementById("lumen-status-texto");
    const miniEva = document.getElementById("lumen-eva-mini");
    const idade = calcularIdadeAtual();
    const emEspera = !state.despertouNaSessao;
    const modo = emEspera
      ? "Em espera (clique)"
      : state.naoSeEnvolva
        ? "Discreto"
        : state.escutaAtiva
          ? "Ouvindo"
          : "Ativo";

    if (root) {
      root.classList.toggle("em-espera", emEspera);
    }
    if (statusEl) {
      statusEl.textContent = `${modo} • ${state.perfil.nome} (${idade}a)`;
    }
    if (miniEva) {
      miniEva.classList.toggle("ouvindo", state.despertouNaSessao && state.escutaAtiva && !state.naoSeEnvolva);
      miniEva.classList.toggle("discreto", emEspera || state.naoSeEnvolva);
      miniEva.title = state.despertouNaSessao
        ? `LÚMEN (${modo}) — Ativo e interagindo.`
        : `LÚMEN em espera (sinal vermelho) — Clique nele para acordar e falar.`;
    }
  }

  function saltarNaTela() {
    state.minimizado = false;
    renderizarEtapaOuCard();
    const card = document.getElementById("lumen-card");
    if (!card) return;
    tocarSomSalto();
    card.classList.remove("lumen-discreto");
    card.classList.add("lumen-saltando");
    setTimeout(() => card.classList.remove("lumen-saltando"), 1400);
    iniciarCaminhadaConversa(14000);
  }

  function falar(texto, langPrefix = "pt") {
    const falaBox = document.getElementById("lumen-fala");
    const root = document.getElementById("lumen-root");
    if (falaBox) falaBox.textContent = texto;

    const sentimento = detectarSentimentoTexto(texto);
    definirSentimento(sentimento);
    if (/\b(tchau|até logo|ate logo|flw|falou)\b/i.test(texto)) {
      acenarTchau(1800);
    }

    if (state.despertouNaSessao && !state.caminhandoNaTela && state.perfil.configurado && state.etapaOnboarding === "concluido") {
      iniciarCaminhadaConversa(12000);
    }

    if (!("speechSynthesis" in window)) {
      if (state.despertouNaSessao) iniciarCaminhadaConversa(8000);
      return;
    }

    window.speechSynthesis.cancel();

    const blocos = quebrarEmFrasesNaturais(texto);
    if (!blocos.length) return;

    const cfg = obterConfigVozEPostura();
    const vozEscolhida = selecionarMelhorVoz(cfg.generoVozAlvo, langPrefix);

    let ajusteRate = 0;
    let ajustePitch = 0;
    if (sentimento === "feliz") {
      ajusteRate = 0.04;
      ajustePitch = 0.03;
    } else if (sentimento === "empatico" || sentimento === "calmo") {
      ajusteRate = -0.04;
      ajustePitch = -0.02;
    } else if (sentimento === "pensativo") {
      ajusteRate = -0.05;
    }

    const rateBase = Math.max(0.78, Math.min(1.18, cfg.rate + ajusteRate));
    const pitchBase = Math.max(0.68, Math.min(1.32, cfg.pitch + ajustePitch));

    state.falando = true;
    clearTimeout(state.timerAutoMinimizar);
    if (root) root.classList.add("falando");

    blocos.forEach((trecho, idx) => {
      const utter = new SpeechSynthesisUtterance(trecho);
      if (vozEscolhida) utter.voice = vozEscolhida;
      utter.lang = langPrefix === "pt" ? "pt-BR" : langPrefix;
      utter.rate = Math.max(0.75, Math.min(1.2, rateBase + (idx % 2 === 0 ? 0.015 : -0.015)));
      utter.pitch = Math.max(0.65, Math.min(1.35, pitchBase + (trecho.endsWith("?") ? 0.04 : 0)));

      utter.onstart = () => {
        state.falando = true;
        if (root) root.classList.add("falando");
      };

      const finalizarSeUltimo = () => {
        if (idx === blocos.length - 1) {
          state.falando = false;
          if (root) root.classList.remove("falando");
          if (state.despertouNaSessao) iniciarCaminhadaConversa(9000);
        }
      };

      utter.onend = finalizarSeUltimo;
      utter.onerror = finalizarSeUltimo;

      window.speechSynthesis.speak(utter);
    });
  }

  function alternarModoNaoSeEnvolva(ativar) {
    state.naoSeEnvolva = ativar;
    const card = document.getElementById("lumen-card");
    const btn = document.getElementById("lumen-btn-silencio");
    definirSentimento(ativar ? "discreto" : "calmo");
    if (card) card.classList.toggle("lumen-discreto", ativar);
    if (btn) {
      btn.classList.toggle("alerta", ativar);
      btn.textContent = ativar ? "👂 Pode falar agora" : "🤫 Não se envolva";
    }
    atualizarBadgePerfil();

    if (ativar) {
      falar("Entendido. Não vou me envolver na conversa e trarei sugestões quando encerrarem.");
      clearTimeout(state.timerAutoMinimizar);
      state.timerAutoMinimizar = setTimeout(() => encerrarCaminhadaEMinimizar(), 3500);
    } else {
      state.despertouNaSessao = true;
      saltarNaTela();
      gerarSugestaoPosConversa();
    }
  }

  async function gerarSugestaoPosConversa() {
    if (!state.contextoConversa.length) {
      definirSentimento("curioso");
      falar("Estou de volta e atento. Como posso ajudar?");
      return;
    }
    const resumo = state.contextoConversa.slice(-6).join(" | ");
    state.contextoConversa = [];
    await responderComIA(
      `A conversa humana terminou. Dê 2 sugestões práticas e diretas sobre: "${resumo}".`,
      true
    );
  }

  async function processarFalaCapturada(frase) {
    if (!state.despertouNaSessao) return;

    const limpa = frase.trim();
    if (!limpa) return;

    const lower = limpa.toLowerCase();
    const chamouLumen = lower.includes("lúmen") || lower.includes("lumen");

    if (lower.includes("tchau") || lower.includes("até logo") || lower.includes("ate logo")) {
      saltarNaTela();
      acenarTchau(1900);
      falar(`Tchau, ${state.perfil.nome}! Até a próxima.`);
      setTimeout(() => encerrarCaminhadaEMinimizar(), 2200);
      return;
    }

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
          definirSentimento("pensativo");
          const card = document.getElementById("lumen-card");
          const btn = document.getElementById("lumen-btn-silencio");
          if (card) card.classList.remove("lumen-discreto");
          if (btn) {
            btn.classList.remove("alerta");
            btn.textContent = "🤫 Não se envolva";
          }
          atualizarBadgePerfil();
          saltarNaTela();
          gerarSugestaoPosConversa();
        }
      }, 12000);
      return;
    }

    if (chamouLumen) {
      definirSentimento("feliz");
      saltarNaTela();
    }

    if (lower.includes("mapa") || lower.includes("rota para") || lower.includes("como chegar")) {
      const destino = limpa.replace(/l[úu]men|abrir|mapa|rota para|como chegar/gi, "").trim();
      definirSentimento("curioso");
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
      definirSentimento("curioso");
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
        definirSentimento("feliz");
        falar("Enviando comando para o Núcleo IA.");
        btnCriar.click();
        return;
      }
    }

    const parecePergunta = limpa.endsWith("?") || /\b(como|qual|quem|onde|por que|traduz|ajuda|saída|solução)\b/i.test(limpa);
    if (chamouLumen || parecePergunta) {
      if (!chamouLumen) {
        definirSentimento("curioso");
        saltarNaTela();
      }
      await responderComIA(limpa, false);
    } else {
      state.contextoConversa.push(limpa);
    }
  }

  async function responderComIA(mensagemUsuario, isSugestaoPosConversa) {
    const cfg = obterConfigVozEPostura();
    const falaBox = document.getElementById("lumen-fala");
    definirSentimento("pensativo");
    if (falaBox) falaBox.textContent = "Pensando...";
    iniciarCaminhadaConversa(14000);

    const instrucao = `Você é LÚMEN, assistente virtual do Núcleo IA.
Perfil: Nome "${state.perfil.nome}", ${cfg.estilo}.
Responda no mesmo idioma ou no idioma pedido, de forma curta (até 2-3 frases) e útil.
${isSugestaoPosConversa ? "Dê sugestões sobre a conversa encerrada." : ""}
Mensagem: ${mensagemUsuario}`;

    try {
      const resp = await fetch("/api/gerar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: instrucao, mode: "free" })
      });
      const dados = await resp.json();
      const texto = (dados.reply || dados.text || dados.code || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
      falar(texto ? texto.slice(0, 380) : "Não recebi resposta do servidor agora.");
    } catch (_) {
      definirSentimento("empatico");
      falar("Estou sem acesso ao servidor no momento.");
    }
  }

  function iniciarEscutaContinua(silenciosoSeBloqueado = false) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const btn = document.getElementById("lumen-btn-escuta");

    if (!SpeechRecognition) {
      if (!silenciosoSeBloqueado) {
        falar("Seu navegador não suporta reconhecimento de voz.");
      }
      return;
    }

    if (state.recognition) {
      try {
        state.recognition.onend = null;
        state.recognition.stop();
      } catch (_) {}
      state.recognition = null;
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
    rec.interimResults = true;

    rec.onresult = (event) => {
      if (!state.despertouNaSessao) return;
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcricao = (res[0] && res[0].transcript ? res[0].transcript : "").trim();
        if (!transcricao) continue;

        const lower = transcricao.toLowerCase();
        const chamouLumen = lower.includes("lúmen") || lower.includes("lumen");

        if (chamouLumen && transcricao !== state.ultimaFraseAcionada && transcricao.split(/\s+/).length >= 2) {
          state.ultimaFraseAcionada = transcricao;
          processarFalaCapturada(transcricao);
          setTimeout(() => {
            if (state.ultimaFraseAcionada === transcricao) state.ultimaFraseAcionada = "";
          }, 2500);
          continue;
        }

        if (res.isFinal && transcricao !== state.ultimaFraseAcionada) {
          state.ultimaFraseAcionada = transcricao;
          processarFalaCapturada(transcricao);
          setTimeout(() => {
            if (state.ultimaFraseAcionada === transcricao) state.ultimaFraseAcionada = "";
          }, 2000);
        }
      }
    };

    rec.onerror = (event) => {
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        state.escutaAtiva = false;
        if (btn) {
          btn.classList.remove("ativo");
          btn.textContent = "🎙 Ativar Escuta";
        }
        atualizarBadgePerfil();
        if (!silenciosoSeBloqueado) {
          alert("Permissão de microfone bloqueada no navegador. Libere o microfone na barra de endereço.");
        }
      }
    };

    rec.onend = () => {
      if (state.escutaAtiva && state.despertouNaSessao) {
        setTimeout(() => {
          if (!state.escutaAtiva || !state.despertouNaSessao) return;
          try {
            rec.start();
          } catch (_) {}
        }, 250);
      }
    };

    state.recognition = rec;
    try {
      rec.start();
    } catch (_) {}
  }

  function alternarEscutaContinua() {
    const btn = document.getElementById("lumen-btn-escuta");

    if (state.escutaAtiva) {
      state.escutaAtiva = false;
      if (state.recognition) {
        try {
          state.recognition.stop();
        } catch (_) {}
      }
      if (btn) {
        btn.classList.remove("ativo");
        btn.textContent = "🎙 Ativar Escuta";
      }
      atualizarBadgePerfil();
      return;
    }

    state.despertouNaSessao = true;
    iniciarEscutaContinua(false);
    definirSentimento("feliz");
    saltarNaTela();
    falar(`Escuta sempre ativa ligada, ${state.perfil.nome}.`);
  }

  window.addEventListener("DOMContentLoaded", injetarEstilosEInterface);
})();
