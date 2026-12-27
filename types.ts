export type Lien = { type: string; label: string; url: string };

export type Consigne = {
  fichier: string;
  date?: string | null;
  cible: string;
  type?: string | null;
  identifiant?: string | null;
  statut?: string | null;
  traitement?: string | null;
  texte?: string | null;
};

export type Etape = {
  id: string;
  label: string;
  etat: string;
  date?: string | null;
  detail?: string | null;
};

export type FinParcours = { label: string; date?: string | null; detail?: string | null };

export type ParcoursProspect = {
  etapes: Etape[];
  suivante?: string | null;
  fin?: FinParcours | null;
};

export type ResumeFiche = {
  slug: string;
  nom: string;
  statut: string;
  ville?: string | null;
  metier?: string | null;
  score?: string | number | null;
  canal?: string | null;
  email?: string | null;
  telephone?: string | null;
  demo_url?: string | null;
  site_actuel?: string | null;
  prochaine_action?: string | null;
  motif?: string | null;
  demo_relue?: string | null;
  erreurs?: string[];
  liens?: Lien[];
  parcours?: ParcoursProspect | null;
  consigne?: Consigne | null;
};

export type AppelProspect = ResumeFiche & { notes?: string | null };

export type CarteAValider = ResumeFiche & {
  fichier: string;
  mode: "email" | "message";
  destinataire?: string | null;
  objet?: string | null;
  message: string;
  expire?: string | null;
  mobile?: string | null;
  // Version du site contrôlée et relue : renvoyée à l'envoi, refusé si le site a changé depuis.
  version?: string | null;
  controle?: { date: string; remarques: string[] } | null;
};

export type EnPreparation = ResumeFiche & { raison: string };

export type EmailAValider = {
  fichier: string;
  objet?: string | null;
  a?: string | null;
  email?: string | null;
  prospect?: string | null;
  corps?: string | null;
  consigne?: Consigne | null;
};

export type Reponse = {
  fichier: string;
  objet?: string | null;
  de?: string | null;
  type?: string | null;
  prospect?: string | null;
  texte?: string | null;
  consigne?: Consigne | null;
};

export type Demande = {
  fichier: string;
  titre: string;
  statut?: string;
  decision?: string;
  ouverte?: boolean;
  texte?: string | null;
  consigne?: Consigne | null;
};

export type WorkflowRun = {
  statut?: string | null;
  conclusion?: string | null;
  date?: string | null;
  url?: string | null;
  evenement?: string | null;
} | null;

export type Etat = {
  date: string;
  parStatut: Record<string, number>;
  aFaire: {
    aValider?: CarteAValider[];
    enPreparation?: EnPreparation[];
    enAttente?: ResumeFiche[];
    appels: AppelProspect[];
    emailsAValider: EmailAValider[];
    reponses: Reponse[];
    demandes: Demande[];
    actionsDues: ResumeFiche[];
    consignes?: Consigne[];
  };
  emailsEnAttente: EmailAValider[];
  fiches: ResumeFiche[];
  workflows?: Record<string, WorkflowRun>;
};
