(function () {
  "use strict";

  const STORAGE_KEY_PERFIL = "lumen_operador_perfil_v2";
  const STORAGE_KEY_ADIADO = "lumen_convite_adiado_v1";

  const state = {
    escutaAtiva: true,
    escutaRodandoAgora: false,
    iniciandoReconhecimento: false,
    pausadoPorFala: false,
    naoSeEnvolva: false,
    falando: false,
    surpreso: false,
    conversandoAtivo: false,
    minimizado: true,
    despertouNaSessao: true,
    visaoAtiva: false,
    streamCamera: null,
    videoCamera: null,
    canvasCamera: null,
    timerVisao: null,
    ultimoQuadroMedia: null,
    ultimoHumorVisual: null,
    sentimento: "calmo",
    statusMicDiagnostico: "",
    ultimaTranscricaoVista: "",
    rotX: 0,
    rotY: 0,
    deslocX: 0,
    deslocY: 0,
    timerPiscada: null,
    timerPosturaConversa: null,
    timerBocaFala: null,
    timerRestartEscuta: null,
    timerSurpresa: null,
    timerAlegriaGiro: null,
    ultimaReacaoSurpresaMs: 0,
    recognition: null,
    ultimaFraseAcionada: "",
    contextoConversa: [],
    timerFimConversa: null,
    timerTchau: null,
    timerOlhosFelizes: null,
    vozesDisponiveis: [],
    etapaOnboarding: "convite",
    rascunhoPerfil: { nome: "", sexo: "masculino", anoNascimento: 1988 },
    perfil: carregarPerfil()
  };

  function logMic(...args) {
    try {
      console.log("[LUMEN MIC]", ...args);
    } catch (_) {}
  }

  function ehDispositivoTouch() {
    return (
      (navigator.maxTouchPoints && navigator.maxTouchPoints > 0) ||
      (window.matchMedia && window.matchMedia("(pointer: coarse)").matches)
    );
  }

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

  function obterSaudacaoPorHora(data = new Date()) {
    const minutosTotais = data.getHours() * 60 + data.getMinutes();
    if (minutosTotais >= 4 * 60 && minutosTotais <= 11 * 60 + 59) {
      return "Bom dia";
    }
    if (minutosTotais >= 12 * 60 && minutosTotais <= 18 * 60 + 59) {
      return "Boa tarde";
    }
    if (minutosTotais >= 19 * 60 && minutosTotais <= 23 * 60 + 59) {
      return "Boa noite";
    }
    return "Boa madrugada";
  }

  function aplicarTransform3D(rx = 0, ry = 0, dx = 0, dy = 0) {
    const figura = document.querySelector("#lumen-eva-mini .eva-figura");
    if (!figura) return;
    figura.style.transform = `translate3d(${Math.round(dx)}px, ${Math.round(dy)}px, 0) rotateX(${rx.toFixed(1)}deg) rotateY(${ry.toFixed(1)}deg)`;
  }

  function dispararPuloEGiroFeliz(duracaoMs = 1250) {
    const root = document.getElementById("lumen-root");
    if (!root) return;
    root.classList.remove("pular-girar-3d");
    void root.offsetWidth;
    root.classList.add("pular-girar-3d");

    clearTimeout(state.timerAlegriaGiro);
    state.timerAlegriaGiro = setTimeout(() => {
      const r = document.getElementById("lumen-root");
      if (r) r.classList.remove("pular-girar-3d");
    }, duracaoMs);
  }

  function iniciarPiscarNatural() {
    clearTimeout(state.timerPiscada);
    const agendarProxima = () => {
      const proximoMs = 3400 + Math.round(Math.random() * 3200);
      state.timerPiscada = setTimeout(() => {
        const root = document.getElementById("lumen-root");
        if (root && !root.classList.contains("surpresa-ouvindo")) {
          root.classList.add("piscando-3d");
          setTimeout(() => {
            const r = document.getElementById("lumen-root");
            if (r) r.classList.remove("piscando-3d");
          }, 160);
        }
        agendarProxima();
      }, proximoMs);
    };
    agendarProxima();
  }

  function ativarMovimentoDuranteConversa(duracaoMs = 4200) {
    const root = document.getElementById("lumen-root");
    if (!root) return;

    state.conversandoAtivo = true;
    root.classList.add("em-conversa-3d");

    const angle = Math.random() * Math.PI * 2;
    state.rotY = Math.sin(angle) * 18;
    state.rotX = state.sentimento === "empatico" ? -14 : Math.cos(angle) * 9;
    state.deslocX = Math.cos(angle) * 6;
    state.deslocY = state.sentimento === "empatico" ? 5 : Math.sin(angle) * 4;
    aplicarTransform3D(state.rotX, state.rotY, state.deslocX, state.deslocY);

    clearTimeout(state.timerPosturaConversa);
    state.timerPosturaConversa = setTimeout(() => {
      if (!state.falando && !state.surpreso) {
        pararMovimentoConversa();
      }
    }, duracaoMs);
  }

  function pararMovimentoConversa() {
    clearTimeout(state.timerPosturaConversa);
    state.conversandoAtivo = false;
    state.rotX = state.sentimento === "empatico" ? -12 : 4;
    state.rotY = -6;
    state.deslocX = 0;
    state.deslocY = state.sentimento === "empatico" ? 5 : 0;
    const root = document.getElementById("lumen-root");
    if (root) {
      root.classList.remove("em-conversa-3d");
    }
    aplicarTransform3D(state.rotX, state.rotY, state.deslocX, state.deslocY);
  }

  function tocarSomSurpresa() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(1180, ctx.currentTime + 0.09);
      gain.gain.setValueAtTime(0.055, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.13);
    } catch (_) {}
  }

  function reagirSurpresaAoOuvir(duracaoMs = 680) {
    const agora = Date.now();
    if (agora - state.ultimaReacaoSurpresaMs < 1800) return;
    state.ultimaReacaoSurpresaMs = agora;

    const root = document.getElementById("lumen-root");
    if (!root) return;

    state.surpreso = true;
    root.classList.add("surpresa-ouvindo");
    ativarMovimentoDuranteConversa(2400);
    tocarSomSurpresa();

    const boca = root.querySelector(".eva-sorriso");
    if (boca && !state.falando) {
      boca.style.width = "10px";
      boca.style.height = "10px";
      boca.style.border = "2.2px solid #a5f3fc";
      boca.style.background = "rgba(34, 211, 238, 0.42)";
      boca.style.borderRadius = "50%";
      boca.style.opacity = "1";
      boca.style.transform = "translateZ(12px) scale(1.12)";
    }

    clearTimeout(state.timerSurpresa);
    state.timerSurpresa = setTimeout(() => {
      state.surpreso = false;
      const r = document.getElementById("lumen-root");
      if (r) {
        r.classList.remove("surpresa-ouvindo");
        const b = r.querySelector(".eva-sorriso");
        if (b && !state.falando) {
          b.style.width = "";
          b.style.height = "";
          b.style.border = "";
          b.style.background = "";
          b.style.borderRadius = "";
          b.style.opacity = "";
          b.style.transform = "";
        }
      }
      if (!state.falando) {
        pararMovimentoConversa();
      }
    }, duracaoMs);
  }

  async function alternarVisaoCameraFrontal(forcarEstado = null) {
    const proximoEstado = typeof forcarEstado === "boolean" ? forcarEstado : !state.visaoAtiva;

    if (!proximoEstado) {
      pararVisaoCameraFrontal();
      return false;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      falar("O seu navegador não suporta acesso à câmara frontal.");
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: "user" }, width: { ideal: 320 }, height: { ideal: 240 } },
        audio: false
      });

      pararVisaoCameraFrontal();
      state.streamCamera = stream;
      state.visaoAtiva = true;

      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();

      const canvas = document.createElement("canvas");
      canvas.width = 96;
      canvas.height = 72;

      state.videoCamera = video;
      state.canvasCamera = canvas;
      state.ultimoQuadroMedia = null;
      state.ultimoHumorVisual = null;

      state.timerVisao = setInterval(analisarQuadroCameraFrontal, 1500);
      return true;
    } catch (err) {
      state.visaoAtiva = false;
      if (err && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError")) {
        falar("A permissão da câmara frontal foi bloqueada no navegador.");
      } else {
        falar("Não consegui aceder à câmara frontal agora.");
      }
      return false;
    }
  }

  function pararVisaoCameraFrontal() {
    clearInterval(state.timerVisao);
    state.timerVisao = null;
    if (state.streamCamera) {
      state.streamCamera.getTracks().forEach((t) => t.stop());
      state.streamCamera = null;
    }
    state.videoCamera = null;
    state.canvasCamera = null;
    state.ultimoQuadroMedia = null;
    state.visaoAtiva = false;
  }

  function analisarQuadroCameraFrontal() {
    if (!state.visaoAtiva || !state.videoCamera || !state.canvasCamera) return;
    if (state.videoCamera.readyState < 2) return;

    const ctx = state.canvasCamera.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;

    const w = state.canvasCamera.width;
    const h = state.canvasCamera.height;
    ctx.drawImage(state.videoCamera, 0, 0, w, h);

    const frame = ctx.getImageData(0, 0, w, h).data;
    let somaBrilho = 0;
    let somaDiferenca = 0;
    let claros = 0;
    const totalPixels = w * h;

    for (let i = 0; i < frame.length; i += 4) {
      const lum = 0.299 * frame[i] + 0.587 * frame[i + 1] + 0.114 * frame[i + 2];
      somaBrilho += lum;
      if (lum > 165) claros += 1;

      if (state.ultimoQuadroMedia) {
        somaDiferenca += Math.abs(lum - state.ultimoQuadroMedia[i / 4]);
      }
    }

    if (!state.ultimoQuadroMedia) {
      state.ultimoQuadroMedia = new Float32Array(totalPixels);
    }
    for (let i = 0, p = 0; i < frame.length; i += 4, p++) {
      state.ultimoQuadroMedia[p] = 0.299 * frame[i] + 0.587 * frame[i + 1] + 0.114 * frame[i + 2];
    }

    const brilhoMedio = somaBrilho / totalPixels;
    const movimentoMedio = somaDiferenca / totalPixels;
    const proporcaoClaridade = claros / totalPixels;

    let humorDetectado = "calmo";
    if (movimentoMedio > 9.5 && brilhoMedio > 95) {
      humorDetectado = "feliz";
    } else if (proporcaoClaridade > 0.22 && brilhoMedio > 115) {
      humorDetectado = "feliz";
    } else if (brilhoMedio < 68 || (movimentoMedio < 2.2 && brilhoMedio < 85)) {
      humorDetectado = "empatico";
    }

    if (humorDetectado !== state.ultimoHumorVisual && !state.falando) {
      state.ultimoHumorVisual = humorDetectado;
      if (humorDetectado === "feliz") {
        ativarExpressaoOlhosFelizes(3000);
        dispararPuloEGiroFeliz(1250);
      } else {
        definirSentimento(humorDetectado);
      }
    }
  }

  function aplicarAberturaBoca(abertura0a1, modoFeliz = false) {
    const root = document.getElementById("lumen-root");
    if (!root) return;
    const boca = root.querySelector(".eva-sorriso");
    if (!boca) return;

    const a = Math.max(0, Math.min(1, abertura0a1));
    if (a <= 0.1) {
      boca.style.height = "3px";
      boca.style.width = modoFeliz ? "14px" : "10px";
      boca.style.borderRadius = "999px";
      boca.style.background = "transparent";
      boca.style.borderTop = "none";
      boca.style.borderLeft = "none";
      boca.style.borderRight = "none";
      boca.style.borderBottom = "2px solid rgba(103, 232, 249, 0.9)";
      boca.style.transform = "translateZ(10px) scaleY(1)";
      return;
    }

    const alturaPx = Math.round(4 + a * 8);
    const larguraPx = Math.round((modoFeliz ? 13 : 10) + a * 5.5);
    boca.style.width = `${larguraPx}px`;
    boca.style.height = `${alturaPx}px`;
    boca.style.border = "2px solid #67e8f9";
    boca.style.background = a > 0.45 ? "rgba(34, 211, 238, 0.36)" : "rgba(34, 211, 238, 0.16)";
    boca.style.borderRadius = a > 0.6 ? "7px 7px 11px 11px" : "999px";
    boca.style.opacity = "1";
    boca.style.transform = `translateZ(11px) scaleY(${(0.85 + a * 0.35).toFixed(2)})`;
  }

  function iniciarModulacaoBoca(textoRef = "", rateRef = 1) {
    pararModulacaoBoca();
    const root = document.getElementById("lumen-root");
    if (!root) return;
    root.classList.add("falando");

    let passo = 0;
    const padraoSilabas = [0.18, 0.92, 0.32, 0.86, 0.14, 1.0, 0.42, 0.76, 0.12, 0.9, 0.28];
    const enfaseExtra = /\!/i.test(textoRef) ? 0.08 : 0;
    const intervaloMs = Math.max(75, Math.min(180, Math.round(135 / (rateRef || 1))));

    const pulsar = () => {
      if (!state.falando) {
        pararModulacaoBoca();
        return;
      }
      const base = padraoSilabas[passo % padraoSilabas.length];
      const variacao = (Math.random() - 0.5) * 0.22;
      const abertura = Math.max(0.08, Math.min(1, base + variacao + enfaseExtra));
      aplicarAberturaBoca(abertura, state.sentimento === "feliz");
      if (state.conversandoAtivo && !root.classList.contains("pular-girar-3d")) {
        state.rotY = Math.sin(passo * 0.75) * 18;
        state.rotX = state.sentimento === "empatico" ? -14 : Math.cos(passo * 0.55) * 8;
        aplicarTransform3D(state.rotX, state.rotY, state.deslocX, state.deslocY);
      }
      passo += 1;
    };

    pulsar();
    state.timerBocaFala = setInterval(pulsar, intervaloMs);
  }

  function pararModulacaoBoca() {
    clearInterval(state.timerBocaFala);
    state.timerBocaFala = null;
    const root = document.getElementById("lumen-root");
    if (root) {
      root.classList.remove("falando");
      const boca = root.querySelector(".eva-sorriso");
      if (boca) {
        boca.style.width = "";
        boca.style.height = "";
        boca.style.border = "";
        boca.style.background = "";
        boca.style.borderRadius = "";
        boca.style.opacity = "";
        boca.style.transform = "";
      }
    }
  }

  function ativarExpressaoOlhosFelizes(duracaoMs = 3400) {
    const root = document.getElementById("lumen-root");
    definirSentimento("feliz");
    if (!root) return;
    root.classList.add("alegre-falando");
    clearTimeout(state.timerOlhosFelizes);
    state.timerOlhosFelizes = setTimeout(() => {
      root.classList.remove("alegre-falando");
    }, duracaoMs);
  }

  function salvarPerfilCompleto(dados) {
    state.perfil = {
      nome: String(dados && dados.nome ? dados.nome : "Operador").trim() || "Operador",
      sexo: dados && dados.sexo === "feminino" ? "feminino" : "masculino",
      anoNascimento: Number(dados && dados.anoNascimento) || 1988,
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
    state.escutaAtiva = true;
    state.despertouNaSessao = true;
    pararMovimentoConversa();
    definirSentimento("calmo");
    renderizarEtapaOuCard();
    solicitarPermissaoEIniciarMic(true);
  }

  function adiarConviteTemporariamente() {
    try {
      localStorage.setItem(STORAGE_KEY_ADIADO, "1");
    } catch (_) {}
    state.etapaOnboarding = "concluido";
    state.minimizado = true;
    state.escutaAtiva = true;
    state.despertouNaSessao = true;
    pararMovimentoConversa();
    definirSentimento("calmo");
    renderizarEtapaOuCard();
    solicitarPermissaoEIniciarMic(true);
  }

  async function despertarRoboPorClique() {
    state.despertouNaSessao = true;
    state.escutaAtiva = true;
    state.pausadoPorFala = false;
    state.minimizado = true;
    ativarExpressaoOlhosFelizes(3800);
    dispararPuloEGiroFeliz(1250);
    renderizarEtapaOuCard();
    tocarSomSalto();
    acenarTchau(1700);
    ativarMovimentoDuranteConversa(4200);

    await solicitarPermissaoEIniciarMic(false);

    const saudacao = obterSaudacaoPorHora();
    falar(`Oi, ${state.perfil.nome}! ${saudacao}! Em que posso ajudar, pode contar comigo.`, "pt", () => {
      iniciarEscutaContinua(false);
    });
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
    const t = String(texto || "").toLowerCase();
    if (state.naoSeEnvolva) return "discreto";
    if (/\b(parabéns|parabens|ótimo|otimo|legal|incrível|incrivel|feliz|alegria|boa|sucesso|adorei|tchau|até logo|ate logo|bom dia|boa tarde|boa noite|boa madrugada|pode contar comigo|em que posso ajudar)\b/.test(t)) {
      return "feliz";
    }
    if (/\b(difícil|dificil|problema|erro|triste|preocup|cansaço|cansaco|falha|duro|pesado|sinto muito|lamento)\b/.test(t)) {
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
    if (state.sentimento !== "feliz") {
      root.classList.remove("alegre-falando");
    }
    if (!state.conversandoAtivo && !state.falando && !state.surpreso) {
      pararMovimentoConversa();
    }
  }

  function acenarTchau(duracaoMs = 1700) {
    const root = document.getElementById("lumen-root");
    if (!root) return;
    ativarExpressaoOlhosFelizes(duracaoMs + 600);
    root.classList.add("dando-tchau");
    clearTimeout(state.timerTchau);
    state.timerTchau = setTimeout(() => {
      root.classList.remove("dando-tchau");
    }, duracaoMs);
  }

  function manterEscutaSempreAtiva() {
    state.escutaAtiva = true;
    state.despertouNaSessao = true;
    state.minimizado = true;
    definirSentimento("calmo");
    renderizarEtapaOuCard();
    if (!state.falando && !state.escutaRodandoAgora) {
      iniciarEscutaContinua(true);
    }
  }

  function templateRoboEva3D(modoBadge = false) {
    return `
      <div class="eva-cena-3d ${modoBadge ? "cena-badge" : ""}">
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
        flex-direction: column-reverse;
        align-items: flex-end;
        gap: 10px;
      }

      #lumen-root,
      #lumen-eva-mini,
      .lumen-btn,
      .lumen-icon-btn {
        touch-action: manipulation;
        user-select: none;
        -webkit-user-select: none;
        -webkit-tap-highlight-color: transparent;
      }

      .eva-cena-3d {
        perspective: 620px;
        transform-style: preserve-3d;
      }

      .eva-cena-3d.cena-badge {
        perspective: 340px;
      }

      #lumen-eva-mini {
        display: none;
        flex-direction: column;
        align-items: center;
        cursor: pointer;
        user-select: none;
        transition: transform 0.2s cubic-bezier(0.22, 1.35, 0.36, 1), opacity 0.2s ease;
        filter: drop-shadow(0 18px 24px rgba(0, 0, 0, 0.85));
      }

      #lumen-eva-mini:hover {
        transform: translateY(-4px) scale(1.05);
      }

      #lumen-eva-mini.visivel {
        display: flex !important;
      }

      #lumen-eva-mini.discreto {
        opacity: 0.94;
        transform: scale(0.98);
      }

      .eva-figura {
        display: flex;
        flex-direction: column;
        align-items: center;
        transform-style: preserve-3d;
        transform: rotateX(4deg) rotateY(-6deg);
        transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
      }

      #lumen-root.pular-girar-3d #lumen-eva-mini .eva-figura {
        animation: lumenPularEGirar3D 1.15s cubic-bezier(0.22, 1, 0.36, 1);
      }

      @keyframes lumenPularEGirar3D {
        0% {
          transform: translate3d(0, 0, 0) rotateX(4deg) rotateY(-6deg);
        }
        35% {
          transform: translate3d(0, -24px, 22px) rotateX(14deg) rotateY(160deg);
        }
        75% {
          transform: translate3d(0, -10px, 10px) rotateX(-6deg) rotateY(330deg);
        }
        100% {
          transform: translate3d(0, 0, 0) rotateX(4deg) rotateY(354deg);
        }
      }

      /* Cabeca 3D com volume lateral, topo iluminado e base sombreada */
      .eva-cabeca {
        position: relative;
        width: 68px;
        height: 52px;
        background:
          linear-gradient(145deg, #ffffff 0%, #f1f5f9 46%, #cbd5e1 82%, #94a3b8 100%);
        border-radius: 34px 34px 25px 25px;
        border: 1.5px solid rgba(255, 255, 255, 0.98);
        display: flex;
        align-items: center;
        justify-content: center;
        transform: translateZ(18px);
        box-shadow:
          4px 6px 0 rgba(100, 116, 139, 0.72),
          7px 10px 14px rgba(2, 6, 23, 0.65),
          inset 3px 4px 8px rgba(255, 255, 255, 1),
          inset -4px -6px 12px rgba(71, 85, 105, 0.55);
        transition: transform 0.2s ease, box-shadow 0.2s ease;
      }

      /* Brilho especular superior na cabeca 3D */
      .eva-cabeca::before {
        content: "";
        position: absolute;
        top: 4px;
        left: 12px;
        width: 26px;
        height: 9px;
        border-radius: 999px;
        background: linear-gradient(90deg, rgba(255, 255, 255, 0.95), rgba(255, 255, 255, 0.1));
        transform: rotate(-10deg) translateZ(4px);
        pointer-events: none;
      }

      #lumen-root[data-sentimento="empatico"] .eva-cabeca {
        transform: translateZ(14px) translateY(5px) rotateX(-16deg) rotateZ(-4deg);
      }

      #lumen-root[data-sentimento="empatico"] .eva-corpo-linha {
        transform: translateZ(8px) translateY(4px) rotateX(-10deg);
      }

      #lumen-root.surpresa-ouvindo .eva-cabeca {
        transform: translateZ(24px) translateY(-4px) scale(1.06);
      }

      #lumen-root.surpresa-ouvindo .eva-olho {
        width: 12px;
        height: 11px;
        border-radius: 50%;
        background: #a5f3fc;
        box-shadow: 0 0 14px #67e8f9, 0 0 26px rgba(165, 243, 252, 0.95);
        transform: translateZ(8px) scale(1.18);
      }

      #lumen-root.surpresa-ouvindo .eva-braco.esq {
        transform: translateZ(14px) rotate(24deg) translateY(-2px);
      }

      #lumen-root.surpresa-ouvindo .eva-braco.dir {
        transform: translateZ(14px) rotate(-24deg) translateY(-2px);
      }

      /* Visor curvo recuado/projetado em 3D */
      .eva-visor {
        position: relative;
        width: 52px;
        height: 31px;
        background:
          radial-gradient(circle at 30% 20%, #162a45 0%, #071120 62%, #020617 100%);
        border-radius: 16px;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 3px;
        border: 1.5px solid rgba(125, 211, 252, 0.72);
        transform: translateZ(8px);
        box-shadow:
          inset 0 4px 10px rgba(0, 0, 0, 0.95),
          inset 0 -2px 5px rgba(56, 189, 248, 0.25),
          2px 3px 6px rgba(0, 0, 0, 0.55);
      }

      /* Reflexo de vidro no visor */
      .eva-visor::after {
        content: "";
        position: absolute;
        top: 2px;
        left: 6px;
        right: 6px;
        height: 8px;
        border-radius: 12px 12px 4px 4px;
        background: linear-gradient(180deg, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0));
        pointer-events: none;
      }

      .eva-olhos-linha {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 9px;
        transform: translateZ(6px);
      }

      .eva-olho {
        width: 11px;
        height: 7px;
        border-radius: 999px;
        background: #22d3ee;
        box-shadow: 0 0 10px #22d3ee, 0 0 18px rgba(34, 211, 238, 0.85);
        transition: all 0.14s ease;
      }

      #lumen-root.piscando-3d .eva-olho {
        height: 1.5px;
        transform: scaleY(0.25);
        opacity: 0.7;
      }

      .eva-sorriso {
        width: 12px;
        height: 4px;
        border-bottom: 2px solid rgba(103, 232, 249, 0.9);
        border-radius: 0 0 10px 10px;
        opacity: 0.8;
        transform: translateZ(6px);
        transition: width 0.08s ease, height 0.08s ease, border-radius 0.08s ease, background 0.08s ease, transform 0.08s ease;
      }

      #lumen-root[data-sentimento="feliz"] .eva-olho {
        height: 8px;
        width: 12px;
        border-radius: 14px 14px 5px 5px;
        background: #38bdf8;
        box-shadow: 0 0 12px #38bdf8, 0 0 22px rgba(56, 189, 248, 0.9);
      }

      #lumen-root[data-sentimento="feliz"] .eva-sorriso {
        width: 16px;
        height: 7px;
        border-bottom: 2.4px solid #67e8f9;
        border-radius: 0 0 14px 14px;
        opacity: 1;
      }

      #lumen-root[data-sentimento="feliz"].falando .eva-olho,
      #lumen-root[data-sentimento="feliz"].alegre-falando .eva-olho {
        animation: lumenOlhosFelizesFalando 0.42s ease-in-out infinite alternate;
      }

      @keyframes lumenOlhosFelizesFalando {
        0% {
          transform: translateY(0px) scaleX(1) scaleY(0.95);
          box-shadow: 0 0 10px #38bdf8, 0 0 18px rgba(56, 189, 248, 0.75);
        }
        50% {
          transform: translateY(-2px) scaleX(1.14) scaleY(1.18);
          box-shadow: 0 0 15px #67e8f9, 0 0 26px rgba(103, 232, 249, 0.95);
        }
        100% {
          transform: translateY(-1px) scaleX(1.06) scaleY(1.05);
          box-shadow: 0 0 13px #38bdf8, 0 0 22px rgba(56, 189, 248, 0.85);
        }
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
        transform: translateZ(18px) rotate(-6deg);
      }

      #lumen-root[data-sentimento="curioso"] .eva-sorriso {
        width: 7px;
        height: 7px;
        border: 2px solid #67e8f9;
        border-radius: 50%;
        opacity: 0.95;
      }

      #lumen-root[data-sentimento="pensativo"] .eva-cabeca {
        transform: translateZ(18px) rotate(7deg);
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
        height: 5px;
        background: #7dd3fc;
        opacity: 0.88;
      }

      #lumen-root[data-sentimento="empatico"] .eva-sorriso {
        width: 10px;
        height: 4px;
        border-bottom: none;
        border-top: 2px solid #a5f3fc;
        border-radius: 10px 10px 0 0;
        opacity: 0.85;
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

      #lumen-root.falando .eva-olho {
        transform: scale(1.12);
      }

      #lumen-root.falando .eva-braco.esq {
        transform-origin: top center;
        animation: lumenGestoEsq 0.72s ease-in-out infinite alternate;
      }

      #lumen-root.falando .eva-braco.dir {
        transform-origin: top center;
        animation: lumenGestoDir 0.82s ease-in-out infinite alternate;
      }

      #lumen-root.dando-tchau .eva-braco.dir {
        transform-origin: top center;
        animation: lumenTchauAceno 0.32s ease-in-out infinite alternate;
      }

      #lumen-root.dando-tchau .eva-braco.esq {
        transform-origin: top center;
        transform: rotate(16deg);
      }

      @keyframes lumenGestoEsq {
        from { transform: translateZ(10px) rotate(10deg); }
        to { transform: translateZ(18px) rotate(34deg) translateY(-3px); }
      }

      @keyframes lumenGestoDir {
        from { transform: translateZ(10px) rotate(-10deg); }
        to { transform: translateZ(18px) rotate(-32deg) translateY(-3px); }
      }

      @keyframes lumenTchauAceno {
        from { transform: translateZ(16px) rotate(-115deg); }
        to { transform: translateZ(16px) rotate(-155deg); }
      }

      .eva-corpo-linha {
        display: flex;
        align-items: flex-start;
        gap: 5px;
        margin-top: 4px;
        transform-style: preserve-3d;
        transform: translateZ(10px);
        transition: transform 0.22s ease;
      }

      /* Bracos cilindricos com relevo 3D */
      .eva-braco {
        width: 8px;
        height: 29px;
        margin-top: 4px;
        border-radius: 999px;
        background:
          linear-gradient(90deg, #ffffff 0%, #e2e8f0 48%, #94a3b8 85%, #64748b 100%);
        border: 1px solid rgba(255, 255, 255, 0.85);
        box-shadow:
          3px 5px 0 rgba(71, 85, 105, 0.65),
          5px 8px 12px rgba(0, 0, 0, 0.55),
          inset 1px 2px 3px rgba(255, 255, 255, 0.95);
        transform-origin: top center;
        transform: translateZ(10px) rotate(0deg);
        transition: transform 0.2s ease;
      }

      .eva-braco.esq { transform: translateZ(10px) rotate(12deg); }
      .eva-braco.dir { transform: translateZ(10px) rotate(-12deg); }

      #lumen-root[data-sentimento="empatico"] .eva-braco.esq {
        transform: translateZ(8px) translateY(3px) rotate(5deg);
      }

      #lumen-root[data-sentimento="empatico"] .eva-braco.dir {
        transform: translateZ(8px) translateY(3px) rotate(-5deg);
      }

      /* Tronco 3D com volume lateral e anel embutido */
      .eva-tronco {
        position: relative;
        width: 46px;
        height: 52px;
        background:
          linear-gradient(145deg, #ffffff 0%, #f1f5f9 48%, #cbd5e1 82%, #94a3b8 100%);
        border-radius: 15px 15px 29px 29px;
        border: 1.5px solid rgba(255, 255, 255, 0.95);
        display: flex;
        align-items: center;
        justify-content: center;
        transform: translateZ(12px);
        box-shadow:
          4px 6px 0 rgba(100, 116, 139, 0.72),
          7px 11px 16px rgba(2, 6, 23, 0.68),
          inset 3px 3px 7px rgba(255, 255, 255, 1),
          inset -4px -6px 12px rgba(71, 85, 105, 0.55);
      }

      .eva-anel {
        width: 17px;
        height: 17px;
        border-radius: 50%;
        border: 2.8px solid #38bdf8;
        background: radial-gradient(circle at 35% 30%, rgba(125, 211, 252, 0.45), rgba(14, 165, 233, 0.14));
        transform: translateZ(8px);
        box-shadow:
          0 0 12px rgba(56, 189, 248, 0.75),
          inset 0 2px 4px rgba(0, 0, 0, 0.45),
          1px 2px 3px rgba(0, 0, 0, 0.4);
        transition: border-color 0.2s ease, background 0.2s ease, box-shadow 0.2s ease;
      }

      #lumen-root.em-espera .eva-anel {
        border-color: #ef4444;
        background: rgba(239, 68, 68, 0.22);
        box-shadow: 0 0 11px rgba(239, 68, 68, 0.72);
      }

      #lumen-eva-mini.ouvindo .eva-anel {
        border-color: #10b981;
        background: rgba(16, 185, 129, 0.24);
        box-shadow: 0 0 12px rgba(16, 185, 129, 0.85);
      }

      .eva-figura.eva-badge {
        width: 34px;
        height: 34px;
        border-radius: 50%;
        background: radial-gradient(circle at 35% 30%, #ffffff, #cbd5e1);
        border: 2px solid #7dd3fc;
        justify-content: center;
        box-shadow: 2px 3px 6px rgba(0, 0, 0, 0.55);
      }

      .eva-figura.eva-badge .eva-cabeca {
        width: 26px;
        height: 20px;
        border-radius: 12px;
        box-shadow: none;
        border: none;
        background: transparent;
        transform: none;
      }

      .eva-figura.eva-badge .eva-cabeca::before,
      .eva-figura.eva-badge .eva-visor::after {
        display: none;
      }

      .eva-figura.eva-badge .eva-visor {
        width: 24px;
        height: 14px;
        gap: 1px;
        border-radius: 8px;
        transform: none;
      }

      .eva-figura.eva-badge .eva-olhos-linha {
        gap: 5px;
        transform: none;
      }

      .eva-figura.eva-badge .eva-olho {
        width: 5px;
        height: 3px;
      }

      .eva-figura.eva-badge .eva-sorriso {
        width: 7px;
        height: 2px;
        transform: none;
      }

      .eva-figura.eva-badge .eva-corpo-linha {
        display: none;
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
      }

      #lumen-card.visivel {
        display: flex;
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

      .lumen-btn.ativo {
        background: rgba(16, 185, 129, 0.24);
        border-color: #10b981;
        color: #a7f3d0;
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

      @media (max-width: 640px) {
        #lumen-root {
          right: 12px;
          bottom: 12px;
          gap: 8px;
        }

        .eva-cabeca {
          width: 56px;
          height: 43px;
          border-radius: 28px 28px 21px 21px;
        }

        .eva-cabeca::before {
          width: 20px;
          height: 7px;
          left: 10px;
        }

        .eva-visor {
          width: 42px;
          height: 25px;
          border-radius: 13px;
        }

        .eva-tronco {
          width: 38px;
          height: 42px;
          border-radius: 13px 13px 23px 23px;
        }

        .eva-braco {
          width: 6px;
          height: 23px;
        }

        #lumen-card,
        #lumen-balao-convite {
          width: calc(100vw - 24px);
          max-width: 340px;
          padding: 12px;
        }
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
          Quer configurar o seu amigo assistente pessoal agora? Guardarei o seu perfil neste navegador para adequar voz e respostas ao seu sexo e idade.
        </div>
        <div class="lumen-balao-botoes">
          <button id="lumen-btn-sim-config" class="lumen-btn ativo" type="button">Sim, configurar</button>
          <button id="lumen-btn-depois-config" class="lumen-btn" type="button">Depois</button>
        </div>
      </div>

      <div id="lumen-eva-mini" title="LÚMEN — Escuta sempre ativa">
        ${templateRoboEva3D(false)}
      </div>

      <div id="lumen-card">
        <div class="lumen-topo">
          <div class="lumen-identidade">
            ${templateRoboEva3D(true)}
            <div class="lumen-titulo">
              <strong>LÚMEN</strong>
              <span id="lumen-status-texto">Configuração</span>
            </div>
          </div>
          <button id="lumen-btn-fechar-config" class="lumen-icon-btn" type="button" title="Fechar">
            —
          </button>
        </div>

        <div id="lumen-fala" class="lumen-fala-box">
          Configure o seu perfil de sexo e idade.
        </div>

        <div id="lumen-step-container"></div>
      </div>
    `;

    document.body.appendChild(root);

    const miniEvaEl = document.getElementById("lumen-eva-mini");
    miniEvaEl.addEventListener("pointermove", (e) => {
      if (state.falando || state.surpreso) return;
      const rect = miniEvaEl.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2;
      aplicarTransform3D(-ny * 14, nx * 20, nx * 3, ny * 2);
    });

    miniEvaEl.addEventListener("pointerleave", () => {
      if (!state.falando && !state.surpreso && !state.conversandoAtivo) {
        pararMovimentoConversa();
      }
    });

    document.getElementById("lumen-btn-sim-config").addEventListener("click", () => {
      definirSentimento("curioso");
      state.etapaOnboarding = "sexo";
      state.minimizado = false;
      renderizarEtapaOuCard();
    });

    document.getElementById("lumen-btn-depois-config").addEventListener("click", adiarConviteTemporariamente);

    miniEvaEl.addEventListener("click", despertarRoboPorClique);

    document.getElementById("lumen-btn-fechar-config").addEventListener("click", () => {
      state.etapaOnboarding = "concluido";
      state.minimizado = true;
      renderizarEtapaOuCard();
    });

    document.addEventListener("pointerdown", () => {
      if (state.escutaAtiva && !state.falando && !state.escutaRodandoAgora && !state.iniciandoReconhecimento) {
        solicitarPermissaoEIniciarMic(true);
      }
    }, { passive: true });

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
      definirSentimento("calmo");
    }

    state.escutaAtiva = true;
    state.despertouNaSessao = true;

    iniciarPiscarNatural();
    renderizarEtapaOuCard();
    iniciarEscutaContinua(true);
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
      balao.style.display = "flex";
      miniEva.classList.remove("visivel");
      card.classList.remove("visivel");
      card.style.display = "none";
      return;
    }

    balao.classList.remove("visivel");
    balao.style.display = "none";
    atualizarBadgePerfil();

    const emConfiguracao = state.etapaOnboarding === "sexo" || state.etapaOnboarding === "idade";

    if (emConfiguracao) {
      miniEva.classList.remove("visivel");
      card.classList.add("visivel");
      card.style.display = "flex";
    } else {
      card.classList.remove("visivel");
      card.style.display = "none";
      miniEva.classList.add("visivel");
      stepBox.innerHTML = "";
      return;
    }

    if (state.etapaOnboarding === "sexo") {
      if (falaBox) falaBox.textContent = "Passo 1 de 2: Qual é o sexo para eu ajustar a voz e o tratamento?";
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
      if (falaBox) falaBox.textContent = "Passo 2 de 2: Qual é a sua idade? Ao guardar, o painel não reaparece ao acordar.";
      stepBox.innerHTML = `
        <div class="lumen-step-box">
          <input id="lumen-draft-idade" type="number" min="3" max="110" placeholder="Idade atual" value="${idadeAtualSugerida}" />
          <button id="lumen-concluir-perfil" class="lumen-btn ativo" type="button">Guardar e Concluir</button>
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
    }
  }

  function atualizarBadgePerfil() {
    const root = document.getElementById("lumen-root");
    const statusEl = document.getElementById("lumen-status-texto");
    const miniEva = document.getElementById("lumen-eva-mini");
    const idade = calcularIdadeAtual();
    const emEspera = !state.escutaAtiva;

    let modo = "Sempre ouvindo";
    if (state.statusMicDiagnostico) {
      modo = state.statusMicDiagnostico;
    } else if (state.naoSeEnvolva) {
      modo = "Discreto";
    } else if (state.visaoAtiva) {
      modo = state.escutaRodandoAgora ? "Ouvindo + Vendo" : "Mic reconectando + Vendo";
    } else {
      modo = state.escutaRodandoAgora ? "Ouvindo sempre" : "Mic reconectando";
    }

    if (root) {
      root.classList.toggle("em-espera", emEspera);
    }
    if (statusEl) {
      const trechoCurto = state.ultimaTranscricaoVista
        ? ` • "${String(state.ultimaTranscricaoVista).slice(-22)}"`
        : "";
      statusEl.textContent = `${modo} • ${state.perfil.nome} (${idade}a)${trechoCurto}`;
    }
    if (miniEva) {
      miniEva.classList.toggle("ouvindo", !state.naoSeEnvolva && state.escutaRodandoAgora);
      miniEva.classList.toggle("discreto", state.naoSeEnvolva);
      miniEva.title = `LÚMEN (${modo})`;
    }
  }

  function falar(texto, langPrefix = "pt", aoTerminar = null) {
    const sentimento = detectarSentimentoTexto(texto);
    if (sentimento === "feliz") {
      ativarExpressaoOlhosFelizes(3400);
      dispararPuloEGiroFeliz(1250);
    } else {
      definirSentimento(sentimento);
    }

    if (/\b(tchau|até logo|ate logo|flw|falou)\b/i.test(texto)) {
      acenarTchau(1800);
    }

    ativarMovimentoDuranteConversa(3600);
    pausarEscutaParaFala();

    const cfg = obterConfigVozEPostura();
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
    const duracaoEstimadaMs = Math.max(1600, Math.min(14000, Math.round((String(texto || "").length * 64) / rateBase)));

    let jaConcluiu = false;
    const concluirFala = () => {
      if (jaConcluiu) return;
      jaConcluiu = true;
      state.falando = false;
      pararModulacaoBoca();
      if (!state.surpreso) {
        pararMovimentoConversa();
      }
      retomarEscutaAposFala();
      if (typeof aoTerminar === "function") {
        aoTerminar();
      }
    };

    if (!("speechSynthesis" in window)) {
      state.falando = true;
      iniciarModulacaoBoca(texto, rateBase);
      setTimeout(concluirFala, duracaoEstimadaMs);
      return;
    }

    try {
      window.speechSynthesis.cancel();
    } catch (_) {}
    pararModulacaoBoca();

    const blocos = quebrarEmFrasesNaturais(texto);
    if (!blocos.length) {
      concluirFala();
      return;
    }

    const vozEscolhida = selecionarMelhorVoz(cfg.generoVozAlvo, langPrefix);

    state.falando = true;
    iniciarModulacaoBoca(texto, rateBase);

    const travaSegurancaFala = setTimeout(concluirFala, duracaoEstimadaMs + 2200);

    blocos.forEach((trecho, idx) => {
      const utter = new SpeechSynthesisUtterance(trecho);
      if (vozEscolhida) utter.voice = vozEscolhida;
      utter.lang = langPrefix === "pt" ? "pt-BR" : langPrefix;
      utter.rate = Math.max(0.75, Math.min(1.2, rateBase + (idx % 2 === 0 ? 0.015 : -0.015)));
      utter.pitch = Math.max(0.65, Math.min(1.35, pitchBase + (trecho.endsWith("?") ? 0.04 : 0)));

      utter.onstart = () => {
        state.falando = true;
        iniciarModulacaoBoca(trecho, utter.rate);
      };

      utter.onboundary = () => {
        if (!state.falando) return;
        const aberturaSilaba = 0.25 + Math.random() * 0.75;
        aplicarAberturaBoca(aberturaSilaba, state.sentimento === "feliz");
      };

      const finalizarSeUltimo = () => {
        if (idx === blocos.length - 1) {
          clearTimeout(travaSegurancaFala);
          concluirFala();
        }
      };

      utter.onend = finalizarSeUltimo;
      utter.onerror = finalizarSeUltimo;

      try {
        window.speechSynthesis.speak(utter);
      } catch (_) {
        finalizarSeUltimo();
      }
    });
  }

  function pausarEscutaParaFala() {
    clearTimeout(state.timerRestartEscuta);
    state.pausadoPorFala = true;
    if (state.recognition && state.escutaRodandoAgora) {
      try {
        state.recognition.stop();
      } catch (_) {}
    }
  }

  function retomarEscutaAposFala() {
    state.escutaAtiva = true;
    state.despertouNaSessao = true;
    state.pausadoPorFala = false;
    if (state.escutaRodandoAgora) {
      atualizarBadgePerfil();
      return;
    }
    agendarReinicioEscuta(220);
  }

  function alternarModoNaoSeEnvolva(ativar) {
    state.naoSeEnvolva = ativar;
    definirSentimento(ativar ? "discreto" : "calmo");
    atualizarBadgePerfil();

    if (ativar) {
      falar("Entendido. Não vou entrar na conversa e deixo sugestões quando terminarem.");
    } else {
      manterEscutaSempreAtiva();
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
    if (!state.escutaAtiva) return;

    const limpa = String(frase || "").trim();
    if (!limpa) return;

    logMic("Processando frase:", limpa);
    ativarMovimentoDuranteConversa(3600);

    const lower = limpa.toLowerCase();
    const chamouLumen = lower.includes("lúmen") || lower.includes("lumen");

    if (lower.includes("tchau") || lower.includes("até logo") || lower.includes("ate logo")) {
      acenarTchau(1900);
      falar(`Tchau, ${state.perfil.nome}! Continuo ouvindo por aqui se precisar.`, "pt", () => {
        manterEscutaSempreAtiva();
      });
      return;
    }

    if (chamouLumen && (lower.includes("desliga a câmera") || lower.includes("desliga a camera") || lower.includes("fecha a câmera") || lower.includes("fecha a camera"))) {
      pararVisaoCameraFrontal();
      atualizarBadgePerfil();
      falar("Câmara frontal desligada.");
      return;
    }

    if (chamouLumen && (lower.includes("liga a câmera") || lower.includes("liga a camera") || lower.includes("ativa a câmera") || lower.includes("ativa a camera") || lower.includes("me veja") || lower.includes("olha pra mim"))) {
      const ok = await alternarVisaoCameraFrontal(true);
      atualizarBadgePerfil();
      if (ok) {
        ativarExpressaoOlhosFelizes(3000);
        dispararPuloEGiroFeliz(1250);
        falar(`Câmara frontal ativada. Estou a ver-te, ${state.perfil.nome}.`);
      }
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
          atualizarBadgePerfil();
          gerarSugestaoPosConversa();
        }
      }, 12000);
      return;
    }

    const pedidoDiretoParaDizer = limpa.match(/(?:l[úu]men[,\s]+)?(?:diga|fale|repita|fala)\s+(.+)/i);
    if (pedidoDiretoParaDizer && pedidoDiretoParaDizer[1]) {
      ativarExpressaoOlhosFelizes(3200);
      falar(String(pedidoDiretoParaDizer[1]).trim());
      return;
    }

    if (chamouLumen) {
      ativarExpressaoOlhosFelizes(3200);
      dispararPuloEGiroFeliz(1150);
    }

    if (lower.includes("mapa") || lower.includes("rota para") || lower.includes("como chegar")) {
      const destino = limpa.replace(/l[úu]men|abrir|mapa|rota para|como chegar/gi, "").trim();
      definirSentimento("curioso");
      if (destino) {
        window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(destino)}`, "_blank");
        falar(`A abrir o mapa para ${destino}.`);
      } else {
        window.open("https://www.google.com/maps", "_blank");
        falar("A abrir o Google Maps.");
      }
      return;
    }

    if (lower.includes("pesquise") || lower.includes("buscar na internet")) {
      const termo = limpa.replace(/l[úu]men|pesquise|buscar na internet/gi, "").trim();
      definirSentimento("curioso");
      if (termo) {
        window.open(`https://www.google.com/search?q=${encodeURIComponent(termo)}`, "_blank");
        falar(`A pesquisar ${termo}.`);
      }
      return;
    }

    if (chamouLumen && (lower.includes("crie um jogo") || lower.includes("criar jogo") || lower.includes("faça um jogo"))) {
      const campo = document.getElementById("campoPrompt");
      const btnCriar = document.getElementById("btnCriar");
      if (campo && btnCriar) {
        campo.value = limpa.replace(/l[úu]men[,\s]*/gi, "");
        ativarExpressaoOlhosFelizes(3200);
        dispararPuloEGiroFeliz(1250);
        falar("A enviar comando para o Núcleo IA.");
        btnCriar.click();
        return;
      }
    }

    await responderComIA(limpa, false);
  }

  async function responderComIA(mensagemUsuario, isSugestaoPosConversa) {
    const cfg = obterConfigVozEPostura();
    definirSentimento("pensativo");
    ativarMovimentoDuranteConversa(4500);

    const contextoVisual = state.visaoAtiva && state.ultimoHumorVisual
      ? `Percepção visual atual da câmara frontal: operador parece ${state.ultimoHumorVisual}. `
      : "";

    const instrucao = `Você é LÚMEN, assistente virtual do Núcleo IA.
Perfil: Nome "${state.perfil.nome}", ${cfg.estilo}. ${contextoVisual}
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
      const bruto = dados && (dados.reply || dados.text || dados.code);
      const texto = String(bruto || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
      falar(texto ? texto.slice(0, 380) : "Não recebi resposta do servidor agora.");
    } catch (_) {
      definirSentimento("empatico");
      falar("Estou sem acesso ao servidor no momento.");
    }
  }

  async function solicitarPermissaoEIniciarMic(silenciosoSeBloqueado = true) {
    try {
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
        stream.getTracks().forEach((track) => track.stop());
      }
    } catch (err) {
      logMic("getUserMedia aviso:", err && err.name ? err.name : err);
      if (err && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError")) {
        state.statusMicDiagnostico = "Mic sem permissão";
        atualizarBadgePerfil();
        if (!silenciosoSeBloqueado) {
          alert("Permita o acesso ao microfone no navegador para o Lúmen te ouvir.");
        }
        return false;
      }
    }
    iniciarEscutaContinua(silenciosoSeBloqueado);
    return true;
  }

  function agendarReinicioEscuta(delayMs = null) {
    clearTimeout(state.timerRestartEscuta);
    if (!state.escutaAtiva || state.pausadoPorFala || state.falando) return;

    const espera = typeof delayMs === "number"
      ? delayMs
      : (ehDispositivoTouch() ? 650 : 260);

    state.timerRestartEscuta = setTimeout(() => {
      if (!state.escutaAtiva || state.pausadoPorFala || state.falando) return;
      if (state.escutaRodandoAgora || state.iniciandoReconhecimento) return;

      iniciarEscutaContinua(true);
    }, espera);
  }

  function iniciarEscutaContinua(silenciosoSeBloqueado = false) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRecognition) {
      state.statusMicDiagnostico = "Sem suporte de voz";
      atualizarBadgePerfil();
      logMic("SpeechRecognition indisponível neste navegador.");
      if (!silenciosoSeBloqueado) {
        falar("O seu navegador não suporta reconhecimento de voz.");
      }
      return;
    }

    if (state.iniciandoReconhecimento || state.escutaRodandoAgora) {
      return;
    }

    clearTimeout(state.timerRestartEscuta);
    state.iniciandoReconhecimento = true;

    if (state.recognition) {
      try {
        state.recognition.onend = null;
        state.recognition.onerror = null;
        state.recognition.onresult = null;
        state.recognition.onstart = null;
        state.recognition.stop();
      } catch (_) {}
      state.recognition = null;
    }

    state.escutaAtiva = true;
    state.despertouNaSessao = true;
    state.pausadoPorFala = false;
    atualizarBadgePerfil();

    const rec = new SpeechRecognition();
    rec.lang = "pt-BR";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      state.iniciandoReconhecimento = false;
      state.escutaRodandoAgora = true;
      state.statusMicDiagnostico = "";
      logMic("Microfone ligado e ouvindo.");
      atualizarBadgePerfil();
    };

    rec.onresult = (event) => {
      if (!state.escutaAtiva || state.falando) return;
      const results = event && event.results;
      if (!results) return;

      const startIdx = typeof event.resultIndex === "number" ? event.resultIndex : 0;
      for (let i = startIdx; i < results.length; i++) {
        const res = results[i];
        const alternativa = res && res[0] ? res[0] : null;
        const bruto = alternativa && alternativa.transcript !== undefined && alternativa.transcript !== null
          ? alternativa.transcript
          : "";
        const transcricao = String(typeof bruto === "string" ? bruto : "").trim();
        if (!transcricao) continue;

        state.ultimaTranscricaoVista = transcricao;
        atualizarBadgePerfil();
        logMic("Ouviu:", transcricao, "final:", Boolean(res && res.isFinal));

        reagirSurpresaAoOuvir(680);

        const lower = transcricao.toLowerCase();
        const chamouLumen = lower.includes("lúmen") || lower.includes("lumen");

        if (chamouLumen && transcricao !== state.ultimaFraseAcionada && transcricao.split(/\s+/).length >= 2) {
          state.ultimaFraseAcionada = transcricao;
          processarFalaCapturada(transcricao);
          setTimeout(() => {
            if (state.ultimaFraseAcionada === transcricao) state.ultimaFraseAcionada = "";
          }, 2200);
          continue;
        }

        if (res && res.isFinal && transcricao !== state.ultimaFraseAcionada) {
          state.ultimaFraseAcionada = transcricao;
          processarFalaCapturada(transcricao);
          setTimeout(() => {
            if (state.ultimaFraseAcionada === transcricao) state.ultimaFraseAcionada = "";
          }, 1800);
        }
      }
    };

    rec.onerror = (event) => {
      state.iniciandoReconhecimento = false;
      state.escutaRodandoAgora = false;
      const errCode = event && event.error ? String(event.error) : "erro";
      logMic("Erro no reconhecimento:", errCode);

      if (errCode === "not-allowed" || errCode === "service-not-allowed") {
        state.statusMicDiagnostico = "Mic bloqueado";
        atualizarBadgePerfil();
        if (!silenciosoSeBloqueado) {
          alert("Permissão de microfone bloqueada no navegador. Libere o microfone na barra de endereço.");
        }
        return;
      }

      if (errCode === "no-speech" || errCode === "aborted") {
        if (state.escutaAtiva && !state.pausadoPorFala && !state.falando) {
          agendarReinicioEscuta(ehDispositivoTouch() ? 650 : 260);
        }
        return;
      }

      state.statusMicDiagnostico = `Mic (${errCode})`;
      atualizarBadgePerfil();

      if (state.escutaAtiva && !state.pausadoPorFala && !state.falando) {
        agendarReinicioEscuta(ehDispositivoTouch() ? 800 : 650);
      }
    };

    rec.onend = () => {
      state.iniciandoReconhecimento = false;
      state.escutaRodandoAgora = false;
      logMic("Reconhecimento encerrou; agendando reinício.");
      if (state.escutaAtiva && !state.pausadoPorFala && !state.falando) {
        agendarReinicioEscuta(ehDispositivoTouch() ? 650 : 260);
      } else {
        atualizarBadgePerfil();
      }
    };

    state.recognition = rec;
    try {
      rec.start();
    } catch (e) {
      state.iniciandoReconhecimento = false;
      state.escutaRodandoAgora = false;
      logMic("Falha ao chamar rec.start():", e && e.message ? e.message : e);
      agendarReinicioEscuta(500);
    }
  }

  function alternarEscutaContinua() {
    manterEscutaSempreAtiva();
  }

  if (document.readyState === "loading") {
    window.addEventListener("DOMContentLoaded", injetarEstilosEInterface);
  } else {
    injetarEstilosEInterface();
  }
})();
