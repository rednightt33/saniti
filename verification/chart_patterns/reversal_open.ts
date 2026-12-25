/* EXEC-CHART-PATTERNS CP102: a profile with every limit the answers set for doubles and triples opened, so a picture the
   limits refuse today is still found and measured (reversal_labels.ts) or drawn again to be judged again
   (indicator_gallery.ts --again, CP161). A new derived limit is opened here, in the one place both read. */
import { FLAG_V0 } from '../../apps/edge-bff/chartpatterns/src/index.ts';

export const openedReversal = (P: typeof FLAG_V0) => ({ ...P, families: ['reversal'], reversal: { ...P.reversal, maxSkip: 2, minSeparation: 1, maxLastPast: 1, maxLastShort: 1, necklineTol: 1,
  dtMinPriorTrend: 0, dtMinHeightAtr: 0, dtMaxFormationBars: 5000, dtMaxWaitBars: 5000, dtMinLegAB: 1, dtMinLegBC: 1, dtMinLegRatio: 0, dtMaxLastLegAtr: 5000, extremumTol: 1,
  dtMinPairBars: 1, dtMinPairRatio: 0, dtMinHumpBars: 0, dtMinHumpRatio: 0, dtMaxBand: 1,
  /* with every limit opened the second way of a triple has nothing to add */
  tripleSecond: null } });
