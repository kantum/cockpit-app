import {
  createAnimatedValue,
  effect,
  type JSX,
  keymap,
  lifecycle,
  mount,
  openUrl,
  platform,
  Scroll,
  signal,
  Text,
  UrlScheme,
  View,
  type ViewRef,
  WebView,
} from "nsh";
import { AlertDialog, Button, Command, type CommandRef, Dialog, Input, Scrollbar, Tab, Tabs } from "nsh/base";
import { appel, chargerJeton, enregistrerJeton, estWeb, jeton, NonConnecte, oublierJeton, pret, SERVICE } from "./api";
import Docs, { ouvrirDocument, rafraichirDocs } from "./Docs";
import { chargerTousDocs, type Doc, viderCacheDocs } from "./documents";
import {
  aller,
  compter,
  demandeFocus,
  enregistrerRevelateur,
  fermerFiltre,
  filtre,
  filtreActif,
  filtreOuvert,
  occurrences,
  ouvrirFiltre,
  positionCourante,
  suivreRecherche,
  totalMatches,
  unites,
} from "./filtre";
import LineInput from "./LineInput";
import { demarrerMajs, majPrete, redemarrer, verifierMaj } from "./majs";
import { badge, demarrerNotifications } from "./notifications";
import {
  parseSearchQuery,
  SEARCH_FILTERS,
  type SearchFilter,
  type SearchResult,
  searchAll,
  searchItems,
  stepResult,
} from "./search";
import { bindShortcuts, filterShortcuts, SHORTCUTS, type ShortcutId, shortcutItems, stepShortcut } from "./shortcuts";
import Surligne from "./surligne";
import type {
  CarteAValider,
  Consigne as ConsigneItem,
  Etape,
  Etat,
  FinParcours,
  Lien,
  ParcoursProspect,
  ResumeFiche,
  WorkflowRun,
} from "./types";

// Masque les barres des listes et arbres internes (Command, Tree) qui n'ont pas de prop `scrollbar`.
Scrollbar.setTheme({
  vertical: { style: { display: "none" } },
  horizontal: { style: { display: "none" } },
});

const etat = signal<Etat | null>(null);
const erreur = signal<string | null>(null);
const occupe = signal(false);
const onglet = signal("faire");
const tire = signal(false);
const searchDocsIndex = signal<Doc[] | null>(null);
const searchDocsLoading = signal(false);
const searchDocsError = signal<string | null>(null);
const ESPACE_SPINNER = 56;
const tirage = createAnimatedValue(0);

async function actualiser() {
  if (tire()) return;
  tire.set(true);
  try {
    const docs = onglet() === "docs" ? rafraichirDocs() : Promise.resolve(viderCacheDocs());
    await Promise.all([charger(), docs]);
    searchDocsIndex.set(null);
  } finally {
    tire.set(false);
  }
}

async function charger(silencieux = false) {
  if (!silencieux) {
    occupe.set(true);
    erreur.set(null);
  }
  try {
    const e = await appel<Etat>("/api/etat");
    etat.set(e);
    badge(e);
    demarrerNotifications(() => charger(true));
  } catch (e) {
    if (!silencieux && !(e instanceof NonConnecte)) erreur.set(String((e as Error).message ?? e));
  } finally {
    if (!silencieux) occupe.set(false);
  }
}

async function agir(chemin: string, corps: unknown) {
  occupe.set(true);
  erreur.set(null);
  try {
    await appel(chemin, corps);
    await charger();
    return true;
  } catch (e) {
    if (!(e instanceof NonConnecte)) erreur.set(String((e as Error).message ?? e));
    occupe.set(false);
    return false;
  }
}

async function confirmer(titre: string, description?: string) {
  const { action } = await AlertDialog.show({
    title: titre,
    description,
    actions: [
      { label: "Annuler", role: "cancel", id: "non" },
      { label: "Confirmer", id: "oui" },
    ],
  });
  return action === "oui";
}

const ouvrir = (url?: string | null) => {
  if (url) openUrl(url).catch((e) => erreur.set(String(e?.message ?? e)));
};

function Bouton(props: { label: string; onPress: () => void; ton?: "principal" | "danger" | "neutre" }) {
  const fond =
    props.ton === "danger"
      ? "bg-red-600 active:bg-red-700"
      : props.ton === "neutre"
        ? "bg-muted active:bg-muted/80"
        : "bg-blue-600 active:bg-blue-700";
  const texte = props.ton === "neutre" ? "text-foreground" : props.ton === "danger" ? "text-white" : "text-white";
  return (
    <Button
      onPress={props.onPress}
      disabled={occupe()}
      class={`cursor-pointer rounded-(--radius) px-3 py-2 disabled:cursor-default disabled:opacity-50 ${fond}`}
    >
      <Text class={`text-sm font-medium ${texte}`}>{props.label}</Text>
    </Button>
  );
}

const carteActive = signal<string | null>(null);
const refsCartes = new Map<string, ViewRef>();

function Carte(props: { children: JSX.Element; cle?: string }) {
  const active = () => !!props.cle && carteActive() === props.cle;
  return (
    <View
      ref={(r) => {
        if (props.cle) {
          refsCartes.set(props.cle, r);
          enregistrerRevelateur(props.cle, () => r.reveal({ vertical: "center", animated: true }));
        }
      }}
      onPress={props.cle ? () => carteActive.set(props.cle ?? null) : undefined}
      class={`gap-2 rounded-xl border bg-card p-3 ${active() ? "border-blue-600" : "border-border"}`}
    >
      {props.children}
    </View>
  );
}

export function carteVoisine(cles: readonly string[], courante: string | null, delta: 1 | -1): string | null {
  if (!cles.length) return null;
  const i = courante ? cles.indexOf(courante) : -1;
  if (i < 0) return cles[delta > 0 ? 0 : cles.length - 1];
  return cles[Math.min(cles.length - 1, Math.max(0, i + delta))];
}

function Titre(props: { texte: string; nombre?: number }) {
  return (
    <Text class="mt-4 text-base font-semibold text-foreground">
      {props.texte}
      {props.nombre !== undefined ? ` (${props.nombre})` : ""}
    </Text>
  );
}

const Discret = (props: { texte?: string | null; cle?: string; decalage?: number }) =>
  props.texte ? (
    <Surligne texte={props.texte} cle={props.cle} decalage={props.decalage} class="text-sm text-muted-foreground" />
  ) : null;

const Gras = (props: { texte?: string | null; cle?: string }) => (
  <Surligne texte={props.texte} cle={props.cle} class="font-semibold text-foreground" />
);

const extrait = (t?: string | null, n = 400) => (t && t.length > n ? `${t.slice(0, n)}…` : (t ?? ""));

function Liens(props: { liens?: Lien[] }) {
  return (
    <View class="flex-row flex-wrap gap-2">
      <Each of={props.liens ?? []} key={(l) => l.type}>
        {(l) => (
          <Bouton
            label={l().label}
            ton={l().type === "telephone" ? "principal" : "neutre"}
            onPress={() => ouvrir(l().url)}
          />
        )}
      </Each>
    </View>
  );
}

