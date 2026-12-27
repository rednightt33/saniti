/* One short name per sector, for a label with no room for the whole one (a narrow card, a chart's axis). Two sectors never
   share one ("Consumer…" cut by its box stood for both, ERRORS M1097). */
export const SECTOR_SHORT: Record<string, string> = {
  'Basic Materials': 'Basic Mat.', 'Consumer Cyclicals': 'Cons. Cyc', 'Consumer Non-Cyclicals': 'Non-Cyc', 'Infrastructures': 'Infra',
  'Properties & Real Estate': 'Property', 'Transportation & Logistic': 'Transport', 'Healthcare': 'Health', 'Technology': 'Tech',
};
export const sectorShort = (name: string) => SECTOR_SHORT[name] ?? name;
