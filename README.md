# Cockpit durot (app)

Interface du cockpit de l'agence durot pour Android, Mac et le web
(https://cockpit.durot.co/), écrite en TSX avec
[Native Shell](https://nsh.dev) (essai). Elle parle au service du cockpit
(https://cockpit.durot.co, code dans le repo privé `kantum/agence`, dossier
`cockpit/api`), derrière Cloudflare Access : sans compte autorisé, l'app ne
montre rien. Elle n'a aucun secret en elle.

Ce repo est public pour que GitHub construise l'app Mac gratuitement (les
minutes macOS comptent dix fois sur un repo privé). Rien du CRM n'y est.

## Installer

Chaque push sur `master` (hors fichiers Markdown) publie le site web sur le
Worker interne `cockpit-app-web` (servi sur https://cockpit.durot.co/ par le
Worker du service, même origine, derrière Cloudflare Access) et une release
`cockpit-app-v0.4.N` de ce repo, avec `cockpit-durot.apk`, `cockpit-durot.dmg`
et les fichiers de mise à jour Mac (workflow `.github/workflows/app.yml`).
Les versions 0.1.N et 0.2.N étaient publiées depuis `kantum/agence` ou ce repo ;
0.4.N reprend au-dessus avec un `versionCode` Android supérieur.

- **Web** : ouvrir https://cockpit.durot.co/ ; Cloudflare Access demande
  l'email puis le code reçu par email (même application que l'API). Le site
  est mis à jour à chaque push sur `master`.
- **Android, avec Obtainium** : ajouter l'app avec l'URL
  `https://github.com/kantum/cockpit-app` (aucun jeton nécessaire). Filtre
  d'APK : `cockpit-durot`.
  Obtainium installe ensuite chaque nouvelle version.
- **Mac** : télécharger `cockpit-durot.dmg` depuis la dernière release, glisser
  l'app dans Applications. L'app n'est pas signée par Apple : à la première
  ouverture, clic droit sur l'app puis « Ouvrir » (ou Réglages système →
  Confidentialité et sécurité → « Ouvrir quand même »).
  Ensuite l'app se met à jour seule : elle vérifie au démarrage, au retour au
  premier plan et toutes les 6 heures, télécharge la nouvelle version et
  l'installe à la fermeture (ou tout de suite avec « Redémarrer » dans le
  bandeau). Le manifeste `latest.json` est signé avec la clé du secret
  `NSH_MAJ_CLE` (créée par le workflow « Clé des mises à jour » de
  `kantum/agence`) et servi, avec l'archive,
  par `cockpit.durot.co/mises-a-jour`, qui relaie les releases de ce repo.

## Connexion

Au premier lancement sur Android ou Mac, l'app ouvre la page Cloudflare Access
(durot.cloudflareaccess.com) dans une vue web : email, puis code reçu par
email. La page `/connexion-app` du service rend alors le jeton Access à l'app,
qui le garde et l'envoie dans l'en-tête `cf-access-token`. Le jeton dure la
session Access (30 jours) ; à son expiration l'app redemande la connexion.

Sur le web, la page elle-même est protégée par la même application Cloudflare
Access : Access affiche sa page de connexion avant de charger l'app, puis le
cookie de session authentifie les appels `/api/…` sur la même origine. Aucun
jeton n'est manipulé par l'app ; à l'expiration de la session, l'app recharge
la page et Access redemande la connexion. « Déconnexion » passe par
`/cdn-cgi/access/logout`.

## Docs

L'onglet Docs lit les documents Markdown du repo privé `kantum/agence`
(`AGENTS.md`, `README.md`, `docs/`, `crm/`, `decisions/`, `journal/`,
`finance/`, `docs/skills/`) dans un `TextView` natif : titres, listes,
tableaux, blocs de code et liens cliquables. Sur Mac et le web large, il
affiche trois colonnes : la hiérarchie des fichiers à gauche (`Tree`, dossiers
dépliables, accueil ouvert par défaut), le document au centre et son sommaire
cliquable à droite (titres H1 à H6). Sur téléphone, il garde la liste par
sections puis le document avec retour. Sur Mac, quand le dépôt est présent dans
`~/git/agence`, les fichiers sont lus directement sur le disque ; sur Android
(ou sans dépôt local), ils passent par l'API du service (`/api/docs`,
`/api/docs/fichier` et `/api/docs/contenus`). Quelle que soit la source, la
route reste protégée par Cloudflare Access : l'app ne contient aucune donnée du
CRM.

