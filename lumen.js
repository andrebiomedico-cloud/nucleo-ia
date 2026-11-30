/* ==========================================================================
   LÚMEN — Assistente Virtual Evolutivo do Núcleo IA (Módulo Independente)
   ========================================================================== */
(function () {
  if (window.__LUMEN_INICIADO__) return;
  window.__LUMEN_INICIADO__ = true;

  const STORAGE_PERFIL = "nucleo_lumen_perfil_v1";

  let perfil = carregarPerfil();
  let escutaAtiva = false;
  let modoNaoEnvolver = false;
  let falandoAgora = false;
  let reconhecimento = null;
  let reinicioTimer = null;
  let silencioConversaTimer = null;
  let bufferConversa = [];
  let vozesDisponiveis = [];

  function carregarPerfil() {
    try {
      const salvo = JSON.parse(localStorage.getItem(STORAGE_PERFIL) || "null");
      if (salvo && salvo.sexo && salvo.anoNascimento) return salvo;
    } catch (_) {}
    return null;
  }

  function salvarPerfil(novoPerfil) {
    perfil = novoPerfil;
    try {
      localStorage.setItem(STORAGE_PERFIL, JSON.stringify(novoPerfil));
    } catch (_) {}
  }

  function calcularIdade(anoNascimento) {
    const anoAtual = new Date().getFullYear();
    return Math.max(3, Math.min(110, anoAtual - Number(anoNascimento || 1995)));
  }

  function obterFaixaEtaria(idade) {
    if (idade <= 11) return "crianca";
    if (idade <= 17) return "adolescente";
    return "adulto";
  }

  /* ========================================================================
     1. INJEÇÃO DE ESTILOS E INTERFACE HOLOGRÁFICA DO LÚMEN
     ======================================================================== */
  const style = document.createElement("style");
  style.textContent = `
    #lumen-dock {
      position: fixed;
      right: 22px;
      bottom: 22px;
      z-index: 99998;
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 10px;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
      transition: all 0.35s cubic-bezier(0.22, 1, 0.36, 1);
    }

    #lumen-dock.lumen-salto {
      right: 50%;
      bottom: 50%;
      transform: translate(50%, 50%) scale(1.16);
      align-items: center;
    }

    #lumen-backdrop {
      position: fixed;
      inset: 0;
      background: radial-gradient(circle at center, rgba(14, 165, 233, 0.16), rgba(5, 8, 15, 0.72));
      backdrop-filter: blur(4px);
      z-index: 99997;
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.3s ease;
    }

    #lumen-backdrop.ativo {
      opacity: 1;
      pointer-events: auto;
    }

    #lumen-avatar-wrap {
      position: relative;
      width: 118px;
      height: 128px;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      user-select: none;
    }

    .lumen-portal {
      position: absolute;
      bottom: 6px;
      width: 104px;
      height: 28px;
      border-radius: 50%;
      background: radial-gradient(ellipse at center, rgba(34, 211, 238, 0.55), rgba(6, 182, 212, 0.05) 72%);
      border: 2px solid rgba(34, 211, 238, 0.75);
      box-shadow: 0 0 22px rgba(34, 211, 238, 0.65);
      transition: transform 0.3s ease, box-shadow 0.3s ease;
    }

    #lumen-dock.lumen-salto .lumen-portal {
      transform: scale(1.22);
      box-shadow: 0 0 36px rgba(56, 189, 248, 0.95);
    }

    .lumen-robo {
      position: relative;
      z-index: 2;
      display: flex;
      flex-direction: column;
      align-items: center;
      animation: lumenFlutuar 2.8s ease-in-out infinite;
      transition: transform 0.35s cubic-bezier(0.34, 1.56, 0.64, 1);
    }

    #lumen-dock.lumen-salto .lumen-robo {
      transform: translateY(-14px) scale(1.08);
    }

    #lumen-dock.lumen-discreto .lumen-robo {
      opacity: 0.65;
      transform: scale(0.88);
    }

    @keyframes lumenFlutuar {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-7px); }
    }

    .lumen-antena {
      width: 3px;
      height: 14px;
      background: #22d3ee;
      position: relative;
    }

    .lumen-antena::before {
      content: "";
      position: absolute;
      top: -6px;
      left: -3.5px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #67e8f9;
      box-shadow: 0 0 12px #22d3ee;
    }

    .lumen-cabeca {
      width: 58px;
      height: 68px;
      border-radius: 26px;
      background: linear-gradient(160deg, #0284c7, #0369a1);
      border: 2px solid #38bdf8;
      box-shadow: 0 0 20px rgba(14, 165, 233, 0.55);
      display: flex;
      flex-direction: column;
      align-items: center;
      padding-top: 10px;
      position: relative;
    }

    .lumen-orelha {
      position: absolute;
      top: 22px;
      width: 7px;
      height: 22px;
      border-radius: 6px;
      background: #0ea5e9;
    }

    .lumen-orelha.esq { left: -8px; }
    .lumen-orelha.dir { right: -8px; }

    .lumen-visor {
      width: 42px;
      height: 28px;
      border-radius: 10px;
      background: #06101d;
      border: 1px solid rgba(56, 189, 248, 0.5);
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 3px;
    }

    .lumen-olhos {
      display: flex;
      gap: 8px;
      align-items: center;
    }

    .lumen-olho {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #22d3ee;
      box-shadow: 0 0 8px #22d3ee;
      transition: all 0.2s ease;
    }

    #lumen-dock.lumen-discreto .lumen-olho {
      height: 2px;
      border-radius: 2px;
    }

    .lumen-boca {
      width: 14px;
      height: 5px;
      border-bottom: 2px solid #22d3ee;
      border-radius: 0 0 10px 10px;
      transition: all 0.12s ease;
    }

    #lumen-dock.lumen-falando .lumen-boca {
      height: 8px;
      border: 2px solid #67e8f9;
      border-radius: 50%;
      animation: lumenBocaFala 0.22s infinite alternate;
    }

    @keyframes lumenBocaFala {
      from { transform: scaleY(0.55); }
      to { transform: scaleY(1.25); }
    }

    .lumen-nucleo {
      margin-top: 7px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      border: 2px solid #7dd3fc;
      background: radial-gradient(circle, #a5f3fc, #0284c7);
      box-shadow: 0 0 10px #38bdf8;
    }

    #lumen-card {
      width: 340px;
      max-width: calc(100vw - 32px);
      background: rgba(11, 17, 29, 0.96);
      border: 1px solid rgba(56, 189, 248, 0.45);
      border-radius: 16px;
      padding: 14px;
      box-shadow: 0 18px 45px rgba(0, 0, 0, 0.78);
      color: #e2e8f0;
      display: none;
      flex-direction: column;
      gap: 10px;
    }

    #lumen-card.aberto {
      display: flex;
    }

    .lumen-card-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }

    .lumen-titulo {
      font-size: 13px;
      font-weight: 700;
      color: #38bdf8;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    .lumen-status-tag {
      font-size: 10px;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(34, 211, 238, 0.15);
      color: #67e8f9;
      border: 1px solid rgba(34, 211, 238, 0.35);
    }

    .lumen-fechar-btn {
      background: transparent;
      border: none;
      color: #94a3b8;
      font-size: 15px;
      cursor: pointer;
    }

    .lumen-fala-box {
      background: #070b14;
      border-left: 3px solid #22d3ee;
      border-radius: 8px;
      padding: 10px 12px;
      font-size: 13px;
      line-height: 1.45;
      color: #f8fafc;
      max-height: 150px;
      overflow-y: auto;
    }

    .lumen-input-row {
      display: flex;
      gap: 6px;
    }

    .lumen-input {
      flex: 1;
      background: #070b14;
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 8px;
      padding: 8px 10px;
      color: #fff;
      font-size: 12px;
      outline: none;
    }

    .lumen-input:focus {
      border-color: #38bdf8;
    }

    .lumen-btn {
      background: rgba(56, 189, 248, 0.16);
      border: 1px solid rgba(56, 189, 248, 0.4);
      color: #7dd3fc;
      border-radius: 8px;
      padding: 7px 10px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      transition: background 0.15s;
    }

    .lumen-btn:hover {
      background: rgba(56, 189, 248, 0.28);
      color: #fff;
    }

    .lumen-btn.ativo {
      background: #0284c7;
      color: #fff;
      border-color: #38bdf8;
    }

    .lumen-acoes {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    #lumen-perfil-modal {
      position: fixed;
      inset: 0;
      background: rgba(5, 8, 15, 0.85);
      z-index: 99999;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 16px;
      font-family: 'Segoe UI', system-ui, sans-serif;
    }

    #lumen-perfil-modal.visivel {
      display: flex;
    }

    .lumen-modal-box {
      width: 360px;
      max-width: 100%;
      background: #0f172a;
      border: 1px solid rgba(56, 189, 248, 0.5);
      border-radius: 16px;
      padding: 20px;
      color: #f8fafc;
      display: flex;
      flex-direction: column;
      gap: 12px;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.85);
    }

    .lumen-modal-box h3 {
      font-size: 16px;
      color: #38bdf8;
    }

    .lumen-modal-box p {
      font-size: 12px;
      color: #94a3b8;
      line-height: 1.45;
    }

    .lumen-field {
      display: flex;
      flex-direction: column;
      gap: 5px;
      font-size: 12px;
      color: #cbd5e1;
    }

    .lumen-field select,
    .lumen-field input {
      background: #070b14;
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 8px;
      padding: 9px 10px;
      color: #fff;
      font-size: 13px;
    }

    .lumen-salvar-btn {
      background: linear-gradient(135deg, #0ea5e9, #2563eb);
      border: none;
      border-radius: 10px;
      padding: 11px;
      color: #fff;
      font-weight: 70Para manter o **LÚMEN** totalmente isolado do código principal do `index.html`, você vai criar apenas um arquivo novo chamado **`lumen.js`** na raiz do seu repositório (`andrebiomedico-cloud/nucleo-ia`) e adicionar uma única tag `<script>` no `index.html`.

### Passo 1: Criar o arquivo `lumen.js` no GitHub

1. Abra o repositório **`andrebiomedico-cloud/nucleo-ia`** no GitHub.
2. Clique em **Add file** → **Create new file**.
3. No nome do arquivo, digite exatamente: `lumen.js`.
4. Cole o código completo abaixo e clique em **Commit changes**:

```javascript
(function () {
  "use strict";

  const STORAGE_KEY_PERFIL = "lumen_operador_perfil_v1";

  const state = {
    escutaAtiva: false,
    naoSeEnvolva: false,
    falando: false,
    recognition: null,
    contextoConversa: [],
    timerFimConversa: null,
    vozesDisponiveis: [],
    perfil: carregarPerfil()
  };

  function carregarPerfil() {
    try {
      const salvo = localStorage.getItem(STORAGE_KEY_PERFIL);
      if (salvo) return JSON.parse(salvo);
    } catch (e) {
      console.warn("Lúmen: erro ao ler perfil", e);
    }
    return {
      nome: "Operador",
      sexo: "masculino", // "masculino" | "feminino"
      anoNascimento: 1988,
      configurado: false
    };
  }

  function salvarPerfil(novoPerfil) {
    state.perfil = { ...state.perfil, ...novoPerfil, configurado: true };
    try {
      localStorage.setItem(STORAGE_KEY_PERFIL, JSON.stringify(state.perfil));
    } catch (e) {
      console.warn("Lúmen: erro ao salvar perfil", e);
    }
    atualizarBadgePerfil();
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

    // Regra:
    // - Homem adulto -> voz feminina envolvente, segura e respeitosa
    // - Mulher adulta -> voz masculina grave, calma e agradável
    // - Criança/adolescente -> mesmo sexo e faixa etária correspondente, evoluindo com a idade
    let generoVozAlvo = "female";
    let pitch = 1.0;
    let rate = 1.0;
    let estilo = "";

    if (isCrianca) {
      generoVozAlvo = sexo === "masculino" ? "male" : "female";
      const fatorCrescimento = (13 - idade) * 0.025; // conforme cresce, o pitch desce gradualmente
      pitch = Math.min(1.38, 1.15 + fatorCrescimento);
      rate = 1.04;
      estilo = `criança de ${idade} anos (${sexo}), tom amigável, educativo, seguro e compatível com a idade`;
    } else if (isAdolescente) {
      generoVozAlvo = sexo === "masculino" ? "male" : "female";
      const ajusteAdolescente = (18 - idade) * 0.015;
      pitch = (sexo === "masculino" ? 0.96 : 1.08) + ajusteAdolescente;
      rate = 1.02;
      estilo = `jovem de ${idade} anos (${sexo}), tom parceiro, moderno e respeitoso`;
    } else if (sexo === "masculino") {
      generoVozAlvo = "female";
      pitch = 1.06;
      rate = 0.97;
      estilo = "operador homem adulto: voz feminina charmosa, envolvente, segura, inteligente e respeitadora";
    } else {
      generoVozAlvo = "male";
      pitch = 0.82;
      rate = 0.95;
      estilo = "operadora mulher adulta: voz masculina em tom grave, acolhedor, cavalheiro e respeitador";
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

    const encontrada = pool.find((v) =>
      pistas.some((p) => v.name.toLowerCase().includes(p))
    );

    return encontrada || pool[0] || null;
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
        right: 22px;
        bottom: 22px;
        z-index: 99999;
        font-family: 'Segoe UI', system-ui, sans-serif;
        display: flex;
        flex-direction: column;
        align-items: flex-end;
        gap: 10px;
      }

      #lumen-card {
        width: 330px;
        max-width: calc(100vw - 32px);
        background: rgba(11, 18, 32, 0.95);
        border: 1px solid rgba(56, 189, 248, 0.45);
        border-radius: 18px;
        padding: 14px;
        color: #e2e8f0;
        box-shadow: 0 18px 45px rgba(0, 0, 0, 0.7), 0 0 24px rgba(56, 189, 248, 0.2);
        backdrop-filter: blur(10px);
        transform-origin: bottom right;
        transition: transform 0.35s cubic-bezier(0.22, 1.35, 0.36, 1), box-shadow 0.35s ease, opacity 0.25s ease;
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
        width: 44px;
        height: 44px;
        border-radius: 50%;
        background: radial-gradient(circle at 35% 30%, #38bdf8, #0284c7 65%, #082f49);
        border: 2px solid #7dd3fc;
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
        box-shadow: 0 0 16px rgba(56, 189, 248, 0.55);
        animation: lumenFlutuar 2.8s ease-in-out infinite;
      }

      .lumen-visor {
        width: 28px;
        height: 16px;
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
        letter-spacing: 0.5px;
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
        transition: background 0.15s;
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

      #lumen-perfil-form {
        display: none;
        flex-direction: column;
        gap: 8px;
        margin-top: 10px;
        padding-top: 10px;
        border-top: 1px solid rgba(255, 255, 255, 0.1);
      }

      #lumen-perfil-form.aberto {
        display: flex;
      }

      #lumen-perfil-form input,
      #lumen-perfil-form select {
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
              <span id="lumen-status-texto">Pronto • Chame "Lúmen"</span>
            </div>
          </div>
          <button id="lumen-btn-perfil" class="lumen-icon-btn" type="button" title="Configurar sexo e idade do operador">
            ⚙ Perfil
          </button>
        </div>

        <div id="lumen-fala" class="lumen-fala-box">
          Olá! Eu sou o LÚMEN. Ative a escuta contínua ou configure seu perfil para ajustar minha voz e personalidade.
        </div>

        <div class="lumen-acoes">
          <button id="lumen-btn-escuta" class="lumen-btn" type="button">🎙 Ativar Escuta</button>
          <button id="lumen-btn-silencio" class="lumen-btn" type="button">🤫 Não se envolva</button>
        </div>

        <form id="lumen-perfil-form">
          <input id="lumen-input-nome" type="text" placeholder="Seu nome" value="${state.perfil.nome}" />
          <select id="lumen-select-sexo">
            <option value="masculino" ${state.perfil.sexo === "masculino" ? "selected" : ""}>Operador: Masculino</option>
            <option value="feminino" ${state.perfil.sexo === "feminino" ? "selected" : ""}>Operadora: Feminino</option>
          </select>
          <input id="lumen-input-ano" type="number" min="1930" max="2026" placeholder="Ano de nascimento (ex: 1988)" value="${state.perfil.anoNascimento}" />
          <button class="lumen-btn ativo" type="submit">Salvar Perfil e Voz</button>
        </form>
      </div>
    `;

    document.body.appendChild(root);

    document.getElementById("lumen-btn-perfil").addEventListener("click", () => {
      document.getElementById("lumen-perfil-form").classList.toggle("aberto");
    });

    document.getElementById("lumen-perfil-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const nome = document.getElementById("lumen-input-nome").value.trim() || "Operador";
      const sexo = document.getElementById("lumen-select-sexo").value;
      const anoNascimento = Number(document.getElementById("lumen-input-ano").value) || 1990;
      salvarPerfil({ nome, sexo, anoNascimento });
      document.getElementById("lumen-perfil-form").classList.remove("aberto");
      const cfg = obterConfigVozEPostura();
      saltarNaTela();
      falar(`Perfil atualizado, ${nome}. Estou calibrado para ${cfg.idade} anos e pronto para acompanhar você.`);
    });

    document.getElementById("lumen-btn-escuta").addEventListener("click", alternarEscutaContinua);
    document.getElementById("lumen-btn-silencio").addEventListener("click", () => {
      alternarModoNaoSeEnvolva(!state.naoSeEnvolva);
    });

    atualizarBadgePerfil();
  }

  function atualizarBadgePerfil() {
    const statusEl = document.getElementById("lumen-status-texto");
    if (!statusEl) return;
    const idade = calcularIdadeAtual();
    const modo = state.naoSeEnvolva ? "Discreto" : state.escutaAtiva ? "Ouvindo" : "Standby";
    statusEl.textContent = `${modo} • ${state.perfil.nome} (${idade} anos)`;
  }

  function saltarNaTela() {
    const card = document.getElementById("lumen-card");
    if (!card) return;
    tocarSomSalto();
    card.classList.remove("lumen-discreto");
    card.classList.add("lumen-saltando");
    setTimeout(() => {
      card.classList.remove("lumen-saltando");
    }, 1400);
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
      btn.textContent = ativar ? "👂 Pode falar agora" : "🤫 Não se envolva";
    }
    atualizarBadgePerfil();

    if (ativar) {
      falar("Entendido. Não vou me envolver na conversa. Quando terminarem, me avise ou aguarde o fim para minhas sugestões.");
    } else {
      saltarNaTela();
      gerarSugestaoPosConversa();
    }
  }

  async function gerarSugestaoPosConversa() {
    if (!state.contextoConversa.length) {
      falar("Estou de volta e atento. Como posso ajudar agora?");
      return;
    }
    const resumo = state.contextoConversa.slice(-6).join(" | ");
    state.contextoConversa = [];
    await responderComIA(
      `A conversa humana terminou. Dê 2 sugestões práticas, respeitosas e diretas sobre o assunto discutido: "${resumo}".`,
      true
    );
  }

  async function processarFalaCapturada(frase) {
    const limpa = frase.trim();
    if (!limpa) return;

    const lower = limpa.toLowerCase();
    const chamouLumen = lower.includes("lúmen") || lower.includes("lumen");

    // Comando para o Lúmen não interromper
    if (
      chamouLumen &&
      (lower.includes("não se envolva") || lower.includes("nao se envolva") || lower.includes("fica quieto") || lower.includes("silêncio"))
    ) {
      alternarModoNaoSeEnvolva(true);
      return;
    }

    // Comando para liberar o Lúmen a opinar
    if (
      chamouLumen &&
      (lower.includes("pode falar") || lower.includes("o que você acha") || lower.includes("o que voce acha") || lower.includes("sugestão"))
    ) {
      if (state.naoSeEnvolva) {
        alternarModoNaoSeEnvolva(false);
        return;
      }
    }

    // Se estiver em modo "não se envolva", apenas registra o contexto e agenda sugestões ao fim da conversa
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
      }, 12000); // 12s de silêncio indica fim da conversa
      return;
    }

    // Salta na tela quando chamado pelo nome
    if (chamouLumen) {
      saltarNaTela();
    }

    // Ação 1: Mapas e rotas
    if (lower.includes("mapa") || lower.includes("rota para") || lower.includes("como chegar")) {
      const destino = limpa.replace(/l[úu]men|abrir|mapa|rota para|como chegar/gi, "").trim();
      saltarNaTela();
      if (destino) {
        window.open(`[https://www.google.com/maps/search/?api=1&query=$](https://www.google.com/maps/search/?api=1&query=$){encodeURIComponent(destino)}`, "_blank");
        falar(`Abrindo o mapa e a rota para ${destino}.`);
      } else {
        window.open("[https://www.google.com/maps](https://www.google.com/maps)", "_blank");
        falar("Abrindo o Google Maps para você.");
      }
      return;
    }

    // Ação 2: Navegar / pesquisar na internet
    if (lower.includes("pesquise") || lower.includes("buscar na internet") || lower.includes("abra o site")) {
      const termo = limpa.replace(/l[úu]men|pesquise|buscar na internet|abra o site/gi, "").trim();
      saltarNaTela();
      if (termo) {
        window.open(`[https://www.google.com/search?q=$](https://www.google.com/search?q=$){encodeURIComponent(termo)}`, "_blank");
        falar(`Pesquisando "${termo}" na internet agora.`);
        return;
      }
    }

    // Ação 3: Criar jogo no Núcleo IA
    if (chamouLumen && (lower.includes("crie um jogo") || lower.includes("criar jogo") || lower.includes("faça um jogo"))) {
      const campo = document.getElementById("campoPrompt");
      const btnCriar = document.getElementById("btnCriar");
      if (campo && btnCriar) {
        campo.value = limpa.replace(/l[úu]men[,\s]*/gi, "");
        falar("Enviando seu comando para o estúdio Núcleo IA agora.");
        btnCriar.click();
        return;
      }
    }

    // Interação proativa mesmo sem ser chamado (quando percebe pergunta ou tema interessante) ou quando chamado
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

    const instrucao = `Você é LÚMEN, assistente virtual inteligente do Núcleo IA.
Perfil do operador: Nome "${state.perfil.nome}", ${cfg.estilo}.
Regras:
1. Responda no mesmo idioma em que o usuário falou ou no idioma que ele pedir (você domina todos os idiomas).
2. Seja curto (máximo 2 a 3 frases diretas para voz), útil, proponha saídas e alternativas práticas quando houver algum obstáculo.
3. Mantenha sempre respeito adequado à faixa etária (${cfg.idade} anos).
${isSugestaoPosConversa ? "Dê sugestões objetivas baseadas na conversa encerrada." : ""}
Mensagem: ${mensagemUsuario}`;

    try {
      const resp = await fetch("/api/gerar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: instrucao, mode: "free" })
      });

      const dados = await resp.json();
      const textoBruto = dados.reply || dados.text || dados.code || "";
      const textoLimpo = textoBruto.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

      if (textoLimpo) {
        falar(textoLimpo.slice(0, 380));
      } else {
        falar("Estou conectado, mas não recebi resposta do servidor agora. Pode repetir?");
      }
    } catch (_) {
      falar("Estou sem acesso ao servidor no momento, mas continuo ouvindo você localmente.");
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
        alert("Permissão de microfone bloqueada. Libere o microfone na barra de endereço.");
      }
    };

    rec.onend = () => {
      // Mantém a escuta sempre ativa enquanto o usuário não desligar
      if (state.escutaAtiva) {
        try {
          rec.start();
        } catch (_) {}
      }
    };

    state.recognition = rec;
    rec.start();
    saltarNaTela();
    falar(`Escuta sempre ativa ligada, ${state.perfil.nome}. Basta dizer Lúmen ou conversar normalmente.`);
  }

  window.addEventListener("DOMContentLoaded", injetarEstilosEInterface);
})();
