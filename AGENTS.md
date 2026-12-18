# cockpit-app

L'app du cockpit durot : Android, Mac et web (https://cockpit.durot.co/),
écrite en TSX avec [Native Shell](https://nsh.dev). Le service est dans
`kantum/agence/cockpit/api`.

## Règles de code

Les normes de l'agence s'appliquent (`kantum/agence/docs/CODING_STANDARDS.md`) :

- **Biome** pour le lint et le format : `nix develop --command biome check .`
  (corriger avec `biome check --write .`).
- **Zéro `any`** : typer les réponses du service dans `types.ts`, valider les
  données externes avec `unknown`.
- **Commentaires « pourquoi » seulement** : pas de commentaire qui décrit le
  code ; garder les contraintes externes (Cloudflare Access, nsh, macOS).
- Code en anglais, interface, docs et commits en français.

## Vérifications avant push

```sh
nix develop --command biome check .
nix develop --command nsh check App.tsx
nix develop --command nsh test
```

Un push sur `master` construit l'APK, le DMG et le site web, puis publie la
release `cockpit-app-v0.4.N`. **Ne pousse pas par défaut** : ces builds
consomment des minutes GitHub Actions. Garde les petites modifications
(correctif, réglage d'interface) en local dans l'app packagée et ne pousse que
sur demande explicite du dirigeant ou pour publier une version validée. Le
repo est public : aucun secret dans le code.

## Après un changement

- Toujours lancer l'application desktop locale après une modification, même
  pour un changement web, et la laisser ouverte pour que l'utilisateur teste ;
  ne l'arrêter que sur demande. Avant d'ouvrir une nouvelle version, ferme
  les instances locales déjà ouvertes (sinon plusieurs fenêtres « Cockpit
  durot » se chevauchent) sans toucher à l'app installée dans `/Applications` :
  ```sh
  pkill -f '/out/Cockpit durot.app/Contents/MacOS/' || true
  ```
  Dans l'environnement de l'agent
  (`launchctl managername` vaut `Background`), `nsh run App.tsx` ne crée pas
  de fenêtre visible : construire l'app packagée sans Cargo dans le PATH
  (sinon compilation Rust de ~11 min) puis l'ouvrir :
  ```sh
  CLEAN_PATH=$(printf '%s\n' "$PATH" | tr ':' '\n' | while read -r d; do [ -x "$d/cargo" ] || echo "$d"; done | paste -sd: -)
  env PATH="$CLEAN_PATH" nix develop --command nsh package App.tsx --target macos --arch arm64 --sign - -o out
  open -n "out/Cockpit durot.app"
  ```
  Ces builds locaux restent en 0.1.0/build 1 (la CI surcharge en 0.4.N/300+N) :
  `majs.ts` n'y cherche pas de mise à jour, sinon la dernière release écraserait
  le code local par une version plus ancienne.
- Si le changement touche le web ou doit être vérifié dans un navigateur,
  lancer aussi `nsh run App.tsx --target web --port 8790` et donner le lien
  `http://127.0.0.1:8790/`. Pour les vraies données, le service local
  `kantum/agence/cockpit/api` doit tourner (`npm run dev`, sans Access sur
  `localhost:8787`).