function mettreEnForme(texte: string) {
  const m = texte.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  const champs = (m?.[1] ?? "")
    .split("\n")
    .map((l) => l.match(/^([a-z_]+):\s*(.*)$/))
    .filter(
      (x): x is RegExpMatchArray =>
        !!x && x[2].trim() !== "" && !["slug", "nom", "google_place_id", "siren", "naf"].includes(x[1]),
    )
    .map((x) => `${x[1].replace(/_/g, " ")} : ${x[2].replace(/^"|"$/g, "")}`);
  const corps = texte.slice(m ? m[0].length : 0).trim();
  return [champs.join("\n"), corps].filter(Boolean).join("\n\n");
}

function Fiche(props: { slug: string; apercu?: string | null; cle?: string; decalage?: number }) {
  const ouvert = signal(false);
  const texte = signal<string | null>(null);
  const basculer = async () => {
    ouvert.set(!ouvert());
    if (!ouvert() || texte() != null) return;
    try {
      const r = await appel<{ texte?: unknown }>(`/api/fiches/${props.slug}`);
      texte.set(mettreEnForme(String(r.texte ?? "")));
    } catch (e) {
      if (!(e instanceof NonConnecte)) texte.set(`Fiche indisponible : ${String((e as Error).message ?? e)}`);
    }
  };
  return (
    <View class="gap-1">
      {ouvert() ? (
        <Text class="text-sm text-foreground">{texte() ?? "Chargement de la fiche…"}</Text>
      ) : (
        <Discret texte={extrait(props.apercu, 240)} cle={props.cle} decalage={props.decalage} />
      )}
      <Button onPress={basculer} class="cursor-pointer self-start py-1">
        <Text class="text-sm font-medium text-blue-600">
          {ouvert() ? "Réduire la fiche" : "Voir la fiche complète"}
        </Text>
      </Button>
    </View>
  );
}

const COULEUR_ETAPE: Record<string, string> = {
  fait: "bg-blue-600 border-blue-600",
  "en-cours": "bg-background border-blue-600",
  "à-faire": "bg-background border-border",
  sautée: "bg-muted border-muted",
};

type ProspectParcours = {
  slug: string;
  nom: string;
  demo_url?: string | null;
  parcours?: ParcoursProspect | null;
};

function Parcours(props: { p: ProspectParcours }) {
  const ouvert = signal(false);
  const etapes = (): Etape[] => props.p.parcours?.etapes ?? [];
  const fin = (): FinParcours | null | undefined => props.p.parcours?.fin;
  const enCours = (): Etape | undefined => etapes().find((e) => e.etat === "en-cours");
  const faites = () => etapes().filter((e) => e.etat === "fait").length;
  const resume = () => {
    const f = fin();
    const enc = enCours();
    if (f) return `${f.label}${f.detail ? ` · ${f.detail}` : ""}`;
    if (enc) return `Étape ${faites() + 1}/${etapes().length} : ${enc.label}${enc.detail ? ` (${enc.detail})` : ""}`;
    return `${faites()}/${etapes().length} étapes`;
  };
  if (!etapes().length) return null;
  return (
    <View class="gap-1">
      <Button onPress={() => ouvert.set(!ouvert())} class="cursor-pointer gap-1">
        <View class="flex-row items-center">
          <Each of={etapes()} key={(e) => e.id}>
            {(e) => (
              <View class={`flex-row items-center ${e().id !== "trouve" ? "flex-1" : ""}`}>
                {e().id !== "trouve" ? (
                  <View class={`h-0.5 flex-1 ${e().etat === "fait" ? "bg-blue-600" : "bg-border"}`} />
                ) : null}
                <View class={`h-3 w-3 rounded-full border-2 ${COULEUR_ETAPE[e().etat] ?? ""}`} />
              </View>
            )}
          </Each>
          {fin() ? <Text class="ml-1 text-sm font-semibold text-red-600">✕</Text> : null}
        </View>
        <Text class="text-sm text-muted-foreground">{resume()}</Text>
      </Button>
      {ouvert() ? (
        <View class="gap-1 rounded-xl bg-muted/50 p-2">
          <Each of={etapes()} key={(e) => e.id}>
            {(e) => (
              <View class="flex-row items-center gap-2">
                <View class={`h-3 w-3 rounded-full border-2 ${COULEUR_ETAPE[e().etat] ?? ""}`} />
                <Text
                  class={`flex-1 text-sm ${e().etat === "sautée" || e().etat === "à-faire" ? "text-muted-foreground" : "text-foreground"} ${e().etat === "en-cours" ? "font-semibold" : ""}`}
                >
                  {[e().label, e().date, e().detail].filter(Boolean).join(" · ")}
                </Text>
              </View>
            )}
          </Each>
          {fin() ? (
            <Text class="text-sm font-semibold text-red-600">{`✕ ${[fin()?.label, fin()?.date, fin()?.detail].filter(Boolean).join(" · ")}`}</Text>
          ) : null}
        </View>
      ) : null}
      {props.p.parcours?.suivante === "relue" && props.p.demo_url ? (
        <View class="flex-row flex-wrap gap-2">
          <Bouton label="Ouvrir la démo" ton="neutre" onPress={() => ouvrir(props.p.demo_url)} />
          <Bouton
            label="J'ai relu la démo"
            onPress={async () =>
              (await confirmer(
                `Démo de ${props.p.nom} relue ?`,
                "Tout est juste : nom, téléphone, adresse, photos, prix, liens.",
              )) && agir(`/api/relectures/${props.p.slug}`, {})
            }
          />
        </View>
      ) : null}
    </View>
  );
}

const dejaRepondu = (item: { consigne?: ConsigneItem | null }) => item.consigne?.statut === "à-traiter";

function parPriorite<T extends { consigne?: ConsigneItem | null }>(items: T[]): T[] {
  return [...items].sort((a, b) => Number(dejaRepondu(a)) - Number(dejaRepondu(b)));
}

function Apercu(props: { texte?: string | null; n?: number; cle?: string; decalage?: number }) {
  const ouvert = signal(false);
  const n = () => props.n ?? 160;
  const long = () => (props.texte ?? "").length > n();
  // Une occurrence cachée dans la partie tronquée doit rester visible, comme dans un navigateur.
  const deplie = () => ouvert() || !long() || occurrences(props.texte ?? "").some(([a]) => a >= n());
  return (
    <View class="gap-1">
      <Surligne
        texte={deplie() ? (props.texte ?? "") : extrait(props.texte, n())}
        cle={props.cle}
        decalage={props.decalage}
        class="text-sm text-foreground"
      />
      {long() ? (
        <Button onPress={() => ouvert.set(!ouvert())} class="cursor-pointer self-start py-1">
          <Text class="text-sm font-medium text-blue-600">{ouvert() ? "Réduire" : "Voir le contexte"}</Text>
        </Button>
      ) : null}
    </View>
  );
}

