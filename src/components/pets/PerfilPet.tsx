import { useEffect, useRef, useState } from "react";
import { Camera, PawPrint, Pencil, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { dataBR, formatarKg, idadePet, numeroDigitado } from "@/lib/pet-regras";

import { Campo, CLASSE_SELECT, useAcaoPet } from "./comum";
import { enviarFotoPet, excluirPet, salvarPet, type Pet, type PetEntrada } from "./dados";

type Form = Omit<PetEntrada, "peso_atual_kg"> & { peso: string };
const VAZIO: Form = {
  nome: "",
  especie: "Cão",
  raca: "",
  pelagem: "",
  nascimento: "",
  sexo: "nao_informado",
  castrado: "nao_informado",
  microchip: "",
  peso: "",
  restricoes: "",
  observacao: "",
};

function paraForm(p: Pet): Form {
  return {
    nome: p.nome,
    especie: p.especie || "Cão",
    raca: p.raca ?? "",
    pelagem: p.pelagem ?? "",
    nascimento: p.nascimento ?? "",
    sexo: p.sexo === "macho" || p.sexo === "femea" ? p.sexo : "nao_informado",
    castrado: p.castrado == null ? "nao_informado" : p.castrado ? "sim" : "nao",
    microchip: p.microchip ?? "",
    peso: p.peso_atual_kg != null ? String(p.peso_atual_kg).replace(".", ",") : "",
    restricoes: p.restricoes ?? "",
    observacao: p.observacao ?? "",
  };
}

export function FotoPet({
  url,
  nome,
  tamanho = "size-14",
}: {
  url?: string | undefined;
  nome: string;
  tamanho?: string;
}) {
  if (url)
    return (
      <img
        src={url}
        alt={`Foto de ${nome}`}
        className={`${tamanho} shrink-0 rounded-2xl object-cover`}
      />
    );
  return (
    <div
      className={`${tamanho} flex shrink-0 items-center justify-center rounded-2xl bg-primary/10`}
    >
      <PawPrint className="size-5 text-primary" />
    </div>
  );
}

export function DialogoPet({
  aberto,
  pet,
  onFechar,
  aoSalvar,
}: {
  aberto: boolean;
  pet: Pet | null;
  onFechar: () => void;
  aoSalvar: (id: string) => void;
}) {
  const [form, setForm] = useState<Form>(VAZIO);
  const { ocupado, executar } = useAcaoPet();
  useEffect(() => {
    if (aberto) setForm(pet ? paraForm(pet) : VAZIO);
  }, [aberto, pet]);
  const set = (campos: Partial<Form>) => setForm((f) => ({ ...f, ...campos }));
  const idade = idadePet(form.nascimento);

  function salvar() {
    const { peso, ...resto } = form;
    const pesoNum = numeroDigitado(peso);
    let novoId = "";
    executar(
      async () => {
        if (peso.trim() && pesoNum == null) throw new Error("Confira o peso.");
        novoId = await salvarPet({ ...resto, peso_atual_kg: pesoNum }, pet);
      },
      pet ? "Perfil atualizado." : "Pet cadastrado.",
      () => {
        aoSalvar(novoId);
        onFechar();
      },
    );
  }

  return (
    <Dialog open={aberto} onOpenChange={(v) => !v && onFechar()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{pet ? `Editar ${pet.nome}` : "Novo pet"}</DialogTitle>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <Campo label="Nome">
            <Input value={form.nome} onChange={(e) => set({ nome: e.target.value })} />
          </Campo>
          <Campo label="Espécie">
            <Input
              list="pet-especies"
              placeholder="Cão, Gato..."
              value={form.especie}
              onChange={(e) => set({ especie: e.target.value })}
            />
            <datalist id="pet-especies">
              <option value="Cão" />
              <option value="Gato" />
            </datalist>
          </Campo>
          <Campo label="Raça">
            <Input value={form.raca} onChange={(e) => set({ raca: e.target.value })} />
          </Campo>
          <Campo label="Pelagem">
            <Input value={form.pelagem} onChange={(e) => set({ pelagem: e.target.value })} />
          </Campo>
          <Campo label={idade ? `Nascimento (${idade.texto})` : "Nascimento"}>
            <Input
              type="date"
              value={form.nascimento}
              onChange={(e) => set({ nascimento: e.target.value })}
            />
          </Campo>
          <Campo label="Peso atual (kg)">
            <Input
              inputMode="decimal"
              placeholder="Ex.: 2,7"
              value={form.peso}
              onChange={(e) => set({ peso: e.target.value })}
            />
          </Campo>
          <Campo label="Sexo">
            <select
              className={CLASSE_SELECT}
              value={form.sexo}
              onChange={(e) => set({ sexo: e.target.value as Form["sexo"] })}
            >
              <option value="nao_informado">Não informado</option>
              <option value="macho">Macho</option>
              <option value="femea">Fêmea</option>
            </select>
          </Campo>
          <Campo label="Castrado">
            <select
              className={CLASSE_SELECT}
              value={form.castrado}
              onChange={(e) => set({ castrado: e.target.value as Form["castrado"] })}
            >
              <option value="nao_informado">Não informado</option>
              <option value="sim">Sim</option>
              <option value="nao">Não</option>
            </select>
          </Campo>
          <Campo label="Microchip" className="sm:col-span-2">
            <Input
              inputMode="numeric"
              placeholder="Número do microchip"
              value={form.microchip}
              onChange={(e) => set({ microchip: e.target.value })}
            />
          </Campo>
          <Campo label="Restrições, alergias e cuidados" className="sm:col-span-2">
            <Textarea
              value={form.restricoes}
              onChange={(e) => set({ restricoes: e.target.value })}
            />
          </Campo>
          <Campo label="Observações" className="sm:col-span-2">
            <Textarea
              value={form.observacao}
              onChange={(e) => set({ observacao: e.target.value })}
            />
          </Campo>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onFechar}>
            Cancelar
          </Button>
          <Button disabled={ocupado || !form.nome.trim()} onClick={salvar}>
            Salvar perfil
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function CartaoPerfil({
  pet,
  fotoUrl,
  onEditar,
  aoExcluir,
}: {
  pet: Pet;
  fotoUrl?: string | undefined;
  onEditar: () => void;
  aoExcluir: () => void;
}) {
  const upload = useRef<HTMLInputElement>(null);
  const { ocupado, executar } = useAcaoPet();
  const idade = idadePet(pet.nascimento);
  const linha1 = [
    pet.especie,
    pet.raca,
    pet.sexo === "macho" ? "Macho" : pet.sexo === "femea" ? "Fêmea" : null,
    pet.castrado == null ? null : pet.castrado ? "Castrado" : "Não castrado",
  ]
    .filter(Boolean)
    .join(" · ");
  const linha2 = [
    idade ? idade.texto : null,
    pet.nascimento ? `nasc. ${dataBR(pet.nascimento)}` : null,
    pet.peso_atual_kg != null ? formatarKg(pet.peso_atual_kg) : null,
    pet.microchip ? `microchip ${pet.microchip}` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  function trocarFoto(arquivos: FileList | null) {
    const arquivo = arquivos?.[0];
    if (upload.current) upload.current.value = "";
    if (arquivo) executar(() => enviarFotoPet(pet, arquivo), "Foto atualizada.");
  }
  function excluir() {
    if (
      !window.confirm(
        `Excluir ${pet.nome}? Vacinas, cuidados, ração, pesos e consultas serão apagados. Despesas já lançadas continuam em Finanças.`,
      )
    )
      return;
    executar(() => excluirPet(pet), "Pet excluído.", aoExcluir);
  }

  return (
    <Card>
      <CardContent className="flex items-start gap-4 p-5">
        <FotoPet url={fotoUrl} nome={pet.nome} tamanho="size-20" />
        <div className="min-w-0 flex-1 space-y-1">
          <p className="truncate text-lg font-semibold">{pet.nome}</p>
          <p className="text-sm text-muted-foreground">{linha1}</p>
          {linha2 && <p className="text-sm text-muted-foreground tabular-nums">{linha2}</p>}
          {pet.restricoes && <p className="text-sm">Cuidados: {pet.restricoes}</p>}
          {pet.observacao && <p className="text-sm text-muted-foreground">{pet.observacao}</p>}
        </div>
        <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
          <input
            ref={upload}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => trocarFoto(e.target.files)}
          />
          <Button
            variant="ghost"
            size="icon"
            disabled={ocupado}
            onClick={() => upload.current?.click()}
            aria-label="Trocar foto"
          >
            <Camera className="size-4" />
          </Button>
          <Button variant="ghost" size="icon" onClick={onEditar} aria-label="Editar perfil">
            <Pencil className="size-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="hover:text-destructive"
            disabled={ocupado}
            onClick={excluir}
            aria-label="Excluir pet"
          >
            <Trash2 className="size-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
