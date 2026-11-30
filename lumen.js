(function () {
  "use strict";

  const STORAGE_KEY_PERFIL = "lumen_operador_perfil_v2";
  const STORAGE_KEY_ADIADO = "lumen_convite_adiado_v1";

  const state = {
    escutaAtiva: false,
    naoSeEnvolva: false,
    falando: false,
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
    boca.style.height = `${alturaPx}px`; boca.style.border = "2px solid #67e8f9"; boca.style.background = a > 0.45 ? "rgba(34, 211, 238, 0.36)" : "rgba(34, 211, 238, 0.16)"; boca.style.borderRadius = a > 0.6 ? "7px 7px 11px 11px" : "999px"; boca.style.opacity = "1"; boca.style.transform = `scaleY(${(0.85 + a * 0.35).toFixed(2)})`;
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
    state.minimizado = true;
    ativarExpressaoOlhosFelizes(3800);
    renderizarEtapaOuCard();
    tocarSomSalto();
    acenarTchau(1700);
    iniciarEscutaContinua(false);
    iniciarCaminhadaConversa();

    const saudacao = obterSaudacaoPorHora();
    falar(`Oi, ${state.perfil.nome}!${saudacao}! Em que posso ajudar, pode contar comigo.`);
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
    if (/\b(parabéns|parabens|ótimo|otimo|legal|incrível|incrivel|feliz|alegria|boa|sucesso|adorei|tchau|até logo|ate logo|bom dia|boa tarde|boa noite|boa madrugada|pode contar comigo|em que posso ajudar)\b/.test(t)) {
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
    if (state.sentimento !== "feliz") {
      root.classList.remove("alegre-falando");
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
        iniciarCaminhadaConversa();
      }
      const forca = ((190 - dist) / 190) * 4.5;
      state.evasaoX += (distX / dist) * forca;
      state.evasaoY += (distY / dist) * forca;
    }
  });

  function aplicarPosicaoCaminhada() {
    const root = document.getElementById("lumen-root");
    if (!root) return;
    root.style.transform = `translate3d(${Math.round(state.posX)}px,${Math.round(state.posY)}px, 0)`;
  }

  function iniciarCaminhadaConversa() {
    const root = document.getElementById("lumen-root");
    if (!root || !state.despertouNaSessao) return;

    clearTimeout(state.timerAutoMinimizar);

    if (!state.caminhandoNaTela) {
      const alvoX = -(Math.max(120, window.innerWidth * 0.25));
      const alvoY = -(Math.max(70, window.innerHeight * 0.18));
      state.posX = alvoX;
      state.posY = alvoY;
      state.velX = (Math.random() > 0.5 ? 1 : -1) * 1.15;
      state.velY = (Math.random() > 0.5 ? 1 : -1) * 0.8;
      state.evasaoX = 0;
      state.evasaoY = 0;
      state.caminhandoNaTela = true;
      root.classList.add("caminhando");
      aplicarPosicaoCaminhada();
    }

    const passoAnimacao = () => {
      if (!state.caminhandoNaTela || !state.despertouNaSessao || !state.escutaAtiva) return;
      const r = root.getBoundingClientRect();
      const largura = r.width || 90;
      const altura = r.height || 130;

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
      state.velX = (Math.random() > 0.5 ? 1 : -1) * (0.9 + Math.random() * 0.5);
      state.velY = (Math.random() > 0.5 ? 1 : -1) * (0.65 + Math.random() * 0.4);
    }, 2600);
  }

  function encerrarCaminhadaEMinimizar() {
    state.caminhandoNaTela = false;
    state.despertouNaSessao = false;
    state.escutaAtiva = false;
    state.falando = false;
    state.evasaoX = 0;
    state.evasaoY = 0;
    clearTimeout(state.timerRestartEscuta);
    cancelAnimationFrame(state.rafCaminhada);
    clearInterval(state.timerPasso);
    pararModulacaoBoca();
    pararVisaoCameraFrontal();

    if (state.recognition) {
      try {
        state.recognition.onend = null;
        state.recognition.stop();
      } catch (_) {}
      state.recognition = null;
    }

    const root = document.getElementById("lumen-root");
    if (root) {
      root.classList.remove("caminhando");
      root.classList.remove("alegre-falando");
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
        flex-direction: column-reverse;
        align-items: flex-end;
        gap: 10px;
        will-change: transform;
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
