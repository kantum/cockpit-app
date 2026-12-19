import { Text } from "nsh";
import { couleurOccurrence, occurrences } from "./filtre";

export default function Surligne(props: { texte?: string | null; class?: string; cle?: string; decalage?: number }) {
  const morceaux = () => {
    const texte = props.texte ?? "";
    const occ = occurrences(texte);
    const sortie: { t: string; m: boolean; rang: number }[] = [];
    let rang = props.decalage ?? 0;
    let i = 0;
    for (const [a, b] of occ) {
      if (a > i) sortie.push({ t: texte.slice(i, a), m: false, rang: -1 });
      sortie.push({ t: texte.slice(a, b), m: true, rang: rang++ });
      i = b;
    }
    if (i < texte.length) sortie.push({ t: texte.slice(i), m: false, rang: -1 });
    return sortie;
  };
  return (
    <Text class={props.class}>
      {morceaux().map((m) =>
        m.m ? (
          <Text class="rounded-[2px] text-black" style={{ backgroundColor: couleurOccurrence(props.cle, m.rang) }}>
            {m.t}
          </Text>
        ) : (
          m.t
        ),
      )}
    </Text>
  );
}
