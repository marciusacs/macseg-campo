/* Geração do Certificado de Ensaio, Inspeção e Manutenção em Válvula de Segurança
   Desenha o PDF no próprio aparelho com jsPDF (texto selecionável, sem internet). */
(function (root) {
  const GRAY = [217, 217, 217];
  const X0 = 11, X1 = 199, W = X1 - X0, MID = 111;

  function fmt(n) {
    if (n === null || n === undefined || n === '' || isNaN(Number(n))) return '';
    return Number(n).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function fmtRes(n) {
    if (n === null || n === undefined || n === '') return '';
    return String(n).replace('.', ',');
  }
  function dBR(iso) {
    if (!iso) return '';
    const [y, m, d] = String(iso).slice(0, 10).split('-');
    return d && m && y ? `${d}/${m}/${y}` : iso;
  }
  function imgFormat(dataUrl) {
    return /^data:image\/jpe?g/i.test(dataUrl) ? 'JPEG' : 'PNG';
  }

  function build(jsPDF, c, opt) {
    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    doc.setLineWidth(0.25);
    doc.setDrawColor(0);
    let FAM = 'helvetica';
    if (opt.fonts && opt.fonts.regular && opt.fonts.bold) {
      doc.addFileToVFS('LibSans-R.ttf', opt.fonts.regular); doc.addFont('LibSans-R.ttf', 'LibSans', 'normal');
      doc.addFileToVFS('LibSans-B.ttf', opt.fonts.bold); doc.addFont('LibSans-B.ttf', 'LibSans', 'bold');
      FAM = 'LibSans';
    }
    const font = (style, size) => { doc.setFont(FAM, style); doc.setFontSize(size); };
    // reduz a fonte até o texto caber na largura
    const fit = (s, x, y, maxW, size, style = 'normal') => {
      let fs = size; font(style, fs);
      while (fs > 6 && doc.getTextWidth(String(s)) > maxW) { fs -= 0.2; font(style, fs); }
      doc.text(String(s), x, y);
    };
    const txt = (s, x, y, o) => doc.text(String(s ?? ''), x, y, o);

    /* ---------- Cabeçalho ---------- */
    if (opt.logo) {
      const p = doc.getImageProperties(opt.logo);
      const w = 52, h = w * p.height / p.width;
      doc.addImage(opt.logo, imgFormat(opt.logo), X0, 9, w, h);
    }
    font('bold', 10.5);
    txt('CERTIFICADO DE ENSAIO,', 108, 11.5, { align: 'center' });
    txt('INSPEÇÃO E MANUTENÇÃO EM', 108, 16, { align: 'center' });
    txt('VÁLVULA DE SEGURANÇA E/OU ALÍVIO', 108, 20.5, { align: 'center' });
    if (c.cliente.logo) {
      const p = doc.getImageProperties(c.cliente.logo);
      const bw = 24, bh = 18;
      let w = bw, h = w * p.height / p.width;
      if (h > bh) { h = bh; w = h * p.width / p.height; }
      doc.addImage(c.cliente.logo, imgFormat(c.cliente.logo), X1 - w, 5 + (bh - h) / 2, w, h);
    }

    let y = 24.5;
    const top = y;
    // linha do certificado
    font('normal', 9); txt('Certificado:', X0 + 1, y + 4);
    font('bold', 9); txt(c.numero, X0 + 22, y + 4);
    font('normal', 9); txt('TAG:', X0 + 64, y + 4);
    font('bold', 9); txt(c.tag || '-', X0 + 72, y + 4);
    font('normal', 9); txt('Data de emissão do certificado: ' + dBR(c.dataEmissao), X1 - 1, y + 4, { align: 'right' });
    y += 5.5;

    function bar(title, x = X0, w = W) {
      doc.setFillColor(...GRAY);
      doc.rect(x, y, w, 5, 'FD');
      font('bold', 9); txt(title, x + w / 2, y + 3.6, { align: 'center' });
    }
    function hline(yy) { doc.line(X0, yy, X1, yy); }

    /* ---------- Solicitante ---------- */
    bar('Solicitante do serviço'); y += 5;
    font('normal', 9);
    txt('Cliente: ' + (c.cliente.nome || ''), X0 + 1, y + 3.8); y += 4.8;
    const end = doc.splitTextToSize('Endereço: ' + (c.cliente.endereco || ''), W - 2);
    end.forEach(l => { txt(l, X0 + 1, y + 3.8); y += 4.3; });
    y += 0.8;

    /* ---------- Características ---------- */
    bar('Características da válvula de segurança e processo'); y += 5;
    const ni = v => (v === undefined || v === null || String(v).trim() === '') ? 'Não informado' : v;
    const rowsC = [
      ['Fabricante:', ni(c.fabricante), 'Equipamento:', c.equipamento],
      ['Modelo:', ni(c.modelo), 'TAG equip:', c.tagEquip],
      ['Nº de Série:', ni(c.serie), 'Setor:', c.setor],
      ['Dimensões:', null, 'Fluido:', c.fluido],
    ];
    rowsC.forEach(r => {
      font('bold', 9); txt(r[0], X0 + 1, y + 3.7); txt(r[2], X0 + 78, y + 3.7);
      font('normal', 9);
      if (r[1] === null) {
        txt('Entrada: ' + (c.entrada || '-'), X0 + 24, y + 3.7);
        txt('Saída: ' + (c.saida || '-'), X0 + 50, y + 3.7);
      } else txt(doc.splitTextToSize(String(r[1]), 52)[0], X0 + 24, y + 3.7);
      txt(doc.splitTextToSize(String(r[3] || ''), 85)[0], X0 + 101, y + 3.7);
      y += 4.6;
    });
    y += 0.6;

    /* ---------- Padrão ---------- */
    const pd = c.padrao || {};
    bar('Padrão utilizado na bancada de teste'); y += 5;
    font('normal', 9);
    const faixa = (pd.faixaMin !== undefined && pd.faixaMax !== undefined && pd.faixaMax !== '')
      ? `${fmtRes(pd.faixaMin)} - ${fmtRes(pd.faixaMax)} kgf/cm²` : '';
    [
      ['Instrumento: ' + (pd.instrumento || ''), 'Resolução:  ' + fmtRes(pd.resolucao), 'Certificado de Calibração: ' + (pd.certificado || '')],
      ['Fabricante: ' + (pd.fabricante || ''), 'Faixa de Indicação: ' + faixa, 'Validade: ' + dBR(pd.validade)],
      ['Nº de Série: ' + (pd.serie || ''), 'Classe: ' + (pd.classe || ''), ''],
    ].forEach(r => {
      txt(r[0], X0 + 1, y + 3.7); txt(r[1], X0 + 70, y + 3.7); txt(r[2], X0 + 124, y + 3.7);
      y += 4.6;
    });
    y += 0.6;

    /* ---------- Procedimento ---------- */
    bar('Procedimento'); y += 5;
    font('normal', 8.8);
    const proc = doc.splitTextToSize(opt.textoProcedimento, W - 2);
    proc.forEach(l => { txt(l, X0 + 1, y + 3.7); y += 4; });
    y += 1;
    font('bold', 9.5); txt('Etapas do Procedimento:', X0 + 1, y + 3.5); y += 5.5;
    const etapas = opt.etapas;
    font('normal', 8.8);
    const colW = 83;
    for (let i = 0; i < 6; i++) {
      const L = doc.splitTextToSize(etapas[i], colW);
      const R = doc.splitTextToSize(etapas[i + 6], colW);
      const lines = Math.max(L.length, R.length);
      font('normal', 8.8);
      txt(`${i + 1}ª`, X0 + 3, y + 3); L.forEach((l, k) => txt(l, X0 + 9, y + 3 + k * 3.7));
      txt(`${i + 7}ª`, X0 + 97, y + 3); R.forEach((l, k) => txt(l, X0 + 104, y + 3 + k * 3.7));
      y += lines * 3.7 + 0.9;
    }
    y += 0.5;

    /* ---------- Checklist ---------- */
    hline(y);
    bar('Checklist de inspeção externa da Válvula de Segurança (A) - Aprovado, (R) - Reprovado'); y += 6;
    const ck = c.checklist || {};
    const ckRows = [
      [ck.corpo, 'Avaliação externa do corpo, capuz, castelo', ck.obstrucao, 'Sem obstruções no bocal de entrada e descarga da válvula de segurança'],
      [ck.lacre, 'Válvula com lacre intacto da ultima inspeção', ck.pressaoLacre, 'Pressão de abertura igual à indicada no lacre durante teste de recepção.'],
    ];
    ckRows.forEach(r => {
      [[X0 + 1, r[0], r[1], 82], [X0 + 88, r[2], r[3], X1 - (X0 + 96) - 1]].forEach(([x, v, t, mw]) => {
        doc.rect(x, y, 7, 4.2);
        font('bold', 9); txt(v || '', x + 3.5, y + 3.1, { align: 'center' });
        fit(t, x + 8, y + 3.2, mw, 8.8);
      });
      y += 4.6;
    });
    y += 0.8;

    /* ---------- Teste de recepção ---------- */
    hline(y);
    bar('Teste de Recepção'); y += 5;
    font('normal', 9); txt('Pressão de abertura:', X0 + 1, y + 3.8);
    txt(c.recepcao.pressao === '' || c.recepcao.pressao == null ? (c.recepcao.naoAbriu ? 'Não abriu' : '-') : fmt(c.recepcao.pressao), X0 + 42, y + 3.8, { align: 'center' });
    txt('kgf/cm²', X0 + 55, y + 3.8);
    y += 4.8;
    font('bold', 9); txt('Obs.:', X0 + 1, y + 3.8);
    font('normal', 9);
    const ob1 = doc.splitTextToSize(c.recepcao.obs || '', W - 12);
    if (!ob1.length) y += 4.6;
    ob1.forEach(l => { txt(l, X0 + 10, y + 3.8); y += 4.3; });
    y += 1;

    /* ---------- Manutenção / Testes finais ---------- */
    hline(y);
    doc.setFillColor(...GRAY);
    doc.rect(X0, y, W, 5, 'FD');
    font('bold', 9);
    txt('Manutenção interna (quando realizada)', X0 + 47, y + 3.6, { align: 'center' });
    txt('Testes finais e ensaio de vedação', X0 + 142, y + 3.6, { align: 'center' });
    y += 7;
    const m = c.manutencao || {};
    const mItens = [
      [m.corpo, 'Manutenção/limpeza do corpo, castelo e capuz'],
      [m.bocal, 'Lapidação do bocal e do disco/troca de reparo vedação'],
      [m.mola, 'Avaliação dimensional e limpeza da mola'],
      [m.guias, 'Avaliação e limpeza dos suportes e guias do disco'],
      [m.haste, 'Avaliação e limpeza da haste, parafusos, porcas e plugs'],
    ];
    const ty = y, rh = 4.6;
    mItens.forEach((r, i) => {
      const yy = ty + i * rh;
      doc.rect(X0 + 1, yy, 7, rh);
      font('bold', 9); txt(r[0] ? 'X' : '', X0 + 4.5, yy + 3.4, { align: 'center' });
      font('normal', 8.8); txt(r[1], X0 + 9, yy + 3.4);
    });
    // tabela de testes
    const tx = 105, c1 = 135, c2 = 152, c3 = 167.7, c4 = 183.3, tR = 198;
    font('normal', 8.6);
    // linha 1-3 (cabeçalho + valores)
    doc.rect(tx, ty, c1 - tx, rh * 2); doc.rect(c1, ty, c2 - c1, rh * 3);
    doc.rect(c2, ty, tR - c2, rh); doc.rect(c2, ty + rh, c3 - c2, rh); doc.rect(c3, ty + rh, c4 - c3, rh); doc.rect(c4, ty + rh, tR - c4, rh);
    txt('Pressão de ajuste', (tx + c1) / 2, ty + 3.4, { align: 'center' });
    txt('(kgf/cm²)', (tx + c1) / 2, ty + rh + 3.4, { align: 'center' });
    txt('Ensaio', (c1 + c2) / 2, ty + 3.4, { align: 'center' });
    txt('Final', (c1 + c2) / 2, ty + rh + 3.4, { align: 'center' });
    txt('(kgf/cm²)', (c1 + c2) / 2, ty + 2 * rh + 3.4, { align: 'center' });
    txt('Leitura no Padrão de Referência', (c2 + tR) / 2, ty + 3.4, { align: 'center' });
    txt('1º Teste', (c2 + c3) / 2, ty + rh + 3.4, { align: 'center' });
    txt('2º Teste', (c3 + c4) / 2, ty + rh + 3.4, { align: 'center' });
    txt('3º Teste', (c4 + tR) / 2, ty + rh + 3.4, { align: 'center' });
    doc.setFillColor(255, 255, 0); doc.rect(tx, ty + 2 * rh, c1 - tx, rh, 'FD');
    font('bold', 9); txt(fmt(c.ajuste), (tx + c1) / 2, ty + 2 * rh + 3.4, { align: 'center' });
    font('normal', 9);
    const L = c.leituras || [];
    [[c2, c3], [c3, c4], [c4, tR]].forEach(([a, b], i) => {
      doc.rect(a, ty + 2 * rh, b - a, rh);
      txt(fmt(L[i]), (a + b) / 2, ty + 2 * rh + 3.4, { align: 'center' });
    });
    doc.rect(tx, ty + 3 * rh, c2 - tx, rh); doc.rect(c2, ty + 3 * rh, tR - c2, rh);
    txt('Pressão do teste de vedação', tx + 1, ty + 3 * rh + 3.4);
    font('bold', 9); txt(fmt(c.vedacao) + ' kgf/cm²', (c2 + tR) / 2, ty + 3 * rh + 3.4, { align: 'center' });
    doc.rect(tx, ty + 4 * rh, c2 - tx, rh);
    txt('APROVADA?', (tx + c2) / 2, ty + 4 * rh + 3.4, { align: 'center' });
    if (c.aprovada === 'SIM') doc.setFillColor(0, 230, 0); else doc.setFillColor(255, 80, 80);
    doc.rect(c2, ty + 4 * rh, tR - c2, rh, 'FD');
    txt(c.aprovada || '', (c2 + tR) / 2, ty + 4 * rh + 3.4, { align: 'center' });
    y = ty + 5 * rh + 1.5;
    font('bold', 9); txt('Observação:', X0 + 1, y + 3.6);
    font('normal', 9);
    const ob2 = doc.splitTextToSize(c.observacao && c.observacao.trim() ? c.observacao : 'Não há.', W - 25);
    ob2.forEach((l, i) => txt(l, X0 + 23, y + 3.6 + i * 4.2));
    y += Math.max(1, ob2.length) * 4.2 + 2.5;

    /* ---------- Informações / Responsabilidade ---------- */
    const bottom = 286;
    hline(y);
    doc.setFillColor(...GRAY);
    doc.rect(X0, y, MID - X0, 5, 'FD'); doc.rect(MID, y, X1 - MID, 5, 'FD');
    font('bold', 9.5);
    txt('Informações e recomendações', (X0 + MID) / 2, y + 3.7, { align: 'center' });
    txt('Responsabilidade Técnica', (MID + X1) / 2, y + 3.7, { align: 'center' });
    y += 5;
    doc.line(MID, y, MID, bottom);
    let ly = y + 3.6;
    font('normal', 8.6);
    opt.recomendacoes.forEach((p, i) => {
      const ls = doc.splitTextToSize(`${i + 1}) ${p}`, MID - X0 - 2);
      ls.forEach(l => { txt(l, X0 + 1, ly); ly += 3.7; });
      ly += 2;
    });
    font('bold', 9); txt('Data da calibração:', X0 + 1, bottom - 5.2); txt('Próxima calibração:', X0 + 1, bottom - 1.2);
    font('normal', 9); txt(dBR(c.dataCalibracao), X0 + 34, bottom - 5.2); txt(dBR(c.proximaCalibracao), X0 + 34, bottom - 1.2);
    if (c.art) {
      font('normal', 9); txt('ART:', MID + 1, y + 3.8);
      font('bold', 9); txt(c.art, MID + 9.5, y + 3.8);
    }
    const cx = (MID + X1) / 2;
    if (opt.assinatura) {
      const p = doc.getImageProperties(opt.assinatura);
      let w = 50, h = w * p.height / p.width; if (h > 22) { h = 22; w = h * p.width / p.height; }
      doc.addImage(opt.assinatura, imgFormat(opt.assinatura), cx - w / 2, bottom - 14 - h, w, h);
    }
    doc.line(cx - 35, bottom - 13, cx + 35, bottom - 13);
    font('normal', 9);
    txt(opt.resp.nome, cx, bottom - 9.4, { align: 'center' });
    txt(opt.resp.cargo, cx, bottom - 5.4, { align: 'center' });
    txt('RNP CREA: ' + opt.resp.crea, cx, bottom - 1.4, { align: 'center' });

    doc.rect(X0, top, W, bottom + 1 - top);
    font('normal', 7); doc.setTextColor(90);
    txt(`${c.numero}  |  Página 1 de 1`, X1, bottom + 4.5, { align: 'right' });
    txt(opt.rodape || '', X0, bottom + 4.5);
    doc.setTextColor(0);
    doc.setProperties({ title: `${c.numero} - ${c.tag || ''}`, author: opt.resp.nome, subject: 'Certificado de Ensaio, Inspeção e Manutenção em Válvula de Segurança', creator: 'MACSEG Campo' });
    return doc;
  }

  root.CertPDF = { build, fmt, dBR };
})(typeof window !== 'undefined' ? window : globalThis);