`Cmd+K` (`Ctrl+K` ailleurs) ou le bouton « Rechercher » ouvre la recherche
globale : contenu des documents et fiches prospects, avec un filtre par type
d'entité (`Tout`, `Docs`, `Prospects`). Deux espaces séparent la requête du
tag : `coucou  docs` cherche « coucou » seulement dans les docs (`docs`,
`prospects`, `tout` ; les préfixes uniques comme `d` ou `p` marchent aussi).
Choisir un document l'ouvre dans l'onglet Docs ; choisir un prospect bascule
sur l'onglet Prospects. Les champs de recherche et de note acceptent les
raccourcis d'édition Emacs/readline : `Ctrl+A`/`E`/`B`/`F`, `Ctrl+U`/`K`/`W`,
`Ctrl+Y`, `Ctrl+D`, `Ctrl+/` (annuler), et `Alt+B`/`F`/`D`/`W`/`Backspace`.
`Échap` ou `Ctrl+C` ferme la palette.

`Cmd+F` (`Ctrl+F` ailleurs) cherche dans la page, sur tous les onglets, comme
un navigateur : un champ flottant en haut à droite surligne les occurrences
(la courante en orange) avec un compteur `n/total`. Suivant : `Entrée`,
`Ctrl+Entrée`, `Ctrl+M`, `Cmd+G` ; précédent : avec `Maj`. `Cmd+F` redonne le
focus au champ, `Échap` le ferme. `Cmd+{` et `Cmd+}` changent d'onglet. Dans
Docs, un indice « ● local » ou « ● service » dit d'où viennent les fichiers ;
en local, les Markdown de la racine, de `consignes/` et de `workflows/` sont
aussi listés.

## Notifications

Les workflows publient sur un sujet ntfy privé (secret GitHub `NTFY_SUJET`,
aussi envoyé au service) : chaque réponse de prospect (Recevoir), chaque email
à valider et chaque demande d'agent (workflow Notifier de `kantum/agence`).

- L'app écoute ce sujet tant qu'elle tourne et montre chaque message en
  notification système ; elle affiche aussi le nombre de choses à faire sur
  son icône.
- App fermée : l'app **ntfy** (Android), abonnée au même sujet sur ntfy.sh,
  prévient.
  Un appui sur la notification ouvre l'app sur « À faire » : les messages
  portent le lien `cockpit-durot://faire`, que l'app déclare (`schemes` dans
  `nsh.json`).
- Le sujet est le seul secret : un nom long et aléatoire, que personne ne
  devine. Le changer = changer le secret et se réabonner dans ntfy.

## Signature

Secrets de ce repo, jamais écrits ailleurs ici (un artefact de repo public se
télécharge par tout le monde : les clés se créent dans `kantum/agence`) :

- `ANDROID_KEYSTORE_B64` et `ANDROID_KEYSTORE_PASSWORD` : la clé qui signe
  toutes les versions Android. Une autre clé, et Android refuse la mise à
  jour : il faudrait désinstaller l'app.
- `NSH_MAJ_CLE` : la clé qui signe le manifeste des mises à jour Mac.
- `CLOUDFLARE_API_TOKEN` et `CLOUDFLARE_ACCOUNT_ID` : déploiement du Worker
  `cockpit-app-web` (jeton avec Workers Scripts: Edit sur le compte du
  cockpit).

Le workflow s'arrête tout de suite s'il en manque un.

## Développer

`nsh` vient du flake Nix, en local (devShell + direnv) comme dans la CI
(`nix develop --command` dans `.github/workflows/app.yml`) : `direnv allow`
(ou `nix develop`) charge `nsh` 0.9.0 avec ses runtimes, `jq` et `wrangler`.
`nsh component add` écrit son runtime à côté de son binaire, impossible dans
le store Nix en lecture seule : le flake déplie donc les archives des
composants à la construction (`componentSources` et `nshComponentsFor` dans
`flake.nix`) — web, android, et macos-linker sur macOS.

```sh
nsh run App.tsx                 # fenêtre sur ce poste
nsh run App.tsx --target web    # dev server web dans le navigateur (rechargement à chaud)
nsh run App.tsx --target android
nsh check App.tsx               # types
nsh test                        # tests (documents.test.ts, etc.)
nsh package App.tsx --target web -o out   # construit le site web
wrangler deploy --config wrangler.web.jsonc  # redéploie le Worker web à la main
```

### Tester le web en local

Le site web appelle `/api/…` sur la même origine en production. En local,
`nsh run App.tsx --target web` sert la page sur `http://127.0.0.1:8790/` et
l'app appelle le service local sans Access sur `http://localhost:8787` :

```sh
cd ~/git/agence/cockpit/api
npm run dev      # wrangler dev sur localhost:8787 (DEV_SANS_ACCESS, CORS localhost)
# avec AGENCE_GITHUB_TOKEN=… dans cockpit/api/.dev.vars pour les vraies données
cd ~/git/cockpit-app
nsh run App.tsx --target web
```

Sans jeton GitHub, l'écran se rend quand même (le service local répond mais
l'API du cockpit affiche l'erreur GitHub). Avec le jeton, les données sont
celles du vrai repo et une action engage un vrai commit dans `kantum/agence`,
comme en production.
