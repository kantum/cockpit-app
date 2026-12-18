# Cockpit durot (app)

Interface du cockpit de l'agence durot pour Android et Mac, écrite en TSX avec
[Native Shell](https://nsh.dev) (essai). Elle parle au service du cockpit
(https://cockpit.durot.co, code dans le repo privé `kantum/agence`, dossier
`cockpit/api`), derrière Cloudflare Access : sans compte autorisé, l'app ne
montre rien. Elle n'a aucun secret en elle.

Ce repo est public pour que GitHub construise l'app Mac gratuitement (les
minutes macOS comptent dix fois sur un repo privé). Rien du CRM n'y est.

## Installer

Chaque push sur `master` (hors fichiers Markdown) publie une release
`cockpit-app-v0.4.N` de ce repo, avec `cockpit-durot.apk`, `cockpit-durot.dmg`
et les fichiers de mise à jour Mac (workflow `.github/workflows/app.yml`).
Les versions 0.1.N et 0.2.N étaient publiées depuis `kantum/agence` ou ce repo ;
0.4.N reprend au-dessus avec un `versionCode` Android supérieur.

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

Au premier lancement, l'app ouvre la page Cloudflare Access
(durot.cloudflareaccess.com) dans une vue web : email, puis code reçu par
email. La page `/connexion-app` du service rend alors le jeton Access à l'app,
qui le garde et l'envoie dans l'en-tête `cf-access-token`. Le jeton dure la
session Access (30 jours) ; à son expiration l'app redemande la connexion.

## Docs

L'onglet Docs lit les documents Markdown du repo privé `kantum/agence`
(`AGENTS.md`, `README.md`, `docs/`, `crm/`, `decisions/`, `journal/`,
`finance/`, `.claude/skills/`) dans un `TextView` natif : titres, listes,
tableaux, blocs de code, liens cliquables et recherche. Sur Mac, quand le
dépôt est présent dans `~/git/agence`, les fichiers sont lus directement sur
le disque ; sur Android (ou sans dépôt local), ils passent par l'API du
service (`/api/docs` et `/api/docs/fichier`). Quelle que soit la source, la
route reste protégée par Cloudflare Access : l'app ne contient aucune donnée
du CRM.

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

Le workflow s'arrête tout de suite s'il en manque un.

## Développer

```sh
nsh run App.tsx                 # fenêtre sur ce poste
nsh run App.tsx --target android
nsh check App.tsx               # types
```
