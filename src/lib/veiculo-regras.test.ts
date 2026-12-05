import { describe, expect, test } from "bun:test";
import {
  avisosDoVeiculo,
  calcularConsumo,
  calcularPlano,
  compararOrcamentos,
  custosDoVeiculo,
  diasEntre,
  kmAtualDoVeiculo,
  linhaDoTempo,
  planoDoVeiculo,
  resumoAbastecimentoMes,
  somarMeses,
  vencimentosDoVeiculo,
  type EventoRegra,
  type OrcamentoRegra,
} from "@/lib/veiculo-regras";

const HOJE = "2026-12-05";

function ev(parcial: Partial<EventoRegra> & { id: string; tipo: string; data: string }): EventoRegra {
  return { km: null, custo: null, ...parcial };
}

describe("datas", () => {
  test("diasEntre e somarMeses", () => {
    expect(diasEntre("2026-12-05", "2026-12-15")).toBe(10);
    expect(diasEntre("2026-12-05", "2026-12-01")).toBe(-4);
    expect(somarMeses("2026-01-31", 1)).toBe("2026-02-28");
    expect(somarMeses("2026-11-10", 3)).toBe("2027-02-10");
    expect(somarMeses("2026-03-15", -12)).toBe("2025-03-15");
  });
});

describe("plano de manutenção", () => {
  const plano = planoDoVeiculo("carro", []);

  test("sem evento, o item fica sem registro", () => {
    const linhas = calcularPlano(plano, [], 50000, HOJE);
    expect(linhas.every((l) => l.situacao === "sem_dados")).toBe(true);
  });

  test("vale o que vier primeiro: km vence antes do tempo", () => {
    const eventos = [ev({ id: "1", tipo: "troca_oleo", data: "2026-09-01", km: 40000 })];
    const oleo = calcularPlano(plano, eventos, 50200, HOJE).find((l) => l.item.chave === "oleo")!;
    expect(oleo.proximoKm).toBe(50000);
    expect(oleo.proximaData).toBe("2027-09-01");
    expect(oleo.kmRestantes).toBe(-200);
    expect(oleo.situacao).toBe("vencida");
  });

  test("tempo vence antes do km", () => {
    const eventos = [ev({ id: "1", tipo: "troca_oleo", data: "2025-12-20", km: 40000 })];
    const oleo = calcularPlano(plano, eventos, 43000, HOJE).find((l) => l.item.chave === "oleo")!;
    expect(oleo.diasRestantes).toBe(15);
    expect(oleo.situacao).toBe("perto");
  });

  test("usa o último evento e respeita intervalo salvo", () => {
    const salvo = planoDoVeiculo("carro", [{ item: "oleo", intervalo_km: 5000, intervalo_meses: 6, ativo: true }]);
    const eventos = [
      ev({ id: "1", tipo: "troca_oleo", data: "2026-01-10", km: 30000 }),
      ev({ id: "2", tipo: "troca_oleo", data: "2026-10-10", km: 40000 }),
    ];
    const oleo = calcularPlano(salvo, eventos, 41000, HOJE).find((l) => l.item.chave === "oleo")!;
    expect(oleo.proximoKm).toBe(45000);
    expect(oleo.proximaData).toBe("2027-04-10");
    expect(oleo.situacao).toBe("em_dia");
  });

  test("item desligado some; moto tem intervalos próprios", () => {
    const moto = planoDoVeiculo("moto", [{ item: "revisao", intervalo_km: null, intervalo_meses: null, ativo: false }]);
    expect(moto.find((i) => i.chave === "oleo")!.intervaloKm).toBe(4000);
    const linhas = calcularPlano(moto, [], null, HOJE);
    expect(linhas.some((l) => l.item.chave === "revisao")).toBe(false);
    expect(linhas.some((l) => l.item.chave === "alinhamento")).toBe(false);
  });

  test("km atual considera o maior km dos eventos", () => {
    expect(kmAtualDoVeiculo(1000, [ev({ id: "1", tipo: "abastecimento", data: HOJE, km: 1500 })])).toBe(1500);
    expect(kmAtualDoVeiculo(null, [])).toBeNull();
  });
});

describe("abastecimento", () => {
  const cheio = (id: string, data: string, km: number, litros: number, custo: number, tanque = true) =>
    ev({ id, tipo: "abastecimento", data, km, litros, custo, tanque_cheio: tanque });

  test("consumo entre tanques cheios soma os parciais do meio", () => {
    const r = calcularConsumo([
      cheio("1", "2026-11-01", 10000, 40, 240),
      cheio("2", "2026-11-10", 10250, 15, 90, false),
      cheio("3", "2026-11-20", 10500, 25, 150),
    ]);
    expect(r.trechos).toHaveLength(1);
    expect(r.trechos[0]!.distancia).toBe(500);
    expect(r.trechos[0]!.litros).toBe(40);
    expect(r.kmPorLitro).toBe(12.5);
    expect(r.custoPorKm).toBeCloseTo(0.48, 5);
  });

  test("um só tanque cheio não fecha trecho", () => {
    expect(calcularConsumo([cheio("1", "2026-11-01", 10000, 40, 240)]).kmPorLitro).toBeNull();
  });

  test("abastecimento sem km quebra a sequência", () => {
    const r = calcularConsumo([
      cheio("1", "2026-11-01", 10000, 40, 240),
      ev({ id: "2", tipo: "abastecimento", data: "2026-11-05", litros: 20, custo: 120, tanque_cheio: false }),
      cheio("3", "2026-11-20", 10500, 25, 150),
      cheio("4", "2026-11-28", 10800, 30, 180),
    ]);
    expect(r.trechos).toHaveLength(1);
    expect(r.trechos[0]!.eventoId).toBe("4");
    expect(r.kmPorLitro).toBe(10);
  });

  test("resumo do mês", () => {
    const r = resumoAbastecimentoMes(
      [cheio("1", "2026-11-28", 10000, 40, 240), cheio("2", "2026-12-02", 10480, 40, 260)],
      "2026-12",
    );
    expect(r.quantidade).toBe(1);
    expect(r.custo).toBe(260);
    expect(r.precoMedioLitro).toBe(6.5);
    expect(r.kmPorLitro).toBe(12);
  });
});

