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
release `cockpit-app-v0.4.N`. Le repo est public : aucun secret dans le code.
