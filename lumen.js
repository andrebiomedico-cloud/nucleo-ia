(function () {
  "use strict";

  const STORAGE_KEY_PERFIL = "lumen_operador_perfil_v2";
  const STORAGE_KEY_ADIADO = "lumen_convite_adiado_v1";

  const state = {
    escutaAtiva: false,
    escutaRodandoAgora: false,
    pausadoPorFala: false,
    naoSeEnvolva: false,
    falando: false,
    surpreso: false,
    minimizado: true,
    despertouNaSessao: false,
    caminhandoNaTela: false,
    visaoAtiva: false,
    streamCamera: null,
    videoCamera: null,
    canvasCamera: null,
    timerVisao: null,
    ultimoQuadroMedia: null,
    ultimoHumorVisual: null,
    sentimento: "calmo",
    statusMicDiagnostico: "",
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
    timerBocaFala: null,
    timerRestartEscuta: null,
    timerSurpresa: null,
    ultimaReacaoSurpresaMs: 0,
    recognition: null,
    ultimaFraseAcionada: "",
    contextoConversa: [],
    timerFimConversa: null,
    timerAutoMinimizar: null,
    timerTchau: null,
    timerOlhosFelizes: null,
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
    tocarSomSurpresa();

    const boca = root.querySelector(".eva-sorriso");
    if (boca && !state.falando) {
      boca.style.width = "10px";
      boca.style.height = "10px";
      boca.style.border = "2.2px solid #a5f3fc";
      boca.style.background = "rgba(34, 211, 238, 0.42)";
      boca.style.borderRadius = "50%";
      boca.style.opacity = "1";
      boca.style.transform = "scale(1.12)";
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
    }, duracaoMs);
  }

  async function alternarVisaoCameraFrontal(forcarEstado = null) {
    const proximoEstado = typeof forcarEstado === "boolean" ? forcarEstado : !state.visaoAtiva;

    if (!proximoEstado) {
      pararVisaoCameraFrontal();
      return false;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      falar("Seu navegador não suporta acesso à câmera frontal.");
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
        falar("A permissão da câmera frontal foi bloqueada no navegador.");
      } else {
        falar("Não consegui acessar a câmera frontal agora.");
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
      boca.style.transform = "scaleY(1)";
      return;
    }

    const alturaPx = Math.round(4 + a * 7.5);
    const larguraPx = Math.round((modoFeliz ? 13 : 10) + a * 5);
    boca.style.width = `${larguraPx}px`;
    boca.style.height = `${alturaPx}px`;
    boca.style.border = "2px solid #67e8f9";
    boca.style.background = a > 0.45 ? "rgba(34, 211, 238, 0.36)" : "rgba(34, 211, 238, 0.16)";
    boca.style.borderRadius = a > 0.6 ? "7px 7px 11px 11px" : "999px";
    boca.style.opacity = "1";
    boca.style.transform = `scaleY(${(0.85 + a * 0.35).toFixed(2)})`;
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
    state.escutaAtiva = true;
    state.pausadoPorFala = false;
    state.statusMicDiagnostico = "Iniciando mic...";
    state.minimizado = true;
    ativarExpressaoOlhosFelizes(3800);
    renderizarEtapaOuCard();
    tocarSomSalto();
    acenarTchau(1700);
    iniciarCaminhadaConversa();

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
