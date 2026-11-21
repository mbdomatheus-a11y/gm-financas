import { describe, expect, it } from "vitest";
import { acharProduto, agruparProdutos, normalizarProduto, vereditoPreco, type ItemComprado } from "./historico-precos";

const brl = (v: number) => `R$ ${v.toFixed(2)}`;
const item = (id: string, desc: string, preco: number, data: string, extra: Partial<ItemComprado> = {}): ItemComprado => ({
  id, descricao: desc, descricao_normalizada: normalizarProduto(desc), produto: null, quantidade: 1, valor_unitario: preco,
  valor_unitario_original: preco, valor_total: preco, categoria: null, subcategoria: null, tipo: "alimentacao",
  estabelecimento: "Mercado", data_compra: data, chave_acesso: null, url_consulta: null, nota_id: null, editado: false, editado_em: null, ...extra,
});

describe("historico de precos", () => {
  it("normaliza o nome do cupom", () => {
    expect(normalizarProduto("BANANA PRATA KG 1,2kg")).toBe("banana prata");
    expect(normalizarProduto("Banana  Prata")).toBe("banana prata");
  });
  it("veredito com 3+ compras na janela e sem base com menos", () => {
    const hoje = new Date(2026, 10, 21);
    const c = [item("1", "banana", 3.99, "2026-08-10"), item("2", "banana", 6.99, "2026-09-10"), item("3", "banana", 2.99, "2026-10-10"), item("4", "banana", 5.99, "2026-11-10")];
    expect(vereditoPreco(2.99, c, brl, hoje).faixa).toBe("abaixo");
    expect(vereditoPreco(6.99, c, brl, hoje).faixa).toBe("acima");
    expect(vereditoPreco(4.99, c, brl, hoje).faixa).toBe("na-media");
    expect(vereditoPreco(4, c.slice(0, 2), brl, hoje).faixa).toBe("sem-base");
  });
  it("produto do usuario junta nanica e prata, e a lista acha o produto", () => {
    const itens = [item("1", "banana nanica", 3, "2026-10-01", { produto: "Banana" }), item("2", "banana prata", 5, "2026-11-01", { produto: "Banana" })];
    const g = agruparProdutos(itens);
    expect(g).toHaveLength(1);
    expect(g[0]!.stats.media).toBe(4);
    expect(acharProduto("banana", g)?.nome).toBe("Banana");
  });
});
