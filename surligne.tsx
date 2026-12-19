import { Text } from "nsh";
import { COULEUR_COURANT, COULEUR_MATCH, occurrences, uniteCourante } from "./filtre";

export default function Surligne(props: { texte?: string | null; class?: string; cle?: string }) {
  const morceaux = () => {
    const texte = props.texte ?? "";
    const occ = occurrences(texte);
    const sortie: { t: string; m: boolean }[] = [];
    let i = 0;
    for (const [a, b] of occ) {
      if (a > i) sortie.push({ t: texte.slice(i, a), m: false });
      sortie.push({ t: texte.slice(a, b), m: true });
      i = b;
    }
    if (i < texte.length) sortie.push({ t: texte.slice(i), m: false });
    return sortie;
  };
  const couleur = () => (props.cle && uniteCourante() === props.cle ? COULEUR_COURANT : COULEUR_MATCH);
  return (
    <Text class={props.class}>
      {morceaux().map((m) =>
        m.m ? (
          <Text class="rounded-md px-0.5 text-black" style={{ backgroundColor: couleur() }}>
            {m.t}
          </Text>
        ) : (
          m.t
        ),
      )}
    </Text>
  );
}
