(function () {
  "use strict";

  const STORAGE_KEY_PERFIL = "lumen_operador_perfil_v2";
  const STORAGE_KEY_ADIADO = "lumen_convite_adiado_v1";

  const state = {
    escutaAtiva: false,
    naoSeEnvolva: false,
    falando: false,
    minimizado: false,
    caminhandoNaTela: false,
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
    contextoConversa: [],
    timerFimConversa: null,
    timerAutoMinimizar: null,
    vozesDisponiveis: [],
    etapaOnboarding: "convite", // "convite" | "sexo" | "idade" | "concluido"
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
    state.etapaOnboarding = "concluido";
    state.minimizado = true;
    renderizarEtapaOuCard();
  }

  function adiarConviteTemporariamente() {
    try {
      localStorage.setItem(STORAGE_KEY_ADIADO, "1");
    } catch (_) {}
    state.etapaOnboarding = "concluido";
    state.minimizado = true;
    renderizarEtapaOuCard();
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

    const pistasFemininas = ["female", "mulher", "maria", "francisca", "luciana", "vitoria", "vitória", "thalita", "camila", "google português"];
    const pistasMasculinas = ["male", "homem", "daniel", "antonio", "antônio", "ricardo", "felipe", "fabio", "fábio"];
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

  /* ========================================================================
     CAMINHADA LIVRE PELO SITE + DESVIO DO MOVIMENTO DO MOUSE
     ======================================================================== */
  document.addEventListener("mousemove", (ev) => {
    const mx = ev.clientX;
    const my = ev.clientY;

    if (state.ultimoMouseX !== null && state.ultimoMouseY !== null) {
      const dx = mx - state.ultimoMouseX;
      const dy = my - state.ultimoMouseY;

      // Se o mouse esta se movendo, joga a evasao para o lado oposto
      if (Math.hypot(dx, dy) > 1.5) {
        state.evasaoX = Math.max(-7.5, Math.min(7.5, state.evasaoX - dx * 0.22));
        state.evasaoY = Math.max(-7.5, Math.min(7.5, state.evasaoY - dy * 0.22));
      }
    }

    state.ultimoMouseX = mx;
    state.ultimoMouseY = my;

    // Afastamento extra se o cursor se aproximar do Lumen enquanto visivel
    const root = document.getElementById("lumen-root");
    if (!root || state.etapaOnboarding !== "concluido") return;

    const r = root.getBoundingClientRect();
    const centroX = r.left + r.width / 2;
    const centroY = r.top + r.height / 2;
    const distX = centroX - mx;
    const distY = centroY - my;
    const dist = Math.hypot(distX, distY);

    if (dist < 185 && dist > 1) {
      if (!state.caminhandoNaTela && state.perfil.configurado) {
        iniciarCaminhadaConversa(10000);
      }
      const forca = ((185 - dist) / 185) * 4.2;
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
    if (!root) return;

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
      if (!state.caminhandoNaTela) return;
      const r = root.getBoundingClientRect();
      const largura = r.width || 325;
      const altura = r.height || 180;

      const minX = -(window.innerWidth - largura - 24);
      const maxX = 0;
      const minY = -(window.innerHeight - altura - 24);
      const maxY = 0;

      const vxTotal = state.velX + state.evasaoX;
      const vyTotal = state.velY + state.evasaoY;

      state.posX += vxTotal;
      state.posY += vyTotal;

      // Decaimento suave da impulsao de evasao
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
      renderizarEtapaOuCard();
    }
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
        flex-direction: column;
        align-items: flex-end;
        gap: 10px;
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
        animation: evaFlutuar 3.2s ease-in-out infinite;
        transition: transform 0.25s cubic-bezier(0.22, 1.35, 0.36, 1), opacity 0.25s ease;
        filter: drop-shadow(0 12px 22px rgba(0, 0, 0, 0.65));
      }

      #lumen-eva-mini:hover {
        transform: translateY(-4px) scale(1.06);
      }

      #lumen-eva-mini.visivel {
        display: flex;
      }

      #lumen-eva-mini.discreto {
        opacity: 0.62;
        transform: scale(0.92);
      }

      .eva-cabeca {
        width: 58px;
        height: 44px;
        background: linear-gradient(165deg, #ffffff 0%, #e2e8f0 68%, #cbd5e1 100%);
        border-radius: 29px 29px 22px 22px;
        border: 1px solid rgba(255, 255, 255, 0.9);
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: inset 0 -4px 8px rgba(148, 163, 184, 0.35);
      }

      .eva-visor {
        width: 44px;
        height: 24px;
        background: #070d18;
        border-radius: 14px;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 10px;
        border: 1px solid rgba(56, 189, 248, 0.35);
      }

      .eva-olho {
        width: 10px;
        height: 6px;
        border-radius: 999px;
        background: #38bdf8;
        box-shadow: 0 0 10px #38bdf8, 0 0 18px rgba(56, 189, 248, 0.7);
        transition: all 0.2s ease;
      }

      #lumen-eva-mini.ouvindo .eva-olho {
        height: 8px;
        background: #22d3ee;
        box-shadow: 0 0 12px #22d3ee;
      }

      #lumen-eva-mini.falando .eva-olho,
      #lumen-card.lumen-falando .eva-olho {
        height: 9px;
        border-radius: 50%;
        background: #7dd3fc;
        animation: evaOlhoPulsar 0.28s infinite alternate;
      }

      #lumen-eva-mini.discreto .eva-olho {
        height: 2px;
        width: 9px;
        background: #94a3b8;
        box-shadow: none;
      }

      @keyframes evaOlhoPulsar {
        from { transform: scale(0.9); }
        to { transform: scale(1.22); }
      }

      .eva-corpo-linha {
        display: flex;
        align-items: flex-start;
        gap: 4px;
        margin-top: 3px;
      }

      .eva-braco {
        width: 7px;
        height: 26px;
        margin-top: 4px;
        border-radius: 999px;
        background: linear-gradient(180deg, #f8fafc, #cbd5e1);
        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.35);
      }

      .eva-braco.esq { transform: rotate(12deg); }
      .eva-braco.dir { transform: rotate(-12deg); }

      .eva-tronco {
        width: 38px;
        height: 44px;
        background: linear-gradient(165deg, #ffffff 0%, #e2e8f0 70%, #cbd5e1 100%);
        border-radius: 14px 14px 26px 26px;
        border: 1px solid rgba(255, 255, 255, 0.85);
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: inset 0 -5px 10px rgba(148, 163, 184, 0.35);
      }

      .eva-anel {
        width: 14px;
        height: 14px;
        border-radius: 50%;
        border: 2px solid rgba(56, 189, 248, 0.55);
        background: rgba(14, 165, 233, 0.12);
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
        transition: box-shadow 0.35s ease, opacity 0.25s ease, border-color 0.25s ease;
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

      .lumen-mini-eva-badge {
        width: 38px;
        height: 38px;
        border-radius: 50%;
        background: linear-gradient(160deg, #ffffff, #cbd5e1);
        border: 2px solid #7dd3fc;
        display: flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 0 14px rgba(56, 189, 248, 0.45);
      }

      .lumen-mini-eva-badge .eva-visor {
        width: 28px;
        height: 15px;
        gap: 6px;
      }

      .lumen-mini-eva-badge .eva-olho {
        width: 6px;
        height: 4px;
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

      <div id="lumen-eva-mini" title="LÚMEN (estilo EVA) — Clique para chamar ou diga 'Lúmen'">
        <div class="eva-cabeca">
          <div class="eva-visor">
            <span class="eva-olho"></span>
            <span class="eva-olho"></span>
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

      <div id="lumen-card">
        <div class="lumen-topo">
          <div class="lumen-identidade">
            <div class="lumen-mini-eva-badge">
              <div class="eva-visor">
                <span class="eva-olho"></span>
                <span class="eva-olho"></span>
              </div>
            </div>
            <div class="lumen-titulo">
              <strong>LÚMEN</strong>
              <span id="lumen-status-texto">Pronto</span>
            </div>
          </div>
          <div class="lumen-topo-btns">
            <button id="lumen-btn-perfil" class="lumen-icon-btn" type="button" title="Reconfigurar perfil">
              ⚙ Perfil
            </button>
            <button id="lumen-btn-minimizar" class="lumen-icon-btn" type="button" title="Minimizar para robô EVA">
              —
            </button>
          </div>
        </div>

        <div id="lumen-fala" class="lumen-fala-box">
          Olá! Eu sou o LÚMEN. Chame "Lúmen" ou use os botões abaixo.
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
      state.etapaOnboarding = "sexo";
      state.minimizado = false;
      renderizarEtapaOuCard();
    });

    document.getElementById("lumen-btn-depois-config").addEventListener("click", adiarConviteTemporariamente);

    document.getElementById("lumen-eva-mini").addEventListener("click", () => {
      saltarNaTela();
      iniciarCaminhadaConversa(14000);
      falar(`Oi, ${state.perfil.nome}! Estou aqui com você.`);
    });

    document.getElementById("lumen-btn-minimizar").addEventListener("click", () => {
      encerrarCaminhadaEMinimizar();
    });

    document.getElementById("lumen-btn-perfil").addEventListener("click", () => {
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

    if (state.minimizado && state.etapaOnboarding === "concluido") {
      miniEva.classList.add("visivel");
      card.classList.remove("visivel");
      return;
    }

    miniEva.classList.remove("visivel");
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
      if (falaBox) falaBox.textContent = "Passo 2 de 2: Qual é a sua idade? Salvarei neste navegador e depois vou me minimizar como EVA em escuta.";
      stepBox.innerHTML = `
        <div class="lumen-step-box">
          <input id="lumen-draft-idade" type="number" min="3" max="110" placeholder="Idade atual (ex: 38 ou 10)" value="${idadeAtualSugerida}" />
          <button id="lumen-concluir-perfil" class="lumen-btn ativo" type="button">Salvar e Minimizar</button>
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
        falar(`Pronto, ${state.perfil.nome}! Perfil salvo para ${calcularIdadeAtual()} anos. Estou em escuta contínua.`);
      });
      return;
    }

    stepBox.innerHTML = "";
  }

  function atualizarBadgePerfil() {
    const statusEl = document.getElementById("lumen-status-texto");
    const miniEva = document.getElementById("lumen-eva-mini");
    const idade = calcularIdadeAtual();
    const modo = state.naoSeEnvolva ? "Discreto" : state.escutaAtiva ? "Ouvindo" : "Pronto";

    if (statusEl) {
      statusEl.textContent = `${modo} • ${state.perfil.nome} (${idade}a)`;
    }
    if (miniEva) {
      miniEva.classList.toggle("ouvindo", state.escutaAtiva && !state.naoSeEnvolva);
      miniEva.classList.toggle("discreto", state.naoSeEnvolva);
      miniEva.title = `LÚMEN (${modo}) — ${state.perfil.nome}, ${idade} anos. Clique para chamar.`;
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
    const card = document.getElementById("lumen-card");
    const miniEva = document.getElementById("lumen-eva-mini");
    if (falaBox) falaBox.textContent = texto;

    if (!state.caminhandoNaTela && state.perfil.configurado && state.etapaOnboarding === "concluido") {
      iniciarCaminhadaConversa(12000);
    }

    if (!("speechSynthesis" in window)) {
      iniciarCaminhadaConversa(8000);
      return;
    }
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
      clearTimeout(state.timerAutoMinimizar);
      if (card) card.classList.add("lumen-falando");
      if (miniEva) miniEva.classList.add("falando");
    };

    utter.onend = utter.onerror = () => {
      state.falando = false;
      if (card) card.classList.remove("lumen-falando");
      if (miniEva) miniEva.classList.remove("falando");
      iniciarCaminhadaConversa(9000);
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
      btn.textContent = ativar ? "👂 Pode falar agora" : "🤫 Não se envolva";
    }
    atualizarBadgePerfil();

    if (ativar) {
      falar("Entendido. Não vou me envolver na conversa e trarei sugestões quando encerrarem.");
      clearTimeout(state.timerAutoMinimizar);
      state.timerAutoMinimizar = setTimeout(() => encerrarCaminhadaEMinimizar(), 3500);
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
      `A conversa humana terminou. Dê 2 sugestões práticas e diretas sobre: "${resumo}".`,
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
            btn.textContent = "🤫 Não se envolva";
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
        falar("Enviando comando para o Núcleo IA.");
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
      falar("Estou sem acesso ao servidor no momento.");
    }
  }

  function alternarEscutaContinua() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const btn = document.getElementById("lumen-btn-escuta");

    if (!SpeechRecognition) {
      falar("Seu navegador não suporta reconhecimento de voz contínuo.");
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
        alert("Permissão de microfone bloqueada no navegador.");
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