type ActionReponse = {
  label: string;
  ton?: "principal" | "danger" | "neutre";
  onPress: (texte: string) => unknown;
};

function Reponse(props: {
  cible: string;
  consigne?: ConsigneItem | null;
  placeholder: string;
  actions?: ActionReponse[];
  envoi?: string;
}) {
  const texte = signal("");
  const envoyer = async () => {
    const t = texte().trim();
    if (!t) return;
    if (await agir("/api/consignes", { cible: props.cible, texte: t })) texte.set("");
  };
  const derniere = () => props.consigne ?? null;
  if (derniere()?.statut === "à-traiter") {
    return (
      <View class="gap-1">
        <Text class="text-xs text-muted-foreground">Envoyée à l'agent</Text>
        <Text class="text-sm text-foreground">{derniere()?.texte}</Text>
      </View>
    );
  }
  return (
    <View class="gap-2">
      <Input
        multiline
        value={texte()}
        onChange={({ value }) => texte.set(value)}
        placeholder={props.placeholder}
        accessibilityLabel="Réponse en texte libre"
        autoCapitalize="sentences"
        class="h-20 rounded-(--radius) border border-border px-3 py-2 text-sm text-foreground"
      />
      <View class="flex-row flex-wrap gap-2">
        <Bouton label={props.envoi ?? "Envoyer à l'agent"} onPress={envoyer} />
      </View>
      {derniere()?.statut === "traitée" ? (
        <Text class="text-xs text-muted-foreground">
          {`Traitée${derniere()?.traitement ? ` : ${derniere()?.traitement}` : ""}`}
        </Text>
      ) : null}
      {props.actions?.length ? (
        <View class="flex-row flex-wrap gap-2">
          <Each of={props.actions} key={(a) => a.label}>
            {(a) => (
              <Bouton
                label={a().label}
                ton={a().ton}
                onPress={() => {
                  void a().onPress(texte().trim());
                }}
              />
            )}
          </Each>
        </View>
      ) : null}
    </View>
  );
}

const RETOURS: { id: string; label: string; ton?: "danger" | "neutre" }[] = [
  { id: "interesse", label: "Intéressé", ton: "neutre" },
  { id: "pas-interesse", label: "Pas intéressé", ton: "neutre" },
  { id: "stop", label: "Ne plus contacter", ton: "danger" },
];

const ligneCarte = (c: CarteAValider) => [c.metier, c.ville].filter(Boolean).join(" · ");
const ligneDestinataire = (c: CarteAValider) =>
  c.mode === "email" ? `Email à ${c.destinataire}` : `WhatsApp ou SMS au ${c.destinataire}`;
const ligneReponse = (r: { de?: string | null; type?: string | null; prospect?: string | null }) =>
  [r.de, r.type, r.prospect].filter(Boolean).join(" · ");
const ligneRelance = (p: ResumeFiche) => [p.statut, p.ville, p.prochaine_action].filter(Boolean).join(" · ");
const ligneFiche = (p: ResumeFiche) =>
  [p.statut, p.metier, p.ville, p.score != null ? `score ${p.score}` : null, p.canal].filter(Boolean).join(" · ");
const extraitFiche = (t?: string | null) => extrait(t, 240);

// L'app ne peut pas savoir si le message est parti : le dirigeant le confirme.
async function envoyerMessage(c: CarteAValider, canal: "whatsapp" | "sms") {
  const texte = encodeURIComponent(c.message);
  const url =
    canal === "whatsapp" ? `https://wa.me/${c.mobile?.slice(1)}?text=${texte}` : `sms:${c.mobile}?body=${texte}`;
  try {
    await openUrl(url);
  } catch (e) {
    erreur.set(String((e as Error)?.message ?? e));
    return;
  }
  if (await confirmer("Message parti ?", "Confirme seulement s'il est envoyé. Sinon annule : rien ne change."))
    await agir(`/api/messages/${c.fichier}`, { canal, expire: c.expire, version: c.version });
}

function AValider(props: { c: CarteAValider }) {
  const c = () => props.c;
  const cle = () => `valider:${c().slug}`;
  const actions = (): ActionReponse[] => {
    const envoi: ActionReponse[] =
      c().mode === "email"
        ? [
            {
              label: "Valider et envoyer",
              onPress: async () =>
                (await confirmer(`Envoyer à ${c().nom} ?`, "L'email part au prochain envoi (matin ouvré).")) &&
                agir(`/api/emails/${c().fichier}`, { decision: "valider", version: c().version }),
            },
          ]
        : [
            { label: "Envoyer par WhatsApp", onPress: () => envoyerMessage(c(), "whatsapp") },
            { label: "Envoyer par SMS", onPress: () => envoyerMessage(c(), "sms") },
          ];
    return [
      ...envoi,
      {
        label: "Écarter",
        ton: "danger",
        onPress: async () =>
          (await confirmer(`Écarter ${c().nom} ?`, "Aucun message ne lui sera envoyé.")) &&
          agir(`/api/prospects/${c().slug}/ecarter`, { fichier: c().fichier }),
      },
    ];
  };
  return (
    <Carte cle={cle()}>
      <Gras texte={c().nom} cle={cle()} />
      <Discret texte={ligneCarte(c())} cle={cle()} decalage={compter(c().nom)} />
      <View class="flex-row flex-wrap gap-2">
        <Bouton label="Ouvrir la démo" ton="neutre" onPress={() => ouvrir(c().demo_url)} />
      </View>
      {c().controle ? (
        <View class="gap-1">
          <Text class="text-sm text-muted-foreground">{`Site testé et relu le ${c().controle?.date}`}</Text>
          <Each of={c().controle?.remarques ?? []} key={(r) => r}>
            {(r) => <Text class="text-sm text-foreground">{`À vérifier : ${r()}`}</Text>}
          </Each>
        </View>
      ) : null}
      <View class="gap-1 rounded-xl bg-muted/50 p-3">
        <Discret texte={ligneDestinataire(c())} cle={cle()} decalage={compter(c().nom, ligneCarte(c()))} />
        {c().objet ? <Text class="text-sm font-semibold text-foreground">{c().objet}</Text> : null}
        <Surligne
          texte={c().message}
          cle={cle()}
          decalage={compter(c().nom, ligneCarte(c()), ligneDestinataire(c()))}
          class="text-sm text-foreground"
        />
      </View>
      <Reponse
        cible={`email:${c().fichier}`}
        consigne={c().consigne}
        placeholder="À corriger dans le message ou le site…"
        envoi="Demander la correction"
        actions={actions()}
      />
    </Carte>
  );
}

