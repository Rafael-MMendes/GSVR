import jsPDF from 'jspdf';
import QRCode from 'qrcode';

const TURNOS_PADRAO = [
  '07:00 ÀS 13:00',
  '13:00 ÀS 19:00',
  '19:00 ÀS 01:00',
  '01:00 ÀS 07:00'
];

const MESES_PT = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'
];

function formatarDataPorExtenso(isoString) {
  const dt = isoString ? new Date(isoString) : new Date();
  const dia = String(dt.getDate()).padStart(2, '0');
  const mes = MESES_PT[dt.getMonth()] || '';
  const ano = dt.getFullYear();
  return `${dia} de ${mes} de ${ano}`;
}

function formatarDataHoraPtBr(isoString) {
  if (!isoString) return '';
  const dt = new Date(isoString);
  const dia = String(dt.getDate()).padStart(2, '0');
  const mes = String(dt.getMonth() + 1).padStart(2, '0');
  const ano = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const mm = String(dt.getMinutes()).padStart(2, '0');
  const ss = String(dt.getSeconds()).padStart(2, '0');
  return `${dia}/${mes}/${ano} às ${hh}:${mm}:${ss}`;
}

async function carregarImagemBase64(url) {
  try {
    const resp = await fetch(url);
    if (!resp.ok) return null;
    const blob = await resp.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function gerarDiasDoCiclo(dataInicio, dataFim) {
  if (!dataInicio || !dataFim) return [];
  const dias = [];
  const atual = new Date(`${String(dataInicio).slice(0, 10)}T12:00:00`);
  const fim = new Date(`${String(dataFim).slice(0, 10)}T12:00:00`);
  while (atual <= fim && dias.length < 35) {
    const y = atual.getFullYear();
    const m = String(atual.getMonth() + 1).padStart(2, '0');
    const d = String(atual.getDate()).padStart(2, '0');
    dias.push({ iso: `${y}-${m}-${d}`, dia: d });
    atual.setDate(atual.getDate() + 1);
  }
  return dias;
}

/**
 * Gera e faz download do PDF oficial do Requerimento Digital Assinado (padrão SSP/PMAL/9º BPM).
 */
export async function exportarPdfRequerimentoAssinado(assinatura) {
  if (!assinatura) throw new Error('Dados da assinatura eletrônica não encontrados.');

  const snap = typeof assinatura.snapshot_documento === 'string'
    ? JSON.parse(assinatura.snapshot_documento)
    : (assinatura.snapshot_documento || {});

  const inst = snap.institucional || {};
  const mil = snap.militar || {};
  const ciclo = snap.ciclo || {};
  const grade = Array.isArray(snap.grade) ? snap.grade : [];
  const numeroReq = assinatura.numero_requerimento || snap.numero_requerimento || 'S/N';
  const concorreMotorista = Boolean(snap.concorre_motorista);
  const isExclusao = (assinatura.tipo_requerimento || snap.tipo_requerimento) === 'EXCLUSAO';
  const motivoDesistencia = assinatura.motivo_desistencia || snap.motivo_desistencia || '';

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = pdf.internal.pageSize.getWidth();
  const margem = 14;
  const larguraUtil = pageW - margem * 2;
  let y = 12;

  // 1. Brasão do Estado de Alagoas
  const brasaoBase64 = await carregarImagemBase64('/brasao_alagoas.png');
  if (brasaoBase64) {
    pdf.addImage(brasaoBase64, 'PNG', (pageW - 22) / 2, y, 22, 24);
    y += 26;
  }

  // 2. Cabeçalho Institucional
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.setTextColor(15, 23, 42);
  const linhasCabecalho = [
    'SECRETARIA DE ESTADO DA SEGURANÇA PÚBLICA',
    'POLÍCIA MILITAR DE ALAGOAS',
    inst.comando_regional || 'COMANDO DE POLICIAMENTO DA REGIÃO SERTÃO',
    inst.opm_nome || '9º BATALHÃO DE POLÍCIA MILITAR'
  ];
  for (const linha of linhasCabecalho) {
    pdf.text(linha, pageW / 2, y, { align: 'center' });
    y += 4.3;
  }

  y += 3;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.text(`Req. nº ${numeroReq}`, margem, y);
  pdf.text(
    `Quartel em ${inst.cidade_quartel || 'Delmiro Gouveia'}, ${formatarDataPorExtenso(assinatura.assinado_em)}.`,
    pageW - margem,
    y,
    { align: 'right' }
  );

  // 3. Destinatário (Comandante do Batalhão)
  y += 7;
  pdf.text('Ao Ilmo.(a) Sr.(a)', margem, y);
  y += 4.5;
  pdf.setFont('helvetica', 'bold');
  pdf.text(`${inst.comandante_nome || 'COMANDANTE DO 9º BPM'} - ${inst.comandante_posto_quadro || 'Ten Cel QOEM'}`, margem, y);
  y += 4.5;
  pdf.setFont('helvetica', 'normal');
  pdf.text(inst.comandante_cargo || 'Comandante do 9º BPM', margem, y);

  // 4. Assunto e Referência Legal
  y += 7;
  pdf.setFont('helvetica', 'bold');
  pdf.text('Assunto:', margem, y);
  pdf.setFont('helvetica', 'normal');
  pdf.text(snap.assunto || 'Inclusão em Escala de Serviço Voluntário Remunerado', margem + 15, y);

  y += 5;
  const refLinhas = pdf.splitTextToSize(
    `Referência: ${snap.referencia_legal || 'Art. 5, inc I da Lei nº 7.581 de 7 de fevereiro de 2014 alterada pela Lei nº 7.952 de 12 de dezembro de 2017 e Art. 3º, §1º do Decreto Estadual nº 35.142 de 15 de agosto de 2014.'}`,
    larguraUtil
  );
  pdf.text(refLinhas, margem, y);
  y += refLinhas.length * 4.2 + 3;

  // 5. Corpo do Requerimento
  pdf.text('Senhor Comandante,', margem, y);
  y += 5;
  const corpoTexto = isExclusao
    ? `Eu, ${mil.nome_completo || mil.nome_guerra || 'MILITAR'} - ${mil.posto_graduacao || ''}, ` +
    `portador do CPF: ${mil.cpf || '-'}, MAT. ${mil.matricula || '-'}, N.ORD. ${mil.numero_ordem || '-'}, ` +
    `pertencente ao ${mil.opm || '9º BPM'}, venho mui respeitosamente requerer a V.S.ª a minha EXCLUSÃO DE DISPONIBILIDADE ` +
    `para concorrer às escalas do Serviço Voluntário Remunerado (SVR) no mês ${ciclo.nome_ciclo || ''}, manifestando formalmente ` +
    `a desistência nos dias e horários assinalados com "D" na grade abaixo:`
    : `Eu, ${mil.nome_completo || mil.nome_guerra || 'MILITAR'} - ${mil.posto_graduacao || ''}, ` +
    `portador do CPF: ${mil.cpf || '-'}, MAT. ${mil.matricula || '-'}, N.ORD. ${mil.numero_ordem || '-'}, ` +
    `pertencente ao ${mil.opm || '9º BPM'}, venho mui respeitosamente requerer a V.S.ª, baseado nos termos da ` +
    `legislação em referência, a minha inclusão na relação de militares voluntários para concorrer às escalas do ` +
    `Serviço Voluntário Remunerado (SVR) para o mês ${ciclo.nome_ciclo || ''} estando disponível nos dias e horários abaixo relacionados:`;
  const corpoLinhas = pdf.splitTextToSize(corpoTexto, larguraUtil);
  pdf.text(corpoLinhas, margem, y);
  y += corpoLinhas.length * 4.2 + 4;

  // 6. Título da Grade
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.setTextColor(13, 56, 120);
  pdf.text('SVR - FORÇA TAREFA', pageW / 2, y, { align: 'center' });
  y += 4.5;
  pdf.setTextColor(15, 23, 42);
  pdf.setFontSize(8.5);
  pdf.text(
    `Disponibilidade para o Serviço Voluntário Remunerado — Ciclo ${ciclo.nome_ciclo || ''} | Motorista: ${concorreMotorista ? 'SIM' : 'NÃO'}`,
    pageW / 2,
    y,
    { align: 'center' }
  );
  y += 4;

  // 7. Grade de Disponibilidade compacta
  const diasCiclo = gerarDiasDoCiclo(ciclo.data_inicio, ciclo.data_fim);
  const mapaGrade = new Map();
  for (const item of grade) {
    mapaGrade.set(`${String(item.dia_mes).slice(0, 10)}|${item.horario_turno}`, item.tipo);
  }

  const colTurnoW = 24;
  const colMotW = 10;
  const numDias = Math.max(diasCiclo.length, 1);
  const colDiaW = (larguraUtil - colTurnoW - colMotW) / numDias;
  const rowH = 5.5;

  // Cabeçalho da grade
  pdf.setFillColor(226, 232, 240);
  pdf.setDrawColor(148, 163, 184);
  pdf.rect(margem, y, larguraUtil, rowH, 'FD');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(6.2);
  pdf.text('HORÁRIO', margem + colTurnoW / 2, y + 3.8, { align: 'center' });
  pdf.text('MOT.', margem + colTurnoW + colMotW / 2, y + 3.8, { align: 'center' });
  diasCiclo.forEach((d, idx) => {
    const x = margem + colTurnoW + colMotW + idx * colDiaW;
    pdf.line(x, y, x, y + rowH);
    pdf.text(d.dia, x + colDiaW / 2, y + 3.8, { align: 'center' });
  });
  y += rowH;

  // Linhas de turno
  TURNOS_PADRAO.forEach((turno) => {
    pdf.setFillColor(255, 255, 255);
    pdf.rect(margem, y, larguraUtil, rowH, 'D');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(6);
    pdf.setTextColor(15, 23, 42);
    pdf.text(turno, margem + colTurnoW / 2, y + 3.7, { align: 'center' });

    const xMot = margem + colTurnoW;
    pdf.line(xMot, y, xMot, y + rowH);
    pdf.text(concorreMotorista ? 'X' : '-', xMot + colMotW / 2, y + 3.7, { align: 'center' });

    diasCiclo.forEach((d, idx) => {
      const x = margem + colTurnoW + colMotW + idx * colDiaW;
      const val = mapaGrade.get(`${d.iso}|${turno}`);
      if (val === 'D') {
        pdf.setFillColor(254, 226, 226);
        pdf.rect(x, y, colDiaW, rowH, 'F');
      } else if (val === 'X') {
        pdf.setFillColor(209, 250, 229);
        pdf.rect(x, y, colDiaW, rowH, 'F');
      } else if (val === 'S') {
        pdf.setFillColor(255, 237, 213);
        pdf.rect(x, y, colDiaW, rowH, 'F');
      }
      pdf.line(x, y, x, y + rowH);
      if (val) {
        pdf.setFont('helvetica', 'bold');
        if (val === 'D') pdf.setTextColor(185, 28, 28);
        else if (val === 'S') pdf.setTextColor(194, 65, 12);
        else pdf.setTextColor(6, 95, 70);
        pdf.text(val, x + colDiaW / 2, y + 3.8, { align: 'center' });
      }
    });
    y += rowH;
  });

  // 8. Notas abaixo da grade (ou Motivo da Desistência em caso de Exclusão)
  y += 4;
  if (isExclusao && motivoDesistencia) {
    pdf.setFillColor(254, 242, 242);
    pdf.setDrawColor(252, 165, 165);
    const motivoLinhas = pdf.splitTextToSize(`Motivo da Desistência: ${motivoDesistencia}`, larguraUtil - 6);
    const boxH = motivoLinhas.length * 4.2 + 5;
    pdf.rect(margem, y, larguraUtil, boxH, 'FD');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8.5);
    pdf.setTextColor(153, 27, 27);
    pdf.text(motivoLinhas, margem + 3, y + 4.5);
    y += boxH + 3;
  }

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(30, 41, 59);
  const notas = isExclusao
    ? [
      '* Os dias e horários marcados com a letra D (vermelho) indicam desistência formal da disponibilidade anteriormente registrada.',
      '* A exclusão de disponibilidade aplica-se exclusivamente a datas futuras nas quais o militar não se encontre escalado.'
    ]
    : [
      '* Marcar acima com um X os horários em que há disponibilidade para ser escalado no Serviço Voluntário Remunerado e S para os dias e horários em que estiver de serviço.',
      '* O serviço terá duração nos dias em que o militar for escalado de 6 (seis) horas contínuas.'
    ];
  for (const nota of notas) {
    const linhasNota = pdf.splitTextToSize(nota, larguraUtil);
    pdf.text(linhasNota, margem, y);
    y += linhasNota.length * 3.8 + 1;
  }

  // 9. Declaração Legal (Lei Estadual nº 7.581/2014)
  y += 3;
  pdf.setFontSize(8.5);
  const declLinhas = pdf.splitTextToSize(
    snap.declaracao_legal ||
    'Em atendimento ao que prescreve os incisos II, III, IV e VI, do Art. 5º da Lei Estadual nº 7.581, de 07 de fevereiro de 2014, declaro estar apto para o serviço operacional, não estar agregado, em gozo de qualquer tipo de licença ou férias, nem cumprindo punição disciplinar e trabalhei efetivamente 30 (trinta) horas semanais, no mínimo, tendo total assiduidade nas minhas atividades administrativas e operacionais nos 30 (trinta) dias anteriores à data do serviço pretendido.',
    larguraUtil
  );
  pdf.text(declLinhas, margem, y);
  y += declLinhas.length * 4 + 5;

  // 10. Assinatura do Requerente
  pdf.setFont('helvetica', 'normal');
  pdf.text('Respeitosamente,', margem, y);
  y += 6;
  pdf.setFont('helvetica', 'bold');
  pdf.text(`${mil.nome_completo || mil.nome_guerra || ''} - ${mil.posto_graduacao || ''}`, pageW / 2, y, { align: 'center' });
  y += 4;
  pdf.setFont('helvetica', 'normal');
  pdf.text(`CPF: ${mil.cpf || '-'} - MAT. ${mil.matricula || '-'}`, pageW / 2, y, { align: 'center' });
  y += 4;
  pdf.text('Requerente', pageW / 2, y, { align: 'center' });

  // 11. Quadro de Assinatura Eletrônica e Autenticidade Jurídica
  y += 6;
  if (y > 240) {
    pdf.addPage();
    y = 20;
  }
  // Quadro de Assinatura Eletrônica (Layout 2x2 institucional estilo SISDOC aprimorado)
  const urlBase = `${window.location.origin}/?verificar_req=${encodeURIComponent(assinatura.codigo_identificador || '')}&v=${encodeURIComponent(assinatura.codigo_verificador || '')}&crc=${encodeURIComponent(assinatura.codigo_crc || '')}`;
  let qrDataUrl = null;
  try {
    qrDataUrl = await QRCode.toDataURL(urlBase, { width: 140, margin: 1 });
  } catch {
    qrDataUrl = null;
  }

  const colEsqW = 30;
  const row1H = 16;
  const row2H = 26;
  const boxH = row1H + row2H;

  pdf.setDrawColor(51, 65, 85);
  pdf.setLineWidth(0.35);
  pdf.setFillColor(255, 255, 255);
  pdf.rect(margem, y, larguraUtil, boxH, 'FD');

  // Divisórias 2x2
  pdf.line(margem + colEsqW, y, margem + colEsqW, y + boxH);
  pdf.line(margem, y + row1H, margem + larguraUtil, y + row1H);

  // Célula Superior Esquerda: Selo "Assinado Eletronicamente"
  pdf.setFillColor(241, 245, 249);
  pdf.rect(margem + 1.5, y + 1.5, colEsqW - 3, row1H - 3, 'FD');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7);
  pdf.setTextColor(13, 56, 120);
  pdf.text('ASSINADO', margem + colEsqW / 2, y + 6.5, { align: 'center' });
  pdf.text('ELETRONICAMENTE', margem + colEsqW / 2, y + 10.5, { align: 'center' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(5.5);
  pdf.setTextColor(71, 85, 105);
  pdf.text('GSVR • PMAL', margem + colEsqW / 2, y + 13.5, { align: 'center' });

  // Célula Superior Direita: Dados do Signatário
  const xDir = margem + colEsqW + 3;
  const wDir = larguraUtil - colEsqW - 6;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(15, 23, 42);
  const nomeAssinante = `${mil.nome_completo || mil.nome_guerra || ''} - ${mil.posto_graduacao || ''}`.trim();
  pdf.text('Documento assinado eletronicamente por ', xDir, y + 5.5);
  pdf.setFont('helvetica', 'bold');
  pdf.text(nomeAssinante, xDir + 55.5, y + 5.5);
  pdf.text(`CPF: ${mil.cpf || '-'}   |   RGPM / Matrícula: ${mil.rgpm || mil.matricula || '-'}`, margem + colEsqW + wDir / 2 + 3, y + 10, { align: 'center' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.setTextColor(71, 85, 105);
  pdf.text(`Data/Hora: ${formatarDataHoraPtBr(assinatura.assinado_em)}   •   Req. nº ${numeroReq} (v${assinatura.versao || 1})`, margem + colEsqW + wDir / 2 + 3, y + 14, { align: 'center' });

  // Célula Inferior Esquerda: QR Code
  if (qrDataUrl) {
    const qrSize = 22;
    pdf.addImage(qrDataUrl, 'PNG', margem + (colEsqW - qrSize) / 2, y + row1H + (row2H - qrSize) / 2, qrSize, qrSize);
  }

  // Célula Inferior Direita: Conferência de Autenticidade
  const yInf = y + row1H + 5.5;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.setTextColor(30, 41, 59);
  pdf.text('A autenticidade do documento pode ser conferida no site de origem disponível em:', margem + colEsqW + wDir / 2 + 3, yInf, { align: 'center' });

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(7.2);
  pdf.setTextColor(13, 56, 120);
  const urlCurta = `${window.location.origin}/?verificar_req=${assinatura.codigo_identificador || ''}`;
  pdf.text(urlCurta, margem + colEsqW + wDir / 2 + 3, yInf + 4.5, { align: 'center' });

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.5);
  pdf.setTextColor(30, 41, 59);
  pdf.text(
    `Informando o código identificador ${assinatura.codigo_identificador || '-'}, código validador ${assinatura.codigo_verificador || '-'} e CRC ${assinatura.codigo_crc || '-'}.`,
    margem + colEsqW + wDir / 2 + 3,
    yInf + 9.5,
    { align: 'center', maxWidth: wDir }
  );

  pdf.setFontSize(6.2);
  pdf.setTextColor(100, 116, 139);
  pdf.text(`Hash SHA-256: ${assinatura.hash_sha256 || '-'}`, margem + colEsqW + wDir / 2 + 3, yInf + 17.5, { align: 'center', maxWidth: wDir });

  const nomeArquivo = `Requerimento_${String(numeroReq).replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`;
  pdf.save(nomeArquivo);
}
