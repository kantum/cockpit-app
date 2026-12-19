import {
  type AnimatedValue,
  computed,
  effect,
  keymap,
  lifecycle,
  openUrl,
  platform,
  Scroll,
  type ScrollRef,
  signal,
  Text,
  View,
  type ViewRef,
  windowSize,
} from "nsh";
import { Button, TextView, Tree, type TreeEntry, type TreeRef } from "nsh/base";
import { BackHandler } from "nsh/mobile";
import { NonConnecte } from "./api";
import {
  type ArbreNoeud,
  chargerEntrees,
  chargerTousDocs,
  construireArbre,
  type Doc,
  dossiersParents,
  type EntreeDoc,
  type GroupeDocs,
  grouperParSection,
  lireDoc,
  resoudreLien,
  sourceDocs,
  viderCacheDocs,
} from "./documents";
import LineInput from "./LineInput";
import { analyserMarkdown, type SectionDoc, type TitreDoc } from "./markdown";
import { searchDocs } from "./search";

const entrees = signal<EntreeDoc[] | null>(null);
const chargementListe = signal(false);
const erreurListe = signal<string | null>(null);
const ouvert = signal<string | null>(null);
const doc = signal<Doc | null>(null);
const chargementDoc = signal(false);
const erreurDoc = signal<string | null>(null);
const dossiersOuverts = signal<string[]>([]);
let dossiersInitialises = false;
let demandeDoc = 0;
let arbreRef: TreeRef | undefined;
let scrollCentral: ScrollRef | undefined;
const refsSections = new Map<string, ViewRef>();

const rechercheOuverte = signal(false);
const filtre = signal("");
const contenus = signal<Doc[] | null>(null);
let chargementContenus = false;

export function ouvrirRechercheDocs() {
  rechercheOuverte.set(true);
}

function fermerRecherche() {
  rechercheOuverte.set(false);
  filtre.set("");
}

const cheminsFiltres = computed<Set<string> | null>(() => {
  const q = filtre().trim();
  const docs = contenus();
  if (!q || !docs) return null;
  const trouves = searchDocs(docs, q, 100000).flatMap((r) => (r.target.kind === "doc" ? [r.target.path] : []));
  return new Set(trouves);
});
const entreesVisibles = computed<EntreeDoc[]>(() => {
  const liste = entrees() ?? [];
  const retenus = cheminsFiltres();
  return retenus ? liste.filter((e) => retenus.has(e.chemin)) : liste;
});
const arbre = computed<ArbreNoeud[]>(() => construireArbre(entreesVisibles()));
const dossiersFiltres = computed<string[]>(() => {
  const ids: string[] = [];
  const parcourir = (noeuds: ArbreNoeud[]) => {
    for (const n of noeuds) {
      if (n.children) {
        ids.push(n.id);
        parcourir(n.children);
      }
    }
  };
  parcourir(arbre());
  return ids;
});
const chemins = computed<Set<string>>(() => new Set((entrees() ?? []).map((e) => e.chemin)));
const analyse = computed(() => {
  const d = doc();
  return d && d.chemin === ouvert() ? analyserMarkdown(d.markdown) : null;
});

type DocsProps = {
  refreshing?: boolean;
  pullValue?: AnimatedValue;
  refreshHeight?: number;
  onRefresh?: () => void;
};

const LARGEUR_BUREAU = 1000;
const ESPACE_SPINNER = 56;

const message = (e: unknown) => String((e as Error)?.message ?? e);
const selectionnable = () => platform.os !== "android" && platform.os !== "ios";

function initialiserDossiers(liste: EntreeDoc[]) {
  if (dossiersInitialises) return;
  dossiersInitialises = true;
  const racine = construireArbre(liste)
    .filter((n) => n.children?.length)
    .map((n) => n.id);
  dossiersOuverts.set([...new Set([...dossiersOuverts(), ...racine])]);
}

async function chargerListe(force = false) {
  if (chargementListe()) return;
  chargementListe.set(true);
  erreurListe.set(null);
  try {
    const liste = await chargerEntrees(force);
    initialiserDossiers(liste);
    entrees.set(liste);
  } catch (e) {
    if (!(e instanceof NonConnecte)) erreurListe.set(message(e));
  } finally {
    chargementListe.set(false);
  }
}

