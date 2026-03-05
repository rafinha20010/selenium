// ============================================================
// TESTES E2E — Dashboard IoT (Selenium WebDriver + Mocha)
// Arquivo único com todos os casos de teste
// Execução: node tests.js  OU  npx mocha tests.js
// Pré-requisito: ionic serve rodando em http://localhost:8100
// ============================================================

const { Builder, By, until } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const https = require('https');
const http = require('http');
const assert = require('assert');

// ─────────────────────────────────────────────
// CONFIGURAÇÃO
// ─────────────────────────────────────────────
const BASE_URL  = process.env.BASE_URL  || 'http://localhost:8100';
const BASE_API  = 'https://esp32-mongodb-idev3.onrender.com';
const COLECAO   = 'gasparzinho';
const HEADLESS  = process.env.HEADLESS === 'true';
const TIMEOUT   = 15000;

// ─────────────────────────────────────────────
// UTILITÁRIOS
// ─────────────────────────────────────────────

async function criarDriver() {
  const opts = new chrome.Options();
  if (HEADLESS) opts.addArguments('--headless=new');
  opts.addArguments('--no-sandbox', '--disable-dev-shm-usage',
                    '--disable-gpu', '--window-size=1280,800');
  const driver = await new Builder()
    .forBrowser('chrome').setChromeOptions(opts).build();
  await driver.manage().setTimeouts({ implicit: 4000 });
  return driver;
}

async function ir(driver, path = '') {
  await driver.get(`${BASE_URL}${path}`);
  await driver.sleep(1500);
}

async function esperar(driver, css, ms = TIMEOUT) {
  return driver.wait(until.elementLocated(By.css(css)), ms,
    `Elemento não encontrado: ${css}`);
}

async function visivel(driver, css, ms = TIMEOUT) {
  const el = await esperar(driver, css, ms);
  await driver.wait(until.elementIsVisible(el), ms);
  return el;
}

async function clicarJS(driver, el) {
  await driver.executeScript('arguments[0].click();', el);
}

async function clicarAba(driver, aba) {
  const btn = await visivel(driver, `ion-tab-button[tab="${aba}"]`);
  await clicarJS(driver, btn);
  await driver.sleep(1000);
}

async function texto(driver, css) {
  try {
    const el = await esperar(driver, css, 6000);
    return await el.getText();
  } catch (_) { return ''; }
}

async function existe(driver, css) {
  return (await driver.findElements(By.css(css))).length > 0;
}

async function esperarSemSpinner(driver) {
  try {
    await driver.wait(async () => {
      const spinners = await driver.findElements(By.css('ion-spinner'));
      for (const s of spinners) {
        if (await s.isDisplayed().catch(() => false)) return false;
      }
      return true;
    }, TIMEOUT);
  } catch (_) {}
}

async function rolar(driver, el) {
  await driver.executeScript(
    'arguments[0].scrollIntoView({behavior:"smooth",block:"center"})', el);
  await driver.sleep(400);
}

function requisitar(url, ms = 30000) {
  return new Promise((resolve, reject) => {
    const mod = url.startsWith('https') ? https : http;
    const req = mod.get(url, res => {
      let corpo = '';
      res.on('data', c => corpo += c);
      res.on('end', () => {
        try { resolve({ status: res.statusCode, data: JSON.parse(corpo) }); }
        catch (_) { resolve({ status: res.statusCode, data: corpo }); }
      });
    });
    req.on('error', reject);
    req.setTimeout(ms, () => { req.destroy(); reject(new Error('Timeout API')); });
  });
}

// ─────────────────────────────────────────────
// RUNNER SIMPLES (sem dependência do Mocha)
// ─────────────────────────────────────────────

const resultados = [];
let driver;

async function teste(id, descricao, fn) {
  process.stdout.write(`  ${id} — ${descricao} ... `);
  try {
    await fn();
    console.log('✅ PASSOU');
    resultados.push({ id, descricao, status: 'PASSOU' });
  } catch (err) {
    console.log(`❌ FALHOU\n       → ${err.message}`);
    resultados.push({ id, descricao, status: 'FALHOU', erro: err.message });
  }
}