function EnAttente(props: { p: ResumeFiche }) {
  const p = () => props.p;
  const cle = () => `attente:${p().slug}`;
  const noter = async (resultat: string, note: string, label: string) =>
    (await confirmer(`${p().nom} : ${label} ?`)) &&
    agir(`/api/appels/${p().slug}`, note ? { resultat, note } : { resultat });
  return (
    <Carte cle={cle()}>
      <Gras texte={p().nom} cle={cle()} />
      <Discret texte={ligneRelance(p())} cle={cle()} decalage={compter(p().nom)} />
      <Parcours p={p()} />
      <Liens liens={p().liens} />
      <Reponse
        cible={`relance:${p().slug}`}
        consigne={p().consigne}
        placeholder="Ce qu'il a répondu, ou ce qu'il faut faire…"
        actions={RETOURS.map((r) => ({
          label: r.label,
          ton: r.ton,
          onPress: (note) => noter(r.id, note, r.label),
        }))}
      />
    </Carte>
  );
}

function AFaire() {
  const f = () => etat()?.aFaire;
  const aValider = () => parPriorite(f()?.aValider ?? []);
  const enAttente = () => parPriorite(f()?.enAttente ?? []);
  const enPreparation = () => f()?.enPreparation ?? [];
  // Les premiers contacts sont dans « À valider » : restent les réponses et relances par email.
  const emails = () => {
    const enCarte = new Set(aValider().map((c) => c.fichier));
    return parPriorite((f()?.emailsAValider ?? []).filter((e) => !enCarte.has(e.fichier)));
  };
  const relances = () => {
    const attente = new Set(enAttente().map((p) => p.slug));
    return parPriorite((f()?.actionsDues ?? []).filter((p) => !attente.has(p.slug)));
  };
  effect(() => {
    if (!filtre().trim()) return unites.set([]);
    const a = f();
    if (!a) return unites.set([]);
    unites.set(
      [
        ...aValider().map((x) => ({
          cle: `valider:${x.slug}`,
          n: compter(x.nom, ligneCarte(x), ligneDestinataire(x), x.message),
        })),
        ...parPriorite(a.reponses).map((x) => ({
          cle: `reponse:${x.fichier}`,
          n: compter(x.objet ?? x.fichier, ligneReponse(x), x.texte),
        })),
        ...enAttente().map((x) => ({ cle: `attente:${x.slug}`, n: compter(x.nom, ligneRelance(x)) })),
        ...emails().map((x) => ({
          cle: `email:${x.fichier}`,
          n: compter(x.objet ?? x.fichier, `À : ${x.a ?? x.email ?? x.prospect ?? "?"}`, x.corps),
        })),
        ...parPriorite(a.demandes).map((x) => ({ cle: `demande:${x.fichier}`, n: compter(x.titre, x.texte) })),
        ...relances().map((x) => ({
          cle: `relance:${x.slug}`,
          n: compter(x.nom, ligneRelance(x), extraitFiche(x.motif)),
        })),
      ].filter((u) => u.n > 0),
    );
  });
  const cles = () => [
    ...aValider().map((c) => `valider:${c.slug}`),
    ...parPriorite(f()?.reponses ?? []).map((r) => `reponse:${r.fichier}`),
    ...enAttente().map((p) => `attente:${p.slug}`),
    ...emails().map((e) => `email:${e.fichier}`),
    ...parPriorite(f()?.demandes ?? []).map((d) => `demande:${d.fichier}`),
    ...relances().map((p) => `relance:${p.slug}`),
  ];
  const aller = (delta: 1 | -1) => {
    const cle = carteVoisine(cles(), carteActive(), delta);
    if (!cle) return;
    carteActive.set(cle);
    refsCartes.get(cle)?.reveal({ vertical: "center", animated: true });
  };
  effect(() => {
    const opts = { when: "notEditing" as const, repeat: true };
    const offJ = keymap.bind("j", () => aller(1), opts);
    const offK = keymap.bind("k", () => aller(-1), opts);
    return () => {
      offJ();
      offK();
    };
  });
  return (
    <View class="gap-2">
      <Titre texte="À valider" nombre={aValider().length} />
      <Each of={aValider()} key={(c) => c.slug}>
        {(c) => <AValider c={c()} />}
      </Each>

      <Titre texte="Réponses reçues" nombre={(f()?.reponses ?? []).length} />
      <Each of={parPriorite(f()?.reponses ?? [])} key={(r) => r.fichier}>
        {(r) => (
          <Carte cle={`reponse:${r().fichier}`}>
            <Gras texte={r().objet ?? r().fichier} cle={`reponse:${r().fichier}`} />
            <Discret
              texte={ligneReponse(r())}
              cle={`reponse:${r().fichier}`}
              decalage={compter(r().objet ?? r().fichier)}
            />
            <Apercu
              texte={r().texte}
              cle={`reponse:${r().fichier}`}
              decalage={compter(r().objet ?? r().fichier, ligneReponse(r()))}
            />
            <Reponse
              cible={`reponse:${r().fichier}`}
              consigne={r().consigne}
              placeholder="Ce que tu veux répondre, ou comment traiter ce message…"
              actions={[
                {
                  label: "Marquer comme traitée",
                  ton: "neutre",
                  onPress: () => agir(`/api/reponses/${r().fichier}`, {}),
                },
              ]}
            />
          </Carte>
        )}
      </Each>

      <Titre texte="En attente de réponse" nombre={enAttente().length} />
      <Each of={enAttente()} key={(p) => p.slug}>
        {(p) => <EnAttente p={p()} />}
      </Each>

      <Titre texte="Autres emails à valider" nombre={emails().length} />
      <Each of={emails()} key={(e) => e.fichier}>
        {(e) => (
          <Carte cle={`email:${e().fichier}`}>
            <Gras texte={e().objet ?? e().fichier} cle={`email:${e().fichier}`} />
            <Discret
              texte={`À : ${e().a ?? e().email ?? e().prospect ?? "?"}`}
              cle={`email:${e().fichier}`}
              decalage={compter(e().objet ?? e().fichier)}
            />
            <Apercu
              texte={e().corps}
              cle={`email:${e().fichier}`}
              decalage={compter(e().objet ?? e().fichier, `À : ${e().a ?? e().email ?? e().prospect ?? "?"}`)}
            />
            <Reponse
              cible={`email:${e().fichier}`}
              consigne={e().consigne}
              placeholder="Ce qu'il faut changer dans cet email, ou pourquoi le garder / le refuser…"
              actions={[
                {
                  label: "Valider",
                  onPress: async () =>
                    (await confirmer("Valider cet email ?", "Il partira au prochain envoi.")) &&
                    agir(`/api/emails/${e().fichier}`, { decision: "valider" }),
                },
                {
                  label: "Refuser",
                  ton: "danger",
                  onPress: async () =>
                    (await confirmer("Refuser cet email ?")) &&
                    agir(`/api/emails/${e().fichier}`, { decision: "refuser" }),
                },
              ]}
            />
          </Carte>
        )}
      </Each>

      <Titre texte="Demandes des agents" nombre={(f()?.demandes ?? []).length} />
      <Each of={parPriorite(f()?.demandes ?? [])} key={(d) => d.fichier}>
        {(d) => (
          <Carte cle={`demande:${d().fichier}`}>
            <Gras texte={d().titre} cle={`demande:${d().fichier}`} />
            <Apercu texte={d().texte} cle={`demande:${d().fichier}`} decalage={compter(d().titre)} />
            <Reponse
              cible={`demande:${d().fichier}`}
              consigne={d().consigne}
              placeholder="Ta décision et pourquoi, ou ce qu'il faut regarder avant de trancher…"
              actions={[
                {
                  label: "Valider",
                  onPress: async () =>
                    (await confirmer(`Valider : ${d().titre} ?`)) &&
                    agir(`/api/demandes/${d().fichier}`, { decision: "validée" }),
                },
                {
                  label: "Refuser",
                  ton: "danger",
                  onPress: async () =>
                    (await confirmer(`Refuser : ${d().titre} ?`)) &&
                    agir(`/api/demandes/${d().fichier}`, { decision: "refusée" }),
                },
              ]}
            />
          </Carte>
        )}
      </Each>

      <Titre texte="Relances dues" nombre={relances().length} />
      <Each of={relances()} key={(p) => p.slug}>
        {(p) => (
          <Carte cle={`relance:${p().slug}`}>
            <Gras texte={p().nom} cle={`relance:${p().slug}`} />
            <Discret texte={ligneRelance(p())} cle={`relance:${p().slug}`} decalage={compter(p().nom)} />
            <Fiche
              slug={p().slug}
              apercu={p().motif}
              cle={`relance:${p().slug}`}
              decalage={compter(p().nom, ligneRelance(p()))}
            />
            <Parcours p={p()} />
            <Liens liens={p().liens} />
            <Reponse
              cible={`relance:${p().slug}`}
              consigne={p().consigne}
              placeholder="Ce qu'il faut faire de cette relance, ou quand la reprendre…"
            />
          </Carte>
        )}
      </Each>

      <Titre texte="En préparation" nombre={enPreparation().length} />
      <Each of={enPreparation()} key={(p) => p.slug}>
        {(p) => <Discret texte={`${p().nom} : ${p().raison}`} />}
      </Each>
    </View>
  );
}

