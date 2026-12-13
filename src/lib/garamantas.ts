import links from '../data/garamantas-links.json';

export type AuthorityLink = {
  id: string;
  name: string;
  url: string;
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
