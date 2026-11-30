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
    state.minimizado = true;
    definirSentimento("feliz");
    renderizarEtapaOuCard();
    tocarSomSalto();
    acenarTchau(1700);
    iniciarEscutaContinua(false);
    iniciarCaminhadaConversa(14000);

    const saudacao = obterSaudacaoPorHora();
    falar(`Oi, ${state.perfil.nome}! ${saudacao}! Em que posso ajudar, pode contar comigo.`);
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
    if (/\b(parabéns|parabens|ótimo|otimo|legal|incrível|incrivel|feliz|alegria|boa|sucesso|adorei|tchau|até logo|ate logo|bom dia|boa tarde|boa noite|boa madrugada)\b/.test(t)) {
      return "feliz";
    }
    if (/\b(difícil|dificil|problema|erro|triste|preocup|