function Prospects() {
  const voirPerdus = signal(false);
  const liste = (): ResumeFiche[] =>
    (etat()?.fiches ?? []).filter((p) => voirPerdus() || !["perdu", "opposé"].includes(p.statut));
  effect(() => {
    if (!filtre().trim()) return unites.set([]);
    unites.set(
      liste()
        .map((p) => ({ cle: `fiche:${p.slug}`, n: compter(p.nom, ligneFiche(p), extraitFiche(p.motif)) }))
        .filter((u) => u.n > 0),
    );
  });
  const compte = (): [string, number][] => Object.entries(etat()?.parStatut ?? {}).filter(([, n]) => n > 0);
  return (
    <View class="gap-2">
      <View class="mt-4 flex-row flex-wrap gap-2">
        <Each of={compte()} key={(c) => c[0]}>
          {(c) => (
            <View class="rounded-(--radius) bg-muted px-3 py-1">
              <Text class="text-sm text-foreground">{`${c()[0]} : ${c()[1]}`}</Text>
            </View>
          )}
        </Each>
      </View>
      <Bouton
        label={voirPerdus() ? "Cacher les perdus" : "Voir aussi les perdus"}
        ton="neutre"
        onPress={() => voirPerdus.set(!voirPerdus())}
      />
      <Each of={liste()} key={(p) => p.slug}>
        {(p) => (
          <Carte cle={`fiche:${p().slug}`}>
            <Gras texte={p().nom} cle={`fiche:${p().slug}`} />
            <Discret texte={ligneFiche(p())} cle={`fiche:${p().slug}`} decalage={compter(p().nom)} />
            <Parcours p={p()} />
            <Fiche
              slug={p().slug}
              apercu={p().motif}
              cle={`fiche:${p().slug}`}
              decalage={compter(p().nom, ligneFiche(p()))}
            />
            <Liens liens={p().liens} />
          </Carte>
        )}
      </Each>
    </View>
  );
}

const LANCABLES = [
  { nom: "recevoir", label: "Lire les boîtes mail" },
  { nom: "qualifier", label: "Qualifier les prospects" },
  { nom: "envoyer", label: "Envoyer les emails validés" },
  { nom: "prospection", label: "Chercher des prospects" },
];

function Workflows() {
  const run = (nom: string): WorkflowRun | undefined => etat()?.workflows?.[nom];
  const resume = (r: WorkflowRun | undefined) =>
    r
      ? `${r.conclusion ?? r.statut} · ${String(r.date ?? "")
          .slice(0, 16)
          .replace("T", " ")} · ${r.evenement}`
      : "jamais lancé";
  effect(() => {
    if (!filtre().trim()) return unites.set([]);
    unites.set(
      LANCABLES.map((w) => ({
        cle: `workflow:${w.nom}`,
        n: compter(w.label, `Dernier : ${resume(run(w.nom))}`),
      })).filter((u) => u.n > 0),
    );
  });
  return (
    <View class="gap-2">
      <Titre texte="Workflows" />
      <Each of={LANCABLES} key={(w) => w.nom}>
        {(w) => (
          <Carte cle={`workflow:${w().nom}`}>
            <Gras texte={w().label} cle={`workflow:${w().nom}`} />
            <Discret
              texte={`Dernier : ${resume(run(w().nom))}`}
              cle={`workflow:${w().nom}`}
              decalage={compter(w().label)}
            />
            <View class="flex-row gap-2">
              <Bouton
                label="Lancer"
                onPress={async () =>
                  (await confirmer(`Lancer « ${w().label} » ?`)) && agir(`/api/workflows/${w().nom}`, {})
                }
              />
              {run(w().nom)?.url ? (
                <Bouton label="Voir sur GitHub" ton="neutre" onPress={() => ouvrir(run(w().nom)?.url)} />
              ) : null}
            </View>
          </Carte>
        )}
      </Each>
    </View>
  );
}

function Connexion() {
  return (
    <View class="flex-1 gap-2 bg-background pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]">
      <View class="px-4 pt-4">
        <Text class="text-xl font-semibold text-foreground">Cockpit durot</Text>
        <Discret texte="Connecte-toi avec ton email : Cloudflare t'envoie un code." />
      </View>
      <WebView
        src={`${SERVICE}/connexion-app`}
        style={{ flex: 1 }}
        onMessage={(e) => {
          try {
            const { jeton: j } = JSON.parse(e.data);
            if (j) enregistrerJeton(j).then(() => charger());
          } catch {}
        }}
      />
    </View>
  );
}