describe("custos", () => {
  test("por mês, por tipo e por km", () => {
    const r = custosDoVeiculo([
      ev({ id: "1", tipo: "abastecimento", data: "2026-11-02", km: 10000, custo: 200 }),
      ev({ id: "2", tipo: "troca_oleo", data: "2026-11-15", km: 10500, custo: 300 }),
      ev({ id: "3", tipo: "ipva", data: "2026-12-01", custo: 1000 }),
      ev({ id: "4", tipo: "multa", data: "2026-12-03", km: 11000, custo: 500 }),
    ]);
    expect(r.total).toBe(2000);
    expect(r.porCategoria.combustivel).toBe(200);
    expect(r.porCategoria.manutencao).toBe(300);
    expect(r.porCategoria.seguro_impostos).toBe(1000);
    expect(r.porCategoria.outros).toBe(500);
    expect(r.porMes.map((m) => m.mes)).toEqual(["2026-12", "2026-11"]);
    expect(r.kmRodados).toBe(1000);
    expect(r.custoPorKm).toBe(2);
  });
});

describe("vencimentos, orçamentos, linha do tempo e avisos", () => {
  const orc = (id: string, valor: number, extra: Partial<OrcamentoRegra> = {}): OrcamentoRegra => ({
    id,
    veiculo_id: "v1",
    tipo: "freios",
    fornecedor: `Oficina ${id}`,
    valor,
    data: "2026-12-01",
    validade: null,
    descricao: null,
    status: "pendente",
    evento_id: null,
    ...extra,
  });

  test("vencimentos com situação e dias", () => {
    const v = vencimentosDoVeiculo(
      { data_vencimento_ipva: "2026-12-15", data_vencimento_licenciamento: "2026-11-30", data_vencimento_seguro: "2027-06-01" },
      HOJE,
    );
    expect(v.map((x) => x.situacao)).toEqual(["perto", "vencida", "em_dia"]);
    expect(v[0]!.dias).toBe(10);
    expect(v[1]!.texto).toBe("Venceu há 5 dias");
  });

  test("comparação ordena pelo menor e ignora os já decididos", () => {
    const grupos = compararOrcamentos([orc("a", 900), orc("b", 650), orc("c", 700, { status: "recusado" })], HOJE);
    expect(grupos).toHaveLength(1);
    expect(grupos[0]!.itens.map((i) => i.orcamento.id)).toEqual(["b", "a"]);
    expect(grupos[0]!.economia).toBe(250);
    expect(grupos[0]!.itens[1]!.diferenca).toBe(250);
  });

  test("linha do tempo junta tudo e filtra", () => {
    const eventos = [
      ev({ id: "1", tipo: "abastecimento", data: "2026-12-02", litros: 40, tanque_cheio: true }),
      ev({ id: "2", tipo: "freios", data: "2026-11-20" }),
    ];
    const docs = [
      { id: "d1", nome: "CRLV.pdf", created_at: "2026-12-03T10:00:00Z" },
      { id: "d2", nome: "nota.pdf", evento_id: "2", created_at: "2026-11-20T10:00:00Z" },
    ];
    const tudo = linhaDoTempo(eventos, [orc("a", 900)], docs);
    expect(tudo.map((i) => i.chave)).toEqual(["documento:d1", "evento:1", "orcamento:a", "evento:2"]);
    expect(linhaDoTempo(eventos, [orc("a", 900)], docs, "manutencao").map((i) => i.id)).toEqual(["2"]);
  });

  test("avisos: manutenção vencida, IPVA perto e multa com prazo", () => {
    const eventos = [
      ev({ id: "1", tipo: "troca_oleo", data: "2025-11-01", km: 30000 }),
      ev({ id: "2", tipo: "multa", data: "2026-11-25", custo: 195, pontos: 5, data_prazo: "2026-12-10" }),
    ];
    const situacoes = calcularPlano(planoDoVeiculo("carro", []), eventos, 35000, HOJE);
    const avisos = avisosDoVeiculo({ id: "v1", data_vencimento_ipva: "2026-12-25" }, situacoes, eventos, [], HOJE);
    expect(avisos.map((a) => a.tipo).sort()).toEqual(["veiculo_ipva", "veiculo_manutencao", "veiculo_multa_prazo"]);
    expect(avisos[0]!.urgencia).toBe("critica");
  });
});
