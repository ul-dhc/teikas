// Links to the Archives of Latvian Folklore (garamantas.lv): records about a person and
// scans of the manuscript pages of a text. The data file is produced by
// scripts/import-garamantas-links.py.
import links from '../data/garamantas-links.json';

export type AuthorityLink = {
  id: string;
  name: string;
  url: string;
  // 'match': the reviewed link has agreeing name forms and no doubt noted.
  // 'possible': shown as a possible profile, with the name and birth year beside it.
  kind: 'match' | 'possible';
  birth: string;
  evidence: { lv: string; de: string; en: string };
  evidenceSource: string;
};
export type ManuscriptLink = {
  url: string;
  fileId: string;
  imageUrl: string;
  reference: string;
  role: 'start' | 'continuation';
};

export function personAuthorityLinks(id: string | null | undefined): AuthorityLink[] {
  return id ? ((links.persons as Record<string, AuthorityLink[]>)[id] ?? []) : [];
}
export function legendManuscripts(id: string): ManuscriptLink[] {
  return (links.manuscripts as Record<string, ManuscriptLink[]>)[id] ?? [];
}