function grupo(nome) {
  console.log(`\n${'─'.repeat(60)}`);
  console.log(`  ${nome}`);
  console.log('─'.repeat(60));
}

// ─────────────────────────────────────────────
// MAIN — EXECUTA TODOS OS TESTES
// ─────────────────────────────────────────────

async function main() {
  console.log('\n╔══════════════════════════════════════════════════════════╗');
  console.log('║    TESTES E2E — Dashboard IoT (Selenium + Chrome)        ║');
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log(`  URL: ${BASE_URL}  |  Headless: ${HEADLESS}\n`);

  driver = await criarDriver();

  try {

    // ══════════════════════════════════════════
    // GRUPO 1 — NAVEGAÇÃO (NAV)
    // ══════════════════════════════════════════
    grupo('GRUPO 1 — NAVEGAÇÃO / TAB BAR');

    await teste('NAV-01', 'Aba Registros deve ser a rota padrão em /tabs', async () => {
      await ir(driver, '/tabs');
      await driver.wait(until.urlContains('/tabs/dashboard'), TIMEOUT);
      const url = await driver.getCurrentUrl();
      assert.ok(url.includes('/tabs/dashboard'), `URL atual: ${url}`);
    });

    await teste('NAV-02', 'Clicar em Calendário deve navegar para /tabs/calendario', async () => {
      await ir(driver, '/tabs/dashboard');
      await clicarAba(driver, 'calendario');
      await driver.wait(until.urlContains('/tabs/calendario'), TIMEOUT);
      const url = await driver.getCurrentUrl();
      assert.ok(url.includes('/tabs/calendario'));
    });

    await teste('NAV-03', 'Clicar em Gráficos deve navegar para /tabs/graficos', async () => {
      await clicarAba(driver, 'graficos');
      await driver.wait(until.urlContains('/tabs/graficos'), TIMEOUT);
      const url = await driver.getCurrentUrl();
      assert.ok(url.includes('/tabs/graficos'));
    });

    await teste('NAV-04', 'De Gráficos, voltar para Registros deve funcionar', async () => {
      await clicarAba(driver, 'dashboard');
      await driver.wait(until.urlContains('/tabs/dashboard'), TIMEOUT);
      const url = await driver.getCurrentUrl();
      assert.ok(url.includes('/tabs/dashboard'));
    });

    await teste('NAV-05', 'Tab bar deve permanecer visível após rolar a página', async () => {
      await driver.executeScript('window.scrollTo(0, document.body.scrollHeight)');
      await driver.sleep(500);
      const tabBar = await driver.findElement(By.css('ion-tab-bar'));
      assert.ok(await tabBar.isDisplayed(), 'Tab bar sumiu após scroll');
    });

    // ══════════════════════════════════════════
    // GRUPO 2 — DASHBOARD / REGISTROS (DASH)
    // ══════════════════════════════════════════
    grupo('GRUPO 2 — DASHBOARD (Aba Registros)');

    await ir(driver, '/tabs/dashboard');
    await esperarSemSpinner(driver);

    await teste('DASH-01', 'Header deve exibir "Dados dos Sensores"', async () => {
      const t = await texto(driver, '.custom-header h1');
      assert.ok(t.includes('Dados dos Sensores'), `Texto: "${t}"`);
    });

    await teste('DASH-02', 'Badge "Online" deve estar visível no header', async () => {
      const t = await texto(driver, '.header-badge');
      assert.ok(t.toLowerCase().includes('online'), `Texto: "${t}"`);
    });

    await teste('DASH-03', 'Card de status deve ter botões Pausar e Atualizar', async () => {
      const card = await visivel(driver, '.status-card');
      const botoes = await card.findElements(By.css('ion-button'));
      assert.ok(botoes.length >= 2, `Encontrou ${botoes.length} botão(ões)`);
    });

    await teste('DASH-04', 'Botão "Atualizar" deve disparar carregamento', async () => {
      const card = await visivel(driver, '.status-card');
      const botoes = await card.findElements(By.css('ion-button'));
      let btnAtualizar = null;
      for (const b of botoes) {
        const t = await b.getText().catch(() => '');
        if (t.toLowerCase().includes('atualizar')) { btnAtualizar = b; break; }
      }
      assert.ok(btnAtualizar, 'Botão Atualizar não encontrado');
      await clicarJS(driver, btnAtualizar);
      await driver.sleep(500);
      await esperarSemSpinner(driver);
      assert.ok(await existe(driver, '.ultima-atualizacao'), '"Última atualização" não apareceu');
    });

    await teste('DASH-05', 'Botão Pausar/Iniciar deve alternar texto ao clicar', async () => {
      const card = await visivel(driver, '.status-card');
      const botoes = await card.findElements(By.css('ion-button'));
      let btnToggle = null;
      for (const b of botoes) {
        const t = await b.getText().catch(() => '');
        if (/pausar|iniciar/i.test(t)) { btnToggle = b; break; }
      }
      assert.ok(btnToggle, 'Botão Pausar/Iniciar não encontrado');
      const antes = await btnToggle.getText();
      await clicarJS(driver, btnToggle);
      await driver.sleep(700);
      const depois = await btnToggle.getText();
      assert.notStrictEqual(depois, antes, 'Texto não mudou após clicar');
      // Restaura
      await clicarJS(driver, btnToggle);
      await driver.sleep(400);
    });

    await teste('DASH-06', 'Seção "Registro Mais Recente" deve estar visível com badge "Atual"', async () => {
      await driver.wait(until.elementLocated(By.css('.registro-destaque-container')),
        TIMEOUT, 'Seção de destaque não apareceu');
      const sec = await driver.findElement(By.css('.registro-destaque-container'));
      assert.ok(await sec.isDisplayed());
      const badges = await sec.findElements(By.css('ion-badge'));
      let achou = false;
      for (const b of badges) {
        if ((await b.getText().catch(() => '')).toLowerCase() === 'atual') { achou = true; break; }
      }
      assert.ok(achou, 'Badge "Atual" não encontrado');
    });

    await teste('DASH-07', 'Registro mais recente deve ter 3 medições: Turbidez, pH e Nível Água', async () => {
      await esperarSemSpinner(driver);
      const destaque = await visivel(driver, '.registro-destaque-container');
      const grid = await destaque.findElement(By.css('.medicoes-grid'));
      const itens = await grid.findElements(By.css('.medicao-item'));
      assert.strictEqual(itens.length, 3, `Encontrou ${itens.length} medição(ões)`);
      const todos = (await Promise.all(itens.map(el => el.getText().catch(() => '')))).join(' ').toLowerCase();
      assert.ok(todos.includes('turbidez'), 'Campo Turbidez ausente');
      assert.ok(todos.includes('ph'), 'Campo pH ausente');
      assert.ok(/n[íi]vel/.test(todos), 'Campo Nível Água ausente');
    });

    await teste('DASH-08', 'Registros anteriores devem aparecer com badge de contagem', async () => {
      if (!await existe(driver, '.outros-registros-container')) {
        console.log('\n       ⚠ API retornou 1 registro; ignorado'); return;
      }
      const badge = await driver.findElement(By.css('.outros-registros-container ion-badge'));
      const t = await badge.getText();
      assert.ok(/\d+/.test(t), `Badge sem número: "${t}"`);
    });

    await teste('DASH-09', 'Clicar em registro anterior deve expandi-lo', async () => {
      if (!await existe(driver, '.registro-item')) {
        console.log('\n       ⚠ Sem registros anteriores; ignorado'); return;
      }
      const item = await visivel(driver, '.registro-item');
      await rolar(driver, item);
      await clicarJS(driver, item);
      await driver.sleep(600);
      const cls = await item.getAttribute('class');
      assert.ok(cls.includes('expandido'), 'Classe "expandido" não aplicada');
    });

    await teste('DASH-10', 'Clicar novamente no registro deve recolhê-lo', async () => {
      if (!await existe(driver, '.registro-item')) {
        console.log('\n       ⚠ Sem registros anteriores; ignorado'); return;
      }
      const item = await visivel(driver, '.registro-item');
      await rolar(driver, item);
      // Garante expandido
      await clicarJS(driver, item); await driver.sleep(500);
      // Colapsa
      await clicarJS(driver, item); await driver.sleep(500);
      const cls = await item.getAttribute('class');
      assert.ok(!cls.includes('expandido'), 'Item ainda expandido após segundo clique');
    });

    await teste('DASH-11', '"Última atualização" deve mostrar data dd/mm/aaaa', async () => {
      const t = await texto(driver, '.ultima-atualizacao');
      assert.ok(t.length > 0, 'Elemento vazio');
      assert.ok(/\d{2}\/\d{2}\/\d{4}/.test(t), `Formato inválido: "${t}"`);
    });

    await teste('DASH-12', 'Dados presentes OU empty state deve estar no DOM', async () => {
      const temDados  = await existe(driver, '.registro-destaque-container');
      const temVazio  = await existe(driver, '.empty-state');
      assert.ok(temDados || temVazio, 'Nenhum estado válido encontrado');
    });

    // ══════════════════════════════════════════
    // GRUPO 3 — CALENDÁRIO (CAL)
    // ══════════════════════════════════════════
    grupo('GRUPO 3 — CALENDÁRIO');

    await ir(driver, '/tabs/dashboard');
    await clicarAba(driver, 'calendario');
    await driver.wait(until.elementLocated(By.css('.fc')), TIMEOUT, 'FullCalendar não carregou');
    await driver.sleep(1000);

    await teste('CAL-01', 'Header deve exibir "Registros Diários"', async () => {
      const t = await texto(driver, '.custom-header h1');
      assert.ok(t.includes('Registros Diários'), `Texto: "${t}"`);
    });

    await teste('CAL-02', 'FullCalendar deve estar renderizado e visível', async () => {
      const fc = await visivel(driver, '.fc');
      assert.ok(await fc.isDisplayed());
      assert.ok(await existe(driver, '.fc-daygrid-body'), 'Grade de dias ausente');
    });

    await teste('CAL-03', 'Botão "prev" deve mudar o mês exibido', async () => {
      const antes = await texto(driver, '.fc-toolbar-title');
      const btn = await visivel(driver, '.fc-prev-button');
      await clicarJS(driver, btn); await driver.sleep(600);
      const depois = await texto(driver, '.fc-toolbar-title');
      assert.notStrictEqual(depois, antes, 'Título não mudou');
    });

    await teste('CAL-04', 'Botão "next" deve avançar o mês exibido', async () => {
      const antes = await texto(driver, '.fc-toolbar-title');
      const btn = await visivel(driver, '.fc-next-button');
      await clicarJS(driver, btn); await driver.sleep(600);
      const depois = await texto(driver, '.fc-toolbar-title');
      assert.notStrictEqual(depois, antes, 'Título não mudou');
    });

    await teste('CAL-05', 'Botão "Hoje" deve retornar ao mês atual com dia hoje destacado', async () => {
      const btn = await visivel(driver, '.fc-today-button');
      await clicarJS(driver, btn); await driver.sleep(600);
      const hoje = await driver.findElements(By.css('.fc-day-today'));
      assert.ok(hoje.length > 0, 'Célula "hoje" não encontrada');
    });

    await teste('CAL-06', 'Clicar em dia deve disparar carregamento e mostrar resultado', async () => {
      const diaHoje = await visivel(driver, '.fc-day-today');
      await clicarJS(driver, diaHoje); await driver.sleep(300);
      await esperarSemSpinner(driver);
      await driver.wait(async () => {
        return await existe(driver, '.resultados-header') || await existe(driver, '.empty-state');
      }, 12000, 'Nenhum resultado ou empty state apareceu');
    });

    await teste('CAL-07', 'Header de resultados deve exibir a data selecionada', async () => {
      if (!await existe(driver, '.resultados-header')) {
        console.log('\n       ⚠ Sem resultados para hoje; ignorado'); return;
      }
      const t = await texto(driver, '.resultados-header h2');
      assert.ok(t.length > 5, `Título muito curto: "${t}"`);
    });

    await teste('CAL-08', 'Dia futuro sem dados deve exibir empty state', async () => {
      const btnNext = await driver.findElement(By.css('.fc-next-button'));
      for (let i = 0; i < 6; i++) { await clicarJS(driver, btnNext); await driver.sleep(250); }
      const dias = await driver.findElements(By.css('.fc-daygrid-day:not(.fc-day-other)'));
      if (dias.length > 0) {
        await clicarJS(driver, dias[0]); await driver.sleep(300);
        await esperarSemSpinner(driver);
        await driver.wait(async () =>
          await existe(driver, '.empty-state') || await existe(driver, '.resultados-header'),
          10000);
        const t = await texto(driver, '.empty-state h2');
        if (t) assert.ok(/nenhum/i.test(t), `Texto inesperado: "${t}"`);
      }
      // Volta ao mês atual
      const btnHoje = await driver.findElement(By.css('.fc-today-button'));
      await clicarJS(driver, btnHoje); await driver.sleep(500);
    });

    await teste('CAL-09', 'Botão "Voltar" no empty state deve limpar a seleção', async () => {
      if (!await existe(driver, '.empty-state ion-button')) {
        console.log('\n       ⚠ Empty state não disponível; ignorado'); return;
      }
      const btn = await driver.findElement(By.css('.empty-state ion-button'));
      await rolar(driver, btn);
      await clicarJS(driver, btn); await driver.sleep(500);
      assert.ok(!await existe(driver, '.resultados-header'), 'Header de resultados ainda visível');
    });

    await teste('CAL-10', 'Ao abrir sem seleção deve exibir instrução inicial', async () => {
      await ir(driver, '/tabs/dashboard');
      await clicarAba(driver, 'calendario');
      await driver.wait(until.elementLocated(By.css('.fc')), TIMEOUT);
      await driver.sleep(500);
      if (await existe(driver, '.empty-state.initial')) {
        const t = await texto(driver, '.empty-state.initial h2');
        assert.ok(/selecione/i.test(t), `Texto: "${t}"`);
      } else {
        console.log('\n       ⚠ Estado inicial não visível; ignorado');
      }
    });

    await teste('CAL-11', 'Dias com registros devem ter eventos coloridos no calendário', async () => {
      await driver.sleep(2000);
      const eventos = await driver.findElements(By.css('.fc-event'));
      if (eventos.length === 0) {
        console.log('\n       ⚠ Nenhum evento da API; ignorado'); return;
      }
      assert.ok(await eventos[0].isDisplayed(), 'Evento não visível');
      const bg = await eventos[0].getCssValue('background-color');
      assert.ok(bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent', 'Sem cor de fundo');
    });

    // ══════════════════════════════════════════
    // GRUPO 4 — GRÁFICOS (GRAF)
    // ══════════════════════════════════════════
    grupo('GRUPO 4 — GRÁFICOS');

    await ir(driver, '/tabs/dashboard');
    await clicarAba(driver, 'graficos');
    await visivel(driver, '.custom-header');
    await driver.sleep(2500); // aguarda Chart.js renderizar

    await teste('GRAF-01', 'Header deve exibir "Gráficos e Análises"', async () => {
      const t = await texto(driver, '.custom-header h1');
      assert.ok(t.includes('Gráficos'), `Texto: "${t}"`);
    });

    await teste('GRAF-02', 'Devem existir 3 cards de gráficos com canvas', async () => {
      const cards = await driver.findElements(By.css('.chart-card'));
      assert.strictEqual(cards.length, 3, `Encontrou ${cards.length} cards`);
      for (const c of cards) {
        const cv = await c.findElements(By.css('canvas'));
        assert.strictEqual(cv.length, 1, 'Canvas ausente no card');
      }
    });

    await teste('GRAF-03', 'Primeiro card deve ser de Turbidez com canvas visível', async () => {
      const titulo = await texto(driver, '.chart-card:nth-child(1) ion-card-title');
      assert.ok(/turbidez/i.test(titulo), `Título: "${titulo}"`);
      const cards = await driver.findElements(By.css('.chart-card'));
      const cv = await cards[0].findElement(By.css('canvas'));
      assert.ok(await cv.isDisplayed());
    });

    await teste('GRAF-04', 'Segundo card deve ser de pH com canvas visível', async () => {
      const titulo = await texto(driver, '.chart-card:nth-child(2) ion-card-title');
      assert.ok(/ph/i.test(titulo), `Título: "${titulo}"`);
    });

    await teste('GRAF-05', 'Terceiro card deve ser de Nível da Água com canvas visível', async () => {
      const titulo = await texto(driver, '.chart-card:nth-child(3) ion-card-title');
      assert.ok(/n[íi]vel/i.test(titulo), `Título: "${titulo}"`);
    });

    await teste('GRAF-06', 'Segmento "24h" deve estar selecionado por padrão', async () => {
      const seg = await visivel(driver, 'ion-segment');
      const val = await driver.executeScript('return arguments[0].value;', seg);
      assert.strictEqual(val, '24h', `Valor atual: "${val}"`);
    });

    await teste('GRAF-07', 'Filtro "7 dias" deve re-renderizar gráficos', async () => {
      const btn = await visivel(driver, 'ion-segment-button[value="7d"]');
      await clicarJS(driver, btn); await driver.sleep(1500);
      const seg = await driver.findElement(By.css('ion-segment'));
      const val = await driver.executeScript('return arguments[0].value;', seg);
      assert.strictEqual(val, '7d');
      assert.strictEqual((await driver.findElements(By.css('.chart-card canvas'))).length, 3);
    });

    await teste('GRAF-08', 'Filtro "30 dias" deve re-renderizar gráficos', async () => {
      const btn = await visivel(driver, 'ion-segment-button[value="30d"]');
      await clicarJS(driver, btn); await driver.sleep(1500);
      const seg = await driver.findElement(By.css('ion-segment'));
      const val = await driver.executeScript('return arguments[0].value;', seg);
      assert.strictEqual(val, '30d');
      assert.strictEqual((await driver.findElements(By.css('.chart-card canvas'))).length, 3);
    });

    await teste('GRAF-09', 'Botão "Atualizar" deve recriar os canvas', async () => {
      const btn = await visivel(driver, '.filter-card ion-button');
      await clicarJS(driver, btn); await driver.sleep(1800);
      const canvases = await driver.findElements(By.css('.chart-card canvas'));
      assert.strictEqual(canvases.length, 3, `Encontrou ${canvases.length} canvas(es)`);
    });

    await teste('GRAF-10', 'Seção de estatísticas deve ter 3 cards com labels corretos', async () => {
      const sec = await esperar(driver, '.stats-section');
      await rolar(driver, sec);
      const cards = await driver.findElements(By.css('.stats-grid .stat-card'));
      assert.strictEqual(cards.length, 3, `Encontrou ${cards.length} stat cards`);
      const labels = (await Promise.all(
        cards.map(c => c.findElement(By.css('.stat-label')).then(el => el.getText()))
      )).join(' ').toLowerCase();
      assert.ok(/turbidez/.test(labels), 'Label Turbidez ausente');
      assert.ok(/ph/.test(labels), 'Label pH ausente');
      assert.ok(/n[íi]vel/.test(labels), 'Label Nível ausente');
    });

    await teste('GRAF-11', 'Valores dos cards de estatísticas devem ter unidades (NTU/pH/cm)', async () => {
      const cards = await driver.findElements(By.css('.stats-grid .stat-card'));
      const todos = (await Promise.all(
        cards.map(c => c.findElement(By.css('.stat-value')).then(el => el.getText()))
      )).join(' ');
      assert.ok(/\d/.test(todos), 'Nenhum número encontrado nas estatísticas');
      assert.ok(/NTU|pH|cm/.test(todos), `Nenhuma unidade encontrada: "${todos}"`);
    });

    // ══════════════════════════════════════════
    // GRUPO 5 — API (direto ao backend)
    // ══════════════════════════════════════════
    grupo('GRUPO 5 — INTEGRAÇÃO COM API');

    await teste('API-01', 'GET /api/leituras/:colecao deve retornar status 200 com array', async () => {
      let res;
      try { res = await requisitar(`${BASE_API}/api/leituras/${COLECAO}`); }
      catch (e) { console.log(`\n       ⚠ Servidor indisponível (${e.message}); ignorado`); return; }
      assert.strictEqual(res.status, 200, `Status: ${res.status}`);
      assert.ok(Array.isArray(res.data), 'Resposta não é um array');
      console.log(`\n       ℹ ${res.data.length} registros retornados`);
    });

    await teste('API-02', 'GET /api/historico-dia deve responder com 200 ou 404', async () => {
      const hoje = new Date().toISOString().split('T')[0];
      let res;
      try { res = await requisitar(`${BASE_API}/api/historico-dia/${COLECAO}?data=${hoje}`); }
      catch (e) { console.log(`\n       ⚠ Servidor indisponível; ignorado`); return; }
      assert.ok([200, 404].includes(res.status), `Status inesperado: ${res.status}`);
    });

    await teste('API-03', 'Registros devem conter turbidez, ph, nivel_agua e campo de data', async () => {
      let res;
      try { res = await requisitar(`${BASE_API}/api/leituras/${COLECAO}`); }
      catch (e) { console.log(`\n       ⚠ Servidor indisponível; ignorado`); return; }
      if (!Array.isArray(res.data) || res.data.length === 0) {
        console.log('\n       ⚠ Array vazio; ignorado'); return;
      }
      const r = res.data[0];
      const temMedicao = ['turbidez', 'ph', 'nivel_agua'].some(c => r[c] !== undefined);
      const temData    = ['timestamp', 'data'].some(c => r[c] !== undefined);
      assert.ok(temMedicao, 'Nenhum campo de medição encontrado');
      assert.ok(temData,    'Nenhum campo de data encontrado');
    });

  } finally {
    await driver.quit();
  }

  // ══════════════════════════════════════════
  // RELATÓRIO FINAL
  // ══════════════════════════════════════════
  console.log('\n╔══════════════════════════════════════════════════════════╗');
  console.log('║                    RELATÓRIO FINAL                       ║');
  console.log('╚══════════════════════════════════════════════════════════╝\n');

  const passou  = resultados.filter(r => r.status === 'PASSOU').length;
  const falhou  = resultados.filter(r => r.status === 'FALHOU').length;
  const total   = resultados.length;

  resultados.forEach(r => {
    const icone = r.status === 'PASSOU' ? '✅' : '❌';
    console.log(`  ${icone}  ${r.id.padEnd(9)} ${r.descricao}`);
    if (r.erro) console.log(`             ↳ ${r.erro}`);
  });

  console.log(`\n  Total: ${total}  |  ✅ Passaram: ${passou}  |  ❌ Falharam: ${falhou}`);
  console.log(`  Taxa de sucesso: ${((passou / total) * 100).toFixed(1)}%\n`);

  if (falhou > 0) process.exit(1);
}

main().catch(err => {
  console.error('\n💥 Erro fatal no runner de testes:', err.message);
  if (driver) driver.quit().catch(() => {});
  process.exit(1);
});