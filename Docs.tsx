// Onglet Docs : l'index des documents du repo (recherche, sections) et la
// lecture Markdown native dans un TextView, avec retour Android et liens
// internes résolus vers les autres documents.

import { effect, openUrl, signal, Text, View } from "nsh";
import { Button, Input, TextView } from "nsh/base";
import { BackHandler } from "nsh/mobile";
import { NonConnecte } from "./api";
import {
  chargerEntrees,
  grouperParSection,
  lireDoc,
  resoudreLien,
  viderCacheDocs,
  type Doc,
  type EntreeDoc,
  type GroupeDocs,
} from "./documents";

const entrees = signal<EntreeDoc[] | null>(null);
const chargementListe = signal(false);
const erreurListe = signal<string | null>(null);
const recherche = signal("");
const ouvert = signal<string | null>(null);
const doc = signal<Doc | null>(null);
const chargementDoc = signal(false);
const erreurDoc = signal<string | null>(null);
let demandeDoc = 0;

const message = (e: unknown) => String((e as Error)?.message ?? e);

async function chargerListe(force = false) {
  if (chargementListe()) return;
  chargementListe.set(true);
  erreurListe.set(null);
  try {
    entrees.set(await chargerEntrees(force));
  } catch (e) {
    if (!(e instanceof NonConnecte)) erreurListe.set(message(e));
  } finally {
    chargementListe.set(false);
  }
}

async function chargerDocument(chemin: string, force = false) {
  const demande = ++demandeDoc;
  chargementDoc.set(true);
  erreurDoc.set(null);
  doc.set(null);
  try {
    const d = await lireDoc(chemin, force);
    if (demande === demandeDoc) doc.set(d);
  } catch (e) {
    if (demande === demandeDoc && !(e instanceof NonConnecte)) erreurDoc.set(message(e));
  } finally {
    if (demande === demandeDoc) chargementDoc.set(false);
  }
}

function ouvrirDocument(chemin: string) {
  ouvert.set(chemin);
  chargerDocument(chemin);
}

function fermerDocument() {
  demandeDoc++;
  ouvert.set(null);
  doc.set(null);
  erreurDoc.set(null);
  chargementDoc.set(false);
}

export async function rafraichirDocs() {
  viderCacheDocs();
  await chargerListe(true);
  const chemin = ouvert();
  if (chemin) await chargerDocument(chemin, true);
}

const normaliser = (texte: string) =>
  texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

function SmallButton(props: { label: string; onPress: () => void; principal?: boolean }) {
  return (
    <Button
      onPress={props.onPress}
      class={`cursor-pointer rounded-(--radius) px-3 py-2 active:opacity-80 ${
        props.principal ? "bg-blue-600" : "bg-muted"
      }`}
    >
      <Text class={`text-sm font-medium ${props.principal ? "text-white" : "text-foreground"}`}>{props.label}</Text>
    </Button>
  );
}

