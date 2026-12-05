import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { AlertTriangle, PawPrint, Plus } from "lucide-react";

import { AppLayout } from "@/components/AppLayout";
import { CompartilharPet } from "@/components/CompartilharModulos";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Vazio } from "@/components/pets/comum";
import { carregarPets, urlsFotos, type Pet } from "@/components/pets/dados";
import { CartaoPerfil, DialogoPet, FotoPet } from "@/components/pets/PerfilPet";
import { SecaoConsultas } from "@/components/pets/SecaoConsultas";
import { SecaoCuidados } from "@/components/pets/SecaoCuidados";
import { SecaoCustos, SecaoLinhaDoTempo } from "@/components/pets/SecaoHistorico";
import { SecaoPeso } from "@/components/pets/SecaoPeso";
import { SecaoRacao } from "@/components/pets/SecaoRacao";
import { SecaoVacinas } from "@/components/pets/SecaoVacinas";
import { avisosPet, idadePet } from "@/lib/pet-regras";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/pets")({ component: PetsPage });

// Mesmas seções, na mesma ordem, do app (controlall/src/app/mais/pets.tsx).
const SECOES = [
  { id: "racao", rotulo: "Ração" },
  { id: "vacinas", rotulo: "Vacinas" },
  { id: "cuidados", rotulo: "Cuidados" },
  { id: "peso", rotulo: "Peso" },
  { id: "consultas", rotulo: "Consultas" },
  { id: "linha", rotulo: "Linha do tempo" },
  { id: "custos", rotulo: "Custos" },
] as const;

function PetsPage() {
  const {
    data: dados,
    isLoading,
    error,
  } = useQuery({ queryKey: ["pets-dados"], queryFn: carregarPets });
  const pets = dados?.pets ?? [];
  const { data: fotos = {} } = useQuery({
    queryKey: ["pets-fotos", pets.map((p) => `${p.id}:${p.foto_path ?? ""}`).join("|")],
    queryFn: () => urlsFotos(pets),
    enabled: pets.some((p) => p.foto_path),
    staleTime: 30 * 60_000,
  });
  const [petId, setPetId] = useState("");
  const [secao, setSecao] = useState<string>("racao");
  const [dialogo, setDialogo] = useState<{ pet: Pet | null } | null>(null);

  const pet = pets.find((p) => p.id === petId) ?? pets[0] ?? null;
  const nomes = Object.fromEntries(pets.map((p) => [p.id, p.nome]));
  const avisos = dados ? avisosPet(dados, nomes) : [];

  return (
    <AppLayout
      title="Pet"
      description="Perfil, ração, vacinas, cuidados, peso, consultas e custos"
      actions={
        <div className="flex items-center gap-1">
          <CompartilharPet />
          <Button size="sm" onClick={() => setDialogo({ pet: null })}>
            <Plus className="size-4" /> Novo pet
          </Button>
        </div>
      }
    >
      <div className="space-y-5">
        {isLoading && <p className="text-sm text-muted-foreground">Carregando...</p>}
        {error && (
          <p className="text-sm text-destructive">
            Não foi possível carregar os pets. {(error as any)?.message ?? ""}
          </p>
        )}
        {dados?.faltaBanco && (
          <p className="rounded-2xl bg-warning/10 p-3 text-sm text-warning-foreground dark:text-warning">
            Ração, cuidados, peso e consultas ainda não foram ativados no banco de dados. Perfil e
            vacinas funcionam normalmente.
          </p>
        )}

        {dados && pets.length === 0 && (
          <Vazio icone={<PawPrint className="size-5" />} texto="Nenhum pet cadastrado ainda.">
            <Button size="sm" onClick={() => setDialogo({ pet: null })}>
              <Plus className="size-4" /> Cadastrar pet
            </Button>
          </Vazio>
        )}

        {avisos.length > 0 && (
          <Card>
            <CardContent className="space-y-1.5 p-4">
              <h2 className="text-sm font-semibold">Precisa de atenção</h2>
              {avisos.map((a) => (
                <button
                  key={a.chave}
                  type="button"
                  className={cn(
                    "flex w-full items-center gap-2 rounded-lg px-1 py-0.5 text-left text-sm hover:bg-muted",
                    a.urgencia === "critica"
                      ? "text-destructive"
                      : "text-warning-foreground dark:text-warning",
                  )}
                  onClick={() => {
                    setPetId(a.pet_id);
                    setSecao(
                      a.tipo === "pet_racao"
                        ? "racao"
                        : a.tipo === "pet_vacina"
                          ? "vacinas"
                          : "cuidados",
                    );
                  }}
                >
                  <AlertTriangle className="size-4 shrink-0" /> {a.mensagem}
                </button>
              ))}
            </CardContent>
          </Card>
        )}

        {pets.length > 1 && (
          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Escolha o pet">
            {pets.map((p) => {
              const ativo = p.id === pet?.id;
              const idade = idadePet(p.nascimento);
              return (
                <button
                  key={p.id}
                  type="button"
                  role="tab"
                  aria-selected={ativo}
                  onClick={() => setPetId(p.id)}
                  className={cn(
                    "flex items-center gap-3 rounded-2xl border p-2 pr-4 text-left transition-colors",
                    ativo ? "border-primary bg-primary/5" : "hover:bg-muted",
                  )}
                >
                  <FotoPet url={fotos[p.id]} nome={p.nome} tamanho="size-10" />
                  <span>
                    <span className="block text-sm font-semibold">{p.nome}</span>
                    <span className="block text-xs text-muted-foreground">
                      {idade ? idade.texto : p.especie}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        )}

        {pet && dados && (
          <>
            <CartaoPerfil
              pet={pet}
              fotoUrl={fotos[pet.id]}
              onEditar={() => setDialogo({ pet })}
              aoExcluir={() => setPetId("")}
            />
            <Tabs value={secao} onValueChange={setSecao} className="space-y-4">
              <TabsList className="h-auto flex-wrap justify-start">
                {SECOES.map((s) => (
                  <TabsTrigger key={s.id} value={s.id}>
                    {s.rotulo}
                  </TabsTrigger>
                ))}
              </TabsList>
              <TabsContent value="racao">
                <SecaoRacao key={pet.id} pet={pet} dados={dados} />
              </TabsContent>
              <TabsContent value="vacinas">
                <SecaoVacinas key={pet.id} pet={pet} dados={dados} />
              </TabsContent>
              <TabsContent value="cuidados">
                <SecaoCuidados key={pet.id} pet={pet} dados={dados} />
              </TabsContent>
              <TabsContent value="peso">
                <SecaoPeso key={pet.id} pet={pet} dados={dados} />
              </TabsContent>
              <TabsContent value="consultas">
                <SecaoConsultas key={pet.id} pet={pet} dados={dados} />
              </TabsContent>
              <TabsContent value="linha">
                <SecaoLinhaDoTempo pet={pet} dados={dados} />
              </TabsContent>
              <TabsContent value="custos">
                <SecaoCustos pet={pet} dados={dados} />
              </TabsContent>
            </Tabs>
          </>
        )}
      </div>

      <DialogoPet
        aberto={!!dialogo}
        pet={dialogo?.pet ?? null}
        onFechar={() => setDialogo(null)}
        aoSalvar={(id) => id && setPetId(id)}
      />
    </AppLayout>
  );
}