function Principal() {
  const helpOpen = signal(false);
  const shortcutQuery = signal("");
  const shortcutHighlighted = signal<string | null>(null);
  const searchOpen = signal(false);
  const searchQuery = signal("");
  const searchFilter = signal<SearchFilter>("all");
  const searchHighlighted = signal<string | null>(null);
  const searchResults = signal<SearchResult[]>([]);
  let palette: CommandRef | undefined;
  let searchPalette: CommandRef | undefined;

  const visibleShortcuts = () => filterShortcuts(shortcutQuery());
  const moveShortcut = (delta: 1 | -1) => {
    const next = stepShortcut(visibleShortcuts(), shortcutHighlighted(), delta);
    if (!next) return;
    shortcutHighlighted.set(next.id);
    palette?.highlight(next.id);
  };
  const parsedSearch = () => parseSearchQuery(searchQuery());
  const activeSearchFilter = (): SearchFilter | null => {
    const parsed = parsedSearch();
    return parsed.tag !== null ? parsed.filter : searchFilter();
  };
  const visibleResults = () => {
    const parsed = parsedSearch();
    const filter = parsed.tag !== null ? parsed.filter : searchFilter();
    if (filter === null) return [];
    return searchAll(searchDocsIndex() ?? [], etat()?.fiches ?? [], parsed.text, filter);
  };
  const moveSearchResult = (delta: 1 | -1) => {
    const next = stepResult(searchResults(), searchHighlighted(), delta);
    if (!next) return;
    searchHighlighted.set(next.id);
    searchPalette?.highlight(next.id);
  };
  effect(() => {
    const results = visibleResults();
    searchResults.set(results);
    if (!searchOpen()) return;
    const current = searchHighlighted();
    if (current && results.some((result) => result.id === current)) return;
    searchHighlighted.set(results[0]?.id ?? null);
  });
  effect(() => {
    if (!helpOpen()) return;
    // Command only binds Up/Down; keep Emacs navigation working in its field.
    const unbindNext = keymap.bind("ctrl+n", () => moveShortcut(1), {
      when: "always",
      repeat: true,
      overFocused: true,
    });
    const unbindPrevious = keymap.bind("ctrl+p", () => moveShortcut(-1), {
      when: "always",
      repeat: true,
      overFocused: true,
    });
    const unbindCancel = keymap.bind("ctrl+c", () => helpOpen.set(false), {
      when: "always",
      overFocused: true,
    });
    return () => {
      unbindNext();
      unbindPrevious();
      unbindCancel();
    };
  });

  const loadSearchDocs = async () => {
    if (searchDocsLoading()) return;
    searchDocsLoading.set(true);
    searchDocsError.set(null);
    try {
      const docs = await chargerTousDocs();
      searchHighlighted.set(null);
      searchDocsIndex.set(docs);
    } catch (e) {
      if (!(e instanceof NonConnecte)) searchDocsError.set(String((e as Error)?.message ?? e));
    } finally {
      searchDocsLoading.set(false);
    }
  };
  const openSearch = () => {
    helpOpen.set(false);
    searchQuery.set("");
    searchFilter.set("all");
    searchHighlighted.set(null);
    searchOpen.set(true);
    if (searchDocsIndex() === null && !searchDocsLoading()) void loadSearchDocs();
  };
  const selectFilter = (filter: SearchFilter) => {
    const parsed = parsedSearch();
    if (parsed.tag !== null) searchQuery.set(parsed.text);
    searchFilter.set(filter);
  };
  const openSearchResult = (id: string) => {
    const result = searchResults().find((item) => item.id === id);
    if (!result) return;
    searchOpen.set(false);
    if (result.target.kind === "doc") {
      onglet.set("docs");
      ouvrirDocument(result.target.path);
    } else {
      onglet.set("prospects");
    }
  };
  effect(() => {
    if (!searchOpen()) return;
    const unbindDown = keymap.bind("down", () => moveSearchResult(1), {
      when: "always",
      repeat: true,
      overFocused: true,
    });
    const unbindUp = keymap.bind("up", () => moveSearchResult(-1), {
      when: "always",
      repeat: true,
      overFocused: true,
    });
    const unbindNext = keymap.bind("ctrl+n", () => moveSearchResult(1), {
      when: "always",
      repeat: true,
      overFocused: true,
    });
    const unbindPrevious = keymap.bind("ctrl+p", () => moveSearchResult(-1), {
      when: "always",
      repeat: true,
      overFocused: true,
    });
    const unbindEnter = keymap.bind(
      "enter",
      () => {
        const id = searchHighlighted() ?? searchResults()[0]?.id;
        if (id) openSearchResult(id);
      },
      { when: "always", overFocused: true },
    );
    const unbindEscape = keymap.bind("escape", () => searchOpen.set(false), {
      when: "always",
      overFocused: true,
    });
    const unbindCancel = keymap.bind("ctrl+c", () => searchOpen.set(false), {
      when: "always",
      overFocused: true,
    });
    return () => {
      unbindDown();
      unbindUp();
      unbindNext();
      unbindPrevious();
      unbindEnter();
      unbindEscape();
      unbindCancel();
    };
  });
  const searchFooter = () => {
    const parsed = parsedSearch();
    const filter = parsed.tag !== null ? parsed.filter : searchFilter();
    const count = searchResults().length;
    const noun = parsed.text ? "résultat" : "élément";
    let scope = "";
    if (parsed.tag !== null && parsed.tag === "") scope = " · tapez un tag (docs, prospects)";
    else if (parsed.tag !== null && parsed.filter === null) scope = ` · tag inconnu : ${parsed.tag}`;
    else if (filter && filter !== "all") scope = ` · ${SEARCH_FILTERS.find((item) => item.id === filter)?.label ?? ""}`;
    return `${count} ${noun}${count > 1 ? "s" : ""}${scope} · Entrée ouvrir · Échap fermer`;
  };
  const searchEmpty = () => {
    if (searchDocsLoading() && searchDocsIndex() === null) return "Chargement des documents…";
    const parsed = parsedSearch();
    if (parsed.tag !== null && parsed.tag !== "" && parsed.filter === null)
      return `Tag inconnu : ${parsed.tag}. Tags : docs, prospects.`;
    return parsed.text ? "Aucun résultat." : "Tapez pour rechercher dans les docs et les prospects.";
  };

  const runShortcut = (id: ShortcutId) => {
    if (id === "refresh") {
      actualiser();
      return;
    }
    if (id === "search") {
      if (searchOpen()) searchOpen.set(false);
      else openSearch();
      return;
    }
    if (id === "prev-tab" || id === "next-tab") {
      const ordre = ["faire", "prospects", "workflows", "docs"];
      const i = Math.max(0, ordre.indexOf(onglet()));
      const pas = id === "next-tab" ? 1 : -1;
      onglet.set(ordre[(i + pas + ordre.length) % ordre.length]);
      return;
    }
    if (id === "find") {
      searchOpen.set(false);
      helpOpen.set(false);
      ouvrirFiltre();
      return;
    }
    if (id === "help") {
      searchOpen.set(false);
      const first = filterShortcuts("")[0];
      shortcutQuery.set("");
      shortcutHighlighted.set(first?.id ?? null);
      if (first) palette?.highlight(first.id);
      helpOpen.set(true);
      return;
    }
    onglet.set(id);
    helpOpen.set(false);
    searchOpen.set(false);
  };
  bindShortcuts(runShortcut);
  effect(() => {
    unites();
    suivreRecherche();
  });
  effect(() => {
    if (!filtreOuvert()) return;
    const offEsc = keymap.bind("escape", fermerFiltre, { when: "always", overFocused: true });
    const offEnter = keymap.bind("enter", () => aller(1), { when: "always", overFocused: true, repeat: true });
    const offPrev = keymap.bind("shift+enter", () => aller(-1), { when: "always", overFocused: true, repeat: true });
    const offG = keymap.bind("mod+g", () => aller(1), { when: "always", overFocused: true, repeat: true });
    const offShiftG = keymap.bind("mod+shift+g", () => aller(-1), { when: "always", overFocused: true, repeat: true });
    return () => {
      offEsc();
      offEnter();
      offPrev();
      offG();
      offShiftG();
    };
  });
  const tab = (valeur: string, label: string) => (
    <Tab
      selected={onglet() === valeur}
      onPress={() => onglet.set(valeur)}
      class="group flex-1 cursor-pointer items-center rounded-(--radius) px-2 py-2"
    >
      <Text class="text-sm text-muted-foreground group-selected:text-foreground">{label}</Text>
    </Tab>
  );
  // L'en-tête flotte au-dessus de la liste : une cale en haut du contenu laisse sa place.
  return (
    <View class="flex-1 bg-background">
      <If
        when={onglet() === "docs"}
        else={
          <Scroll
            class="absolute inset-0"
            scrollbar={false}
            refreshing={tire()}
            refreshIndicator={{ height: ESPACE_SPINNER }}
            pullValue={tirage}
            onRefresh={actualiser}
          >
            <View class="pt-[calc(env(safe-area-inset-top)+120px)]" />
            <View
              selectable={platform.os !== "android" && platform.os !== "ios"}
              class="gap-2 px-4 pb-[calc(env(safe-area-inset-bottom)+24px)]"
            >
              {onglet() === "faire" ? <AFaire /> : onglet() === "prospects" ? <Prospects /> : <Workflows />}
            </View>
          </Scroll>
        }
      >
        <View class="absolute inset-0 pt-[calc(env(safe-area-inset-top)+120px)] pb-[env(safe-area-inset-bottom)]">
          <Docs refreshing={tire()} pullValue={tirage} refreshHeight={ESPACE_SPINNER} onRefresh={actualiser} />
        </View>
      </If>
      <View class="pointer-events-none absolute top-0 left-0 right-0 items-center pt-[calc(env(safe-area-inset-top)+120px)]">
        <View
          class="h-14 items-center justify-center"
          style={{ opacity: tirage.interpolate({ inputRange: [0, ESPACE_SPINNER], outputRange: [0, 1] }) }}
        >
          <View class="h-6 w-6 animate-spin rounded-full border-2 border-muted border-t-blue-600" />
        </View>
      </View>
      <View class="absolute top-0 left-0 right-0 border-b border-border/60 bg-background/80 backdrop-blur-xl pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] pb-3">
        <View class="flex-row items-center justify-between gap-2 px-4 pt-3">
          <View class="flex-1">
            <Text class="text-xl font-semibold text-foreground">Cockpit durot</Text>
            <Discret texte={occupe() ? "Chargement…" : etat()?.date ? `État du ${etat()?.date}` : ""} />
          </View>
          <View class="flex-row items-center gap-2">
            <Bouton label="Rechercher" ton="neutre" onPress={openSearch} />
            <Bouton
              label="Déconnexion"
              ton="neutre"
              onPress={async () => (await confirmer("Se déconnecter ?")) && oublierJeton()}
            />
          </View>
        </View>
        <View class="px-4 pt-3">
          <Tabs
            class="flex-row self-stretch gap-1 rounded-xl bg-muted p-1"
            indicatorClass="inset-y-1 rounded-(--radius) bg-background"
          >
            {tab("faire", "À faire")}
            {tab("prospects", "Prospects")}
            {tab("workflows", "Workflows")}
            {tab("docs", "Docs")}
          </Tabs>
        </View>
        <If when={majPrete()}>
          {(v) => (
            <View class="mx-4 mt-3 flex-row items-center justify-between gap-2 rounded-xl bg-blue-600/15 px-3 py-2">
              <Text class="text-sm text-foreground">{`Version ${v()} prête, installée à la prochaine ouverture.`}</Text>
              <Bouton label="Redémarrer" onPress={redemarrer} />
            </View>
          )}
        </If>
        <If when={erreur()}>
          {(e) => (
            <View class="mx-4 mt-3 rounded-(--radius) bg-red-100 p-3">
              <Text class="text-sm text-red-800">{e()}</Text>
            </View>
          )}
        </If>
      </View>
      <If when={filtreOuvert()}>
        {() => (
          <View class="pointer-events-none absolute top-0 right-4 left-4 items-end pt-[calc(env(safe-area-inset-top)+128px)]">
            <View class="pointer-events-auto w-80 max-w-full flex-row items-center gap-2 rounded-xl border border-border bg-background p-1.5 shadow-lg">
              <View class="flex-1">
                <LineInput
                  value={filtre()}
                  onChange={(v) => filtre.set(v)}
                  placeholder="Rechercher dans la page…"
                  focusKey={demandeFocus()}
                  keys={{
                    "ctrl+enter": () => aller(1),
                    "ctrl+shift+enter": () => aller(-1),
                    "ctrl+m": () => aller(1),
                    "ctrl+shift+m": () => aller(-1),
                  }}
                  autoFocus
                  accessibilityLabel="Rechercher dans la page"
                  class="rounded-(--radius) px-2 py-1 text-sm text-foreground"
                />
              </View>
              <Text class="text-xs text-muted-foreground">
                {filtreActif() ? `${positionCourante()}/${totalMatches()}` : ""}
              </Text>
              <Button
                onPress={() => aller(-1)}
                accessibilityLabel="Occurrence précédente"
                class="cursor-pointer px-1.5 py-1"
              >
                <Text class="text-sm text-muted-foreground">↑</Text>
              </Button>
              <Button
                onPress={() => aller(1)}
                accessibilityLabel="Occurrence suivante"
                class="cursor-pointer px-1.5 py-1"
              >
                <Text class="text-sm text-muted-foreground">↓</Text>
              </Button>
              <Button onPress={fermerFiltre} accessibilityLabel="Fermer la recherche" class="cursor-pointer px-2 py-1">
                <Text class="text-sm text-muted-foreground">✕</Text>
              </Button>
            </View>
          </View>
        )}
      </If>
      <Dialog
        open={helpOpen()}
        animation="fade"
        closeOnEscape={false}
        accessibilityLabel="Raccourcis clavier"
        backdropStyle={{ backgroundColor: "rgba(0, 0, 0, 0.4)" }}
        class="overflow-hidden rounded-2xl border border-border bg-background"
        style={{ margin: "auto", width: 560, maxWidth: "90%", padding: 16, gap: 12 }}
        onOpenChange={({ open }) => helpOpen.set(open)}
      >
        <Command
          ref={(ref) => {
            palette = ref;
          }}
          items={shortcutItems(visibleShortcuts())}
          query={shortcutQuery()}
          filterable={false}
          autoFocus
          placeholder="Filtrer les raccourcis…"
          accessibilityLabel="Raccourcis clavier"
          searchAccessibilityLabel="Filtrer les raccourcis"
          searchBarClass="rounded-(--radius) border border-border px-3 py-2"
          searchClass="text-sm text-foreground"
          listClass="max-h-80"
          itemClass="group cursor-pointer rounded-(--radius) px-2 py-2 focus:bg-muted"
          groupClass="px-2 pt-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
          separatorClass="h-px bg-border"
          header={<Text class="text-base font-semibold text-foreground">Raccourcis clavier</Text>}
          empty={<Text class="px-2 py-4 text-sm text-muted-foreground">Aucun raccourci trouvé.</Text>}
          renderItem={(entry) => (
            <View class="flex-row items-center justify-between gap-4">
              <Text class="text-sm text-foreground">{entry.label}</Text>
              <Text class="text-xs text-muted-foreground">{entry.id === "help" ? "?" : entry.shortcutLabel}</Text>
            </View>
          )}
          onQueryChange={({ query }) => {
            shortcutQuery.set(query);
            const first = filterShortcuts(query)[0];
            shortcutHighlighted.set(first?.id ?? null);
          }}
          onHighlightChange={({ highlighted }) => shortcutHighlighted.set(highlighted)}
          onCancel={() => helpOpen.set(false)}
          onSelect={({ id }) => {
            const shortcut = SHORTCUTS.find((item) => item.id === id);
            if (!shortcut) return;
            helpOpen.set(false);
            if (shortcut.id !== "help") runShortcut(shortcut.id);
          }}
        />
      </Dialog>
      <Dialog
        open={searchOpen()}
        testID="recherche"
        animation="fade"
        closeOnEscape={false}
        accessibilityLabel="Recherche"
        backdropStyle={{ backgroundColor: "rgba(0, 0, 0, 0.4)" }}
        class="overflow-hidden rounded-2xl border border-border bg-background"
        style={{
          marginLeft: "auto",
          marginRight: "auto",
          marginTop: 64,
          marginBottom: "auto",
          width: 640,
          maxWidth: "92%",
          padding: 16,
          gap: 12,
        }}
        onOpenChange={({ open }) => searchOpen.set(open)}
      >
        <View class="gap-3">
          <View class="gap-2">
            <LineInput
              value={searchQuery()}
              onChange={(value) => searchQuery.set(value)}
              placeholder="Rechercher partout…"
              autoCapitalize="none"
              autoCorrect={false}
              autoFocus
              accessibilityLabel="Rechercher partout"
              class="rounded-(--radius) border border-border px-3 py-2 text-foreground"
            />
            <View class="flex-row flex-wrap gap-2">
              <Each of={SEARCH_FILTERS} key={(filter) => filter.id}>
                {(filter) => (
                  <Button
                    onPress={() => selectFilter(filter().id)}
                    selected={activeSearchFilter() === filter().id}
                    accessibilityLabel={`Filtrer : ${filter().label}`}
                    class={`cursor-pointer rounded-(--radius) px-2.5 py-1 ${
                      activeSearchFilter() === filter().id ? "bg-blue-600" : "bg-muted"
                    }`}
                  >
                    <Text
                      class={`text-xs font-medium ${
                        activeSearchFilter() === filter().id ? "text-white" : "text-foreground"
                      }`}
                    >
                      {filter().label}
                    </Text>
                  </Button>
                )}
              </Each>
            </View>
          </View>
          <Command
            ref={(ref) => {
              searchPalette = ref;
            }}
            items={searchItems(searchResults())}
            filterable={false}
            searchable={false}
            loading={searchDocsLoading() && searchDocsIndex() === null}
            accessibilityLabel="Résultats de recherche"
            listClass="max-h-80"
            itemClass="group cursor-pointer rounded-(--radius) px-2 py-2 focus:bg-muted"
            groupClass="px-2 pt-2 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground"
            separatorClass="h-px bg-border"
            footer={
              <View class="gap-1">
                {searchDocsError() ? <Text class="text-xs text-red-700">{searchDocsError()}</Text> : null}
                <Text class="text-xs text-muted-foreground">{searchFooter()}</Text>
              </View>
            }
            empty={<Text class="px-2 py-4 text-sm text-muted-foreground">{searchEmpty()}</Text>}
            renderItem={(entry) => {
              const result = searchResults().find((item) => item.id === entry.id);
              return result ? (
                <View class="gap-0.5">
                  <View class="flex-row items-center justify-between gap-2">
                    <Text class="text-sm font-medium text-foreground">{result.label}</Text>
                    <Text class="max-w-[45%] truncate text-xs text-muted-foreground">{result.sublabel}</Text>
                  </View>
                  {result.snippet ? <Text class="text-xs text-muted-foreground">{result.snippet}</Text> : null}
                </View>
              ) : (
                <Text class="text-sm text-foreground">{entry.label}</Text>
              );
            }}
            onHighlightChange={({ highlighted }) => searchHighlighted.set(highlighted)}
            onSelect={({ id }) => openSearchResult(id)}
          />
        </View>
      </Dialog>
    </View>
  );
}

function App() {
  // Sur le web, la page n'est servie qu'après la connexion Cloudflare Access :
  // la session existe sans jeton dans l'app.
  const session = () => estWeb || !!jeton();
  let etaitActive = true;
  effect(() => {
    const active = lifecycle() === "active";
    if (active && !etaitActive) {
      if (session()) charger(true);
      verifierMaj();
    }
    etaitActive = active;
  });
  // Un appui sur une notification ntfy (app fermée) ouvre l'app par un lien
  // cockpit-durot://<onglet> : on montre l'onglet et on recharge l'état.
  UrlScheme.on("open", ({ url }) => {
    const cible = url.replace(/^cockpit-durot:\/*/, "").split(/[/?#]/)[0];
    onglet.set(["prospects", "workflows", "docs"].includes(cible) ? cible : "faire");
    if (session()) charger(true);
  });
  demarrerMajs();
  chargerJeton().then(() => {
    if (session()) charger();
  });
  return (
    <If when={pret()} else={<View class="flex-1 bg-background" />}>
      {() => (
        <If when={session()} else={<Connexion />}>
          {() => <Principal />}
        </If>
      )}
    </If>
  );
}

mount(App);
