/* The names of the real lists (IDX indices, conglomerate groups, industries), so that a menu is as long as it will be; who belongs to them is made up in dummy.ts. */
export const INDICES = 'IHSG ISSI IDXSMC-COM DBX MBX KOMPAS100 IDX80 JII70 IDXSMC-LIQ LQ45 ESGQKEHATI ESGSKEHATI MNC36 Investor33 JII IDX30 IDXV30 IDXQ30 IDXESGL IDXG30 IDXSHAGROW IDXLQ45LCL ECONOMIC30 I-GRADE IDXVESTA28 BISNIS-27 SRI-KEHATI IDXHIDIV20 IDXBUMN20 SMinfra18 IDXMESBUMN INFOBANK15 PRIMBANK10'.split(' ');
export const GROUPS = 'DANANTARA SINARMAS SALIM THOHIR SANDIAGA LIPPO SARATOGA BAKRIE LO-KHENG-HONG DJARUM PANIN HAPSORO MNC TP-RACHMAT ASTRA TANCORP EMTEK PROVIDENT PRAJOGO-PANGESTU HAJI-ISAM AGUAN DANATAMA PAM-GROUP CIPUTRA LOW-TUCK-KWONG HASHIM TOMY-WINATA PUNJABI TOMMY-SOEHARTO AGOES-PROJOSASMITO RAJAWALI CT-CORP HARITA'.split(' ');
export const INDUSTRIES: Record<string, string[]> = {
  Financials: ['Banks', 'Insurance', 'Consumer Financing', 'Holding & Investment Companies', 'Investment Services', 'Multi-sector Holdings'],
  'Consumer Non-Cyclicals': ['Processed Foods', 'Agricultural Food Products', 'Food & Staples Retailing', 'Personal Care Products', 'Beverages', 'Tobacco', 'Consumer Goods Distributors'],
  'Consumer Cyclicals': ['Tourism & Recreation', 'Specialty Retail', 'Automotive Components', 'Apparel & Luxury Goods', 'Household Goods', 'Media', 'Entertainment & Movie Production', 'Education & Support Services', 'Department Stores', 'Sports Equipment & Hobbies Goods', 'Consumer Electronics'],
  'Basic Materials': ['Metals & Minerals', 'Chemicals', 'Containers & Packaging', 'Construction Materials', 'Forest & Paper'],
  'Properties & Real Estate': ['Real Estate Management & Development'], Energy: ['Coal', 'Oil, Gas & Coal Support', 'Oil & Gas', 'Alternative Energy Equipment'],
  Infrastructures: ['Building Construction', 'Wireless Telecommunication Services', 'Telecommunication Services', 'Electric Utilities', 'Transportation Infrastructure Operators', 'Gas Utilities'],
  Industrials: ['Machinery', 'Building Products & Fixtures', 'Commercial Services', 'Electrical Equipment', 'Professional Services', 'Diversified Industrial Trading'],
  Technology: ['Internet Applications & Services', 'IT Services & Consulting', 'Software', 'Computer Hardware', 'Electronic Equipment, Instruments & Components', 'Networking Equipment'],
  Healthcare: ['Healthcare Providers', 'Pharmaceuticals', 'Healthcare Equipment & Supplies'], 'Transportation & Logistic': ['Logistics & Deliveries', 'Passenger Ground Transportation', 'Airlines'],
};