async function chargerDocument(chemin: string, force = false) {
  const demande = ++demandeDoc;
  refsSections.clear();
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

export function ouvrirDocument(chemin: string) {
  const ajout = dossiersParents(chemin).filter((d) => !dossiersOuverts().includes(d));
  if (ajout.length) dossiersOuverts.set([...dossiersOuverts(), ...ajout]);
  ouvert.set(chemin);
  chargerDocument(chemin);
}

function fermerDocument() {
  demandeDoc++;
  ouvert.set(null);
  doc.set(null);
  erreurDoc.set(null);
  chargementDoc.set(false);
  refsSections.clear();
}

export async function rafraichirDocs() {
  viderCacheDocs();
  contenus.set(null);
  await chargerListe(true);
  const chemin = ouvert();
  if (chemin) await chargerDocument(chemin, true);
}

function allerAuTitre(ancre: string) {
  const chemin = ouvert();
  if (!chemin) return;
  refsSections.get(`${chemin}#${ancre}`)?.reveal({ vertical: "start", animated: true });
}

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

function Apercu(props: DocsProps & { large: boolean }) {
  const chemin = () => ouvert() ?? "";
  const titre = () => {
    const d = doc();
    return d && d.chemin === chemin() ? d.titre : null;
  };
  const markdown = () => {
    const d = doc();
    return d && d.chemin === chemin() ? d.markdown : null;
  };
  const titres = () => analyse()?.titres ?? [];
  const sections = () => analyse()?.sections ?? [];
  const aH1 = () => titres().some((t) => t.niveau === 1);
  const suivre = (url: string) => {
    if (!url) return;
    if (url.startsWith("#")) {
      let ancre = url.slice(1);
      try {
        ancre = decodeURIComponent(ancre);
      } catch {}
      allerAuTitre(ancre);
      return;
    }
    const connus = chemins();
    const cible = resoudreLien(chemin(), url, connus);
    if (!cible) return;
    if (cible.type === "doc") ouvrirDocument(cible.chemin);
    else openUrl(cible.url).catch((e) => erreurDoc.set(message(e)));
  };
  const contenu = (
    <View class="gap-3">
      <View class="flex-row items-center justify-between gap-2">
        {props.large ? null : <SmallButton label="‹ Documents" onPress={fermerDocument} />}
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
        <View selectable={selectionnable()} class="gap-4">
          {aH1() ? null : <Text class="text-[30px] leading-9 font-bold text-foreground">{titre()}</Text>}
          <View class="gap-6">
            <Each of={sections()} key={(s: SectionDoc) => s.ancre ?? "__intro"}>
              {(s) => (
                <View
                  ref={(r) => {
                    const ancre = s().ancre;
                    if (ancre) refsSections.set(`${chemin()}#${ancre}`, r);
                  }}
                  class={s().ancre ? "pt-4" : undefined}
                >
                  <TextView
                    document={s().document}
                    selectable
                    codeBlockScrollbar={false}
                    tableScrollbar={false}
                    onLinkPress={({ url }) => suivre(url)}
                    class="gap-4 text-[16px] leading-7 text-foreground"
                    classes={{
                      heading: "text-foreground",
                      heading1: "text-[30px] leading-9 font-bold",
                      heading2: "text-2xl leading-8 font-semibold",
                      heading3: "text-xl leading-7 font-semibold",
                      heading4: "text-lg font-semibold",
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
              )}
            </Each>
          </View>
        </View>
      ) : null}
    </View>
  );
  if (!props.large) return contenu;
  return (
    <Scroll
      ref={(r) => {
        scrollCentral = r;
      }}
      class="flex-1"
      scrollbar={false}
      refreshing={props.refreshing}
      refreshIndicator={{ height: props.refreshHeight ?? ESPACE_SPINNER }}
      pullValue={props.pullValue}
      onRefresh={props.onRefresh}
    >
      <View class="px-8 pt-4 pb-24">{contenu}</View>
    </Scroll>
  );
}

function Liste() {
  const groupes = (): GroupeDocs[] => grouperParSection(entreesVisibles());
  const total = () => entrees()?.length ?? 0;
  return (
    <View class="gap-2">
      <Text class="text-xs text-muted-foreground">{`${filtre().trim() && cheminsFiltres() ? `${entreesVisibles().length} sur ` : ""}${total()} documents`}</Text>
      {chargementListe() && entrees() === null ? (
        <Text class="py-4 text-sm text-muted-foreground">Chargement des documents…</Text>
      ) : null}
      {erreurListe() ? (
        <View class="gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
          <Text class="text-sm text-red-700">{erreurListe()}</Text>
          <View class="flex-row">
            <SmallButton label="Réessayer" onPress={() => chargerListe()} />
          </View>
        </View>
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

function Fichiers() {
  return (
    <View class="flex-1">
      <View class="px-3 pt-3 pb-2">
        <Text class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Fichiers</Text>
      </View>
      {chargementListe() && entrees() === null ? (
        <Text class="px-3 py-2 text-sm text-muted-foreground">Chargement des documents…</Text>
      ) : null}
      {erreurListe() ? (
        <View class="mx-3 gap-2 rounded-xl border border-red-200 bg-red-50 p-3">
          <Text class="text-sm text-red-700">{erreurListe()}</Text>
          <View class="flex-row">
            <SmallButton label="Réessayer" onPress={() => chargerListe()} />
          </View>
        </View>
      ) : null}
      <If when={entrees() !== null}>
        <Tree
          ref={(r) => {
            arbreRef = r;
            const chemin = ouvert();
            if (chemin) r.revealItem(chemin);
          }}
          items={arbre()}
          expanded={filtre().trim() && cheminsFiltres() ? dossiersFiltres() : dossiersOuverts()}
          selected={ouvert()}
          onExpandedChange={({ expanded }) => dossiersOuverts.set(expanded)}
          onSelectedChange={({ selected }) => {
            if (chemins().has(selected)) ouvrirDocument(selected);
          }}
          onAction={({ id }) => {
            if (chemins().has(id)) ouvrirDocument(id);
          }}
          accessibilityLabel="Fichiers"
          class="flex-1"
          listClass="gap-0.5 px-2 pb-4"
          itemClass="group h-8 cursor-pointer rounded-md hover:bg-muted/60 selected:bg-blue-600/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600"
          renderItem={(entry: TreeEntry) => (
            <View class="h-8 flex-row items-center gap-1.5" style={{ paddingLeft: 4 + entry.depth * 14 }}>
              <Text class="w-3 text-xs text-muted-foreground transition-transform group-aria-expanded:rotate-90">
                {entry.folder ? "›" : ""}
              </Text>
              <Text class="flex-1 truncate text-sm text-foreground">{entry.label}</Text>
            </View>
          )}
        />
      </If>
    </View>
  );
}

function Sommaire() {
  const titres = (): TitreDoc[] => analyse()?.titres ?? [];
  const niveauMin = () => (titres().length ? Math.min(...titres().map((t) => t.niveau)) : 1);
  return (
    <View class="flex-1">
      <View class="px-3 pt-3 pb-2">
        <Text class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Sur cette page</Text>
      </View>
      <If when={titres().length > 0} else={<Text class="px-3 py-2 text-xs text-muted-foreground">Aucun titre</Text>}>
        <Scroll class="flex-1" scrollbar={false}>
          <View class="gap-0.5 px-2 pb-4">
            <Each of={titres()} key={(t: TitreDoc) => t.ancre}>
              {(t) => (
                <Button
                  onPress={() => allerAuTitre(t().ancre)}
                  class="cursor-pointer flex-row items-start justify-start rounded-md px-2 py-1.5 active:bg-muted"
                  style={{ paddingLeft: 8 + Math.max(0, t().niveau - niveauMin()) * 12 }}
                >
                  <Text
                    class={`text-[13px] leading-5 ${
                      t().niveau <= 2 ? "font-medium text-foreground" : "text-muted-foreground"
                    }`}
                  >
                    {t().texte}
                  </Text>
                </Button>
              )}
            </Each>
          </View>
        </Scroll>
      </If>
    </View>
  );
}

function Barre() {
  const nombre = () =>
    cheminsFiltres() ? `${entreesVisibles().length} résultat${entreesVisibles().length > 1 ? "s" : ""}` : "";
  return (
    <View class="flex-row items-center justify-between gap-3 border-b border-border/60 px-4 py-2">
      <If when={sourceDocs()}>
        {(source) => (
          <View
            class={`rounded-full px-2.5 py-1 ${source() === "local" ? "bg-green-600/15" : "bg-muted"}`}
            accessibilityLabel={source() === "local" ? "Source : fichiers locaux" : "Source : service"}
          >
            <Text class={`text-xs font-medium ${source() === "local" ? "text-green-700" : "text-muted-foreground"}`}>
              {source() === "local"
                ? "Fichiers locaux · ~/git/agence (non poussés inclus)"
                : "Service du cockpit · version poussée sur GitHub"}
            </Text>
          </View>
        )}
      </If>
      <View class="flex-1" />
      <If when={rechercheOuverte()} else={<SmallButton label="Rechercher" onPress={ouvrirRechercheDocs} />}>
        {() => (
          <View class="w-80 flex-row items-center gap-2">
            <View class="flex-1">
              <LineInput
                value={filtre()}
                onChange={(v) => filtre.set(v)}
                placeholder="Rechercher dans les docs…"
                autoFocus
                accessibilityLabel="Rechercher dans les docs"
                class="rounded-(--radius) border border-border px-3 py-1.5 text-sm text-foreground"
              />
            </View>
            <Text class="text-xs text-muted-foreground">{nombre()}</Text>
            <SmallButton label="Fermer" onPress={fermerRecherche} />
          </View>
        )}
      </If>
    </View>
  );
}

function Bureau(props: DocsProps) {
  return (
    <View class="flex-1 flex-row">
      <View class="w-64 border-r border-border bg-card/40">
        <Fichiers />
      </View>
      <View class="flex-1">
        <If
          when={ouvert()}
          else={
            <View class="flex-1 items-center justify-center p-8">
              <Text class="text-sm text-muted-foreground">Choisissez un document dans la hiérarchie.</Text>
            </View>
          }
        >
          {() => <Apercu large {...props} />}
        </If>
      </View>
      <View class="w-56 border-l border-border bg-card/40">
        <Sommaire />
      </View>
    </View>
  );
}

function Compact(props: DocsProps) {
  return (
    <Scroll
      class="flex-1"
      scrollbar={false}
      refreshing={props.refreshing}
      refreshIndicator={{ height: props.refreshHeight ?? ESPACE_SPINNER }}
      pullValue={props.pullValue}
      onRefresh={props.onRefresh}
    >
      <View selectable={selectionnable()} class="gap-2 px-4 pb-6">
        <If when={ouvert()} else={<Liste />}>
          {() => <Apercu large={false} />}
        </If>
      </View>
    </Scroll>
  );
}

function Docs(props: DocsProps = {}) {
  effect(() => {
    if (!rechercheOuverte()) return;
    return keymap.bind("escape", fermerRecherche, { when: "always", overFocused: true });
  });
  effect(() => {
    if (!filtre().trim() || contenus() !== null || chargementContenus) return;
    chargementContenus = true;
    chargerTousDocs()
      .then((docs) => contenus.set(docs))
      .catch(() => {})
      .finally(() => {
        chargementContenus = false;
      });
  });
  let etaitActive = true;
  effect(() => {
    const active = lifecycle() === "active";
    // Un fichier créé pendant que l'app était en arrière-plan doit apparaître au retour.
    if (active && !etaitActive) Promise.resolve().then(rafraichirDocs);
    etaitActive = active;
  });
  effect(() => {
    if (entrees() === null && !chargementListe() && !erreurListe()) chargerListe();
  });
  effect(() => {
    const chemin = ouvert();
    if (chemin && scrollCentral) scrollCentral.scrollTo({ y: 0, animated: false });
  });
  effect(() => {
    const chemin = ouvert();
    const items = arbre();
    if (chemin && items.length && arbreRef) arbreRef.revealItem(chemin);
  });
  const large = () => windowSize().width >= LARGEUR_BUREAU;
  effect(() => {
    if (!large() || ouvert() !== null) return;
    const liste = entrees();
    if (liste?.some((e) => e.chemin === "AGENTS.md")) ouvrirDocument("AGENTS.md");
  });
  // BackHandler.on n'existe pas sur le web : sans ce garde, l'onglet Docs plante au clic.
  if (typeof BackHandler.on === "function") {
    BackHandler.on("press", () => {
      if (!ouvert() || large()) return false;
      fermerDocument();
      return true;
    });
  }
  return (
    <View class="flex-1">
      <Barre />
      {large() ? <Bureau {...props} /> : <Compact {...props} />}
    </View>
  );
}

export default Docs;