function Apercu() {
  const chemin = () => ouvert() ?? "";
  const titre = () => {
    const d = doc();
    return d && d.chemin === chemin() ? d.titre : null;
  };
  const markdown = () => {
    const d = doc();
    return d && d.chemin === chemin() ? d.markdown : null;
  };
  const aH1 = () => /^#\s+/m.test(markdown() ?? "");
  const suivre = (url: string) => {
    if (!url) return;
    const connus = new Set((entrees() ?? []).map((e) => e.chemin));
    const cible = resoudreLien(chemin(), url, connus);
    if (!cible) return;
    if (cible.type === "doc") ouvrirDocument(cible.chemin);
    else openUrl(cible.url).catch((e) => erreurDoc.set(message(e)));
  };
  return (
    <View class="gap-3">
      <View class="flex-row items-center justify-between gap-2">
        <SmallButton label="‹ Documents" onPress={fermerDocument} />
        <Text class="flex-1 truncate text-xs text-muted-foreground">{chemin()}</Text>
      </View>
      {chargementDoc() && markdown() === null && erreurDoc() === null ? (
        <View class="gap-2 py-4">
          <Text class="text-sm text-muted-foreground">Chargement du document…</Text>
        </View>
      ) : null}
      {erreurDoc() ? (
        <View class="gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
          <Text class="text-sm text-red-700">{erreurDoc()}</Text>
          <View class="flex-row">
            <SmallButton label="Réessayer" onPress={() => chargerDocument(chemin())} />
          </View>
        </View>
      ) : null}
      {markdown() !== null ? (
        <View class="gap-3">
          {aH1() ? null : <Text class="text-2xl font-semibold text-foreground">{titre()}</Text>}
          <TextView
            markdown={markdown() ?? ""}
            selectable
            onLinkPress={({ url }) => suivre(url)}
            class="gap-4 text-[16px] leading-7 text-foreground"
            classes={{
              heading: "text-foreground",
              heading1: "mt-2 text-[30px] leading-9 font-bold first:mt-0",
              heading2: "mt-8 text-2xl leading-8 font-semibold",
              heading3: "mt-6 text-xl leading-7 font-semibold",
              heading4: "mt-4 text-lg font-semibold",
              paragraph: "leading-7",
              link: "text-blue-600 underline",
              strong: "font-semibold",
              code: "rounded bg-muted px-1 py-0.5 text-[13px]",
              codeBlock: "my-2 rounded-xl border border-border bg-muted/40",
              codeBlockCode: "p-3 text-[13px] leading-5",
              blockquote: "border-l-2 border-border pl-4 text-muted-foreground",
              list: "gap-1",
              table: "my-2 rounded-lg border-border",
              tableHead: "bg-muted",
              tableCell: "border-border px-3 py-2",
              tableHeaderCell: "text-muted-foreground",
              rule: "my-6 border-border",
              image: "rounded-lg",
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

function Liste() {
  const groupes = (): GroupeDocs[] => {
    const tous = entrees() ?? [];
    const q = normaliser(recherche().trim());
    const filtres = q
      ? tous.filter((d) => normaliser(d.titre).includes(q) || normaliser(d.chemin).includes(q))
      : tous;
    return grouperParSection(filtres);
  };
  const total = () => entrees()?.length ?? 0;
  const affiches = () => groupes().reduce((n, g) => n + g.docs.length, 0);
  return (
    <View class="gap-2">
      <View class="flex-row items-center gap-2">
        <Input
          value={recherche()}
          onChange={({ value }) => recherche.set(value)}
          placeholder="Rechercher un document…"
          autoCapitalize="none"
          class="flex-1 rounded-(--radius) border border-border px-3 py-2 text-foreground"
        />
        {recherche() ? <SmallButton label="Effacer" onPress={() => recherche.set("")} /> : null}
      </View>
      <Text class="text-xs text-muted-foreground">
        {recherche().trim()
          ? `${affiches()} résultat${affiches() > 1 ? "s" : ""} sur ${total()} documents`
          : `${total()} documents`}
      </Text>
      {chargementListe() && entrees() === null ? <Text class="py-4 text-sm text-muted-foreground">Chargement des documents…</Text> : null}
      {erreurListe() ? (
        <View class="gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
          <Text class="text-sm text-red-700">{erreurListe()}</Text>
          <View class="flex-row">
            <SmallButton label="Réessayer" onPress={() => chargerListe()} />
          </View>
        </View>
      ) : null}
      {entrees() !== null && affiches() === 0 ? (
        <Text class="py-4 text-sm text-muted-foreground">Aucun document ne correspond à cette recherche.</Text>
      ) : null}
      <Each of={groupes()} key={(g: GroupeDocs) => g.id}>
        {(g) => (
          <View class="gap-1">
            <Text class="mt-4 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g().label}</Text>
            <View class="overflow-hidden rounded-xl border border-border bg-card">
              <Each of={g().docs} key={(d: EntreeDoc) => d.chemin}>
                {(d) => (
                  <Button
                    onPress={() => ouvrirDocument(d().chemin)}
                    class="cursor-pointer flex-row items-center justify-between gap-2 border-b border-border/60 px-3 py-2.5 active:bg-muted/60 last:border-b-0"
                  >
                    <Text class="text-[15px] font-medium text-foreground">{d().titre}</Text>
                    <Text class="max-w-[55%] truncate text-xs text-muted-foreground">{d().chemin}</Text>
                  </Button>
                )}
              </Each>
            </View>
          </View>
        )}
      </Each>
    </View>
  );
}

function Docs() {
  effect(() => {
    if (entrees() === null && !chargementListe() && !erreurListe()) chargerListe();
  });
  BackHandler.on("press", () => {
    if (!ouvert()) return false;
    fermerDocument();
    return true;
  });
  return (
    <If when={ouvert()} else={<Liste />}>
      {() => <Apercu />}
    </If>
  );
}

export default Docs;
