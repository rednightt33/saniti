/* EXEC-CHART-PATTERNS F1: the detection profile. Every threshold the detectors read is here, validated, and part of
   the config hash; a detector holds no number of its own. The values typed in this file are STARTING POINTS, NOT
   CALIBRATED (MD 03 section 8: "No numeric threshold values are represented as empirical optimum"): FLAG_V0 is the
   first guess, FLAG_V0_LOOSE the wider net. Since CP102 the limits of the wedges, the doubles and triples and the
   continuation are not typed here: they come from calibration.ts, which scripts/chart_pattern_limits.py derives from
   the user's gallery answers (re-check rc1 B3-13; the values still typed by hand that decide results: EXEC CP206). */
import { DAY_MINUTES } from './barlength.ts';
import { REVERSAL_DT_LIMITS, REVERSAL_TRIPLE_SECOND, WAVE_BOX_LIMITS, WAVE_CHANCE, WAVE_POLE_CUT, WAVE_PULLBACK_LIMITS, WEDGE_LIMITS } from './calibration.ts';
import { PATTERN_TYPES } from './types.ts';
/** The reversal family's rules (reversal.ts): Double and Triple Top / Bottom, Head and Shoulders and its inverse. */
export interface ReversalConfig {
  /** the pattern's height in ATR (ATR at the first bottom) */
  minHeightAtr: number;
  /** the decline into the pattern: the highest high of the trendLookback bars before the first bottom stands at least
      this many heights above it */
  minPriorTrend: number; trendLookback: number;
  /** triple: its middle bottom differs from the first and from the last by at most extremumTol of the height, and its
      two neckline highs by at most necklineTol (both derived from the answers, CP102) */
  extremumTol: number; necklineTol: number;
  /** head and shoulders: the head is below each shoulder by at least this share of the height (five points whose
      middle low is less prominent than this are a triple); the shoulders differ by at most shoulderTol; the neckline
      rises or falls by at most maxNeckSlope of the height; the shorter side is at least minTimeSymmetry of the longer */
  headProminence: number; shoulderTol: number; maxNeckSlope: number; minTimeSymmetry: number;
  /** double and triple: the last two bottoms are at least minSeparation bars apart (derived from the answers, CP102);
      head and shoulders: the formation lasts at most maxFormationBars bars */
  minSeparation: number; maxFormationBars: number;
  /** a close may pass the neckline before the breakout by this share of the height; inside the last leg (the last
      neckline high to the last bottom) no rebound is larger than maxInnerRebound of the height */
  containTol: number; maxInnerRebound: number;
  /** the drawing's lead-in (CP82, reversal.ts `leadIn`; no rule reads it): the start of the leg into the first bottom is
      the highest high of the leadInSpan x (first rise) bars before it, at least leadInMinBars */
  leadInSpan: number; leadInMinBars: number;
  /** how many swing pairs a leg between two points of a double or triple may pass over (CP100, the user's ANTM 1H double
      top: its first top on 13 Nov over the smaller bounce of 17 Nov): 0 joins consecutive swings only. A swing passed
      over stays inside the leg (between its two points' prices) */
  maxSkip: number;
  /** double and triple: the last bottom may pass the lowest bottom before it (a lower low; mirrored, a higher high) by at
      most maxLastPast of the height, and stop short of it by at most maxLastShort (CP101, CP102; before them both sides
      were extremumTol). Derived from the answers */
  maxLastPast: number; maxLastShort: number;
  /** double and triple: their own minimum height (ATR), decline into the pattern (heights) and longest formation (bars),
      derived from the answers (CP102); the head and shoulders keeps minHeightAtr, minPriorTrend and maxFormationBars */
  dtMinHeightAtr: number; dtMinPriorTrend: number; dtMaxFormationBars: number;
  /** double and triple: the breakout comes at most this many bars after the last bottom (derived from the answers) */
  dtMaxWaitBars: number;
  /** double and triple: bars from the first bottom to the first neckline high (A to B) and from the last neckline high to
      the last bottom (B to C), each at least these (the user on R4: "seberapa banyak candle dari titik A ke B dan ... dari
      titik B ke C"; derived from the answers) */
  dtMinLegAB: number; dtMinLegBC: number;
  /** double and triple: the shorter of those two legs is at least this share of the longer (gallery R6 r15, the user's
      mark: a first leg of 3 bars against a last one of 33), and the last leg lasts at most this many bars for each ATR of
      the pattern's height (r17: "terlalujauh titik A ke titik B"); derived from the answers (CP132) */
  dtMinLegRatio: number; dtMaxLastLegAtr: number;
  /** double and triple, the lengths of the user's sketch on gallery R8 ("panjang A B, Y dan X1 X2 juga diperhatikan, on
      equal footing with other fingerprint"; Y is the two legs above). A triple: every two neighbouring bottoms at least
      dtMinPairBars apart (minSeparation reads the last two only), the shorter of the two distances at least dtMinPairRatio
      of the longer, the narrower hump at least dtMinHumpRatio of the wider. Both: every hump at least dtMinHumpBars wide
      (reversal.ts `spans`). Derived from the answers */
  dtMinPairBars: number; dtMinPairRatio: number; dtMinHumpBars: number; dtMinHumpRatio: number;
  /** The user's sketch on gallery R9 (2026-12-24: a band between two lines A and B, "kalau bisa titiknya sejajar jangan
      ada yang lebih dari A sendiri, atau lebih rendah dari B sendiri"). A triple: its three tops or bottoms within
      dtMaxBand of the height of each other, the highest against the lowest (the fingerprint's bottoms_spread). Derived
      from the answers like the limits above; 1 is no limit. */
  dtMaxBand: number;
  /** A second way for a triple top or bottom to pass (the user 2026-12-24, after galleries R12 and R13: "cara how you
      detect it ini saja yang ditambahkan on top of existing engine"): a second set of the derived limits above. A triple
      is reported when it passes every limit of the profile, or every limit of this set; its checks state the limits of
      the way it passed by. The set is derived by the same script from the answers on the triples the profile's own limits
      refuse (calibration.ts REVERSAL_TRIPLE_SECOND): a triple smaller or closer together than those limits allow, after a
      larger move into it. A double never reads it. null: one way only. */
  tripleSecond: ReversalDerived | null;
}
/** the limits of doubles and triples the answers set: the keys of the derived file, never a list typed here */
export type ReversalDerived = { -readonly [K in keyof typeof REVERSAL_DT_LIMITS.strict]: number };
/** The wedge's own rules (consolidation.ts; the user 2026-12-19, CP195, from galleries W1 to W5 and V1 of the training
    set: 131 falling and 24 rising wedges judged by eye). They hold for Falling Wedge and its mirror, Rising Wedge, only. */
export interface WedgeConfig {
  /** the wedge's own values of the family's size, length, width, one-side, containment and last-leg limits (CP109, the
      user 2026-12-20: gallery K1, 21 of 24 wedges Strict refused were wedges to the user's eye; derived from the
      answers with the rest, calibration.ts), apart from the triangles' and rectangles' */
  minHeightAtr: number; minBars: number; maxBars: number; minOpenWidth: number; maxOneSide: number; containTol: number; minLastLeg: number;
  /** the wedge's values of the family's minAnchorSpan, minConverge and maxDrift (U3). The span is measured over the
      structure, its first point to its last low, because the breakout is no longer read on the sloping line */
  minAnchorSpan: number; minConverge: number; maxDrift: number;
  /** every leg between two consecutive points lasts at least minLegBars bars, and the last leg (the last high to the
      last low, the user's D to E) at least minLastLegBars (U2: a last leg of 3 bars or fewer was never a wedge to the
      user's eye, 4 bars 0 of 4, 5 to 7 bars 11 of 12) */
  minLegBars: number; minLastLegBars: number;
  /** the last low is at most this share of the pattern's height above the low before it (U6, the user: the last
      point is "minimal sejajar atau boleh lebih pendek sedikit"; "Go, toleransi 10%", then after gallery D1, where two
      wedges the user took were 12% and 17% short: "Ok coba 20%") */
  maxLastLowAbove: number;
  /** the close above the last high comes at most this many bars after the close left the wedge through its falling
      line (60: the wait of the galleries W4, W5 and V1 the user accepted, "Sampe sini latest good point") */
  maxWaitBars: number;
  /** and at most this share of the bars the price spent inside the wedge (CP132, the user's screenshot of gallery I1 i18:
      27 bars inside, 33 of wandering after it, the last point far outside the lines); derived from the answers */
  maxWaitShare: number;
  /** the longest run of bars that leaves more than emptyOver of the width empty on one side of the price is at most
      maxEmptyRun of the bars inside (CP134, gallery I2 i20 and i23, "ada gap besar X"; CP136, I3 i14, "ada space X
      besar": lines touched at their two ends, the price far off for four fifths of the way); both derived from the answers */
  emptyOver: number; maxEmptyRun: number;
  /** which of a wedge's drawings is shown (consolidation.ts `fit`): a close past a line by at most this share of the width
      there stands on the line, not outside it (CP142, ANTM daily 2018: one close 1.7% past the line hid the wedge the user
      drew behind a small one inside it); it moves no gate, no breakout. Derived from the user's cases */
  lineTol: number;
  /** the mark `tidy` (CP144, the user 2026-12-23: "jarak A ke C B ke D C ke E ... TIDAK TERLALU jomplang"): the longest of
      the three distances is at most this many times the shortest: the median of the wedges the user accepted. A mark,
      never a gate */
  tidyMax: number;
  /** how many swing points a line may pass over (CP96, the user 2026-12-19: "A", after AALI 1H, a rising wedge whose
      lines the eye draws through the first and a later swing, the swings between staying inside): 0 draws every line
      through consecutive swings only. The points passed over stay inside the lines (within containTol). 2: gallery S1,
      22 of 24 wedges, no "no"; S2, a wedge drawn both ways, both wedges ("Keduanya", CP97) */
  maxSkip: number;
}
/** The consolidation family's rules (consolidation.ts): Triangle, Rectangle, Falling and Rising Wedge. */
export interface ConsolidationConfig {
  wedge: WedgeConfig;
  /** the pattern's size Z (its width: the upper line above the confirmed low between the two highs, at that low's
      bar) in ATR (ATR at the first point) */
  minHeightAtr: number;
  /** the confirmed points span at least minBars; the formation lasts at most maxBars */
  minBars: number; maxBars: number;
  /** A line is level when its second point is within flatTol of Z of its first, and no line moves by more than
      maxDrift of Z; a wedge's width shrinks by at least minConverge of the width at the first bar */
  flatTol: number; maxDrift: number; minConverge: number;
  /** a triangle's level line is level within levelTol of the width (consolidation.ts shapeOf): a naming rule */
  levelTol: number;
  /** at the breakout the lines are still at least minOpenWidth of that first width apart, and each line's two points
      span at least minAnchorSpan of the pattern's length (a line is trusted only near its points) */
  minOpenWidth: number; minAnchorSpan: number;
  /** a triangle breaks out at least this share of the way from its first bar to the apex (the literature: half to
      three quarters of the way; near the apex is minOpenWidth's business); and price fills the pattern: the longest
      run of closes on one side of the middle between the lines is at most maxOneSide of the pattern's bars */
  minApexProgress: number; maxOneSide: number;
  /** a close, or the last low, may pass a line by this share of Z; a four-point pattern's last leg (the last high to
      the last low) spans at least minLastLeg of Z */
  containTol: number; minLastLeg: number;
}
/** Cup and Handle's rules (cup.ts). */
export interface CupConfig {
  /** the cup lasts minCupBars to maxCupBars (lip to lip) and is at least minDepthAtr ATR deep (ATR at the left lip) */
  minCupBars: number; maxCupBars: number; minDepthAtr: number;
  /** the lips differ by at most this share of the depth */
  lipTol: number;
  /** the bottom lies at least this share of the cup's length from either lip; the closes fill at least minFill of the
      area between the lip level and the bottom (a V fills half) */
  minBottomPos: number; minFill: number;
  /** how round the bowl is: the least R2 of a parabola through the closes from the rim to the right lip (0 = any) */
  minBowlR2: number;
  /** the advance into the left lip: the lowest low of the trendLookback bars before it is this many depths below it */
  minPriorAdvance: number; trendLookback: number;
  /** the handle gives back minHandleDepth to maxHandleDepth of the depth and lasts at most maxHandleRatio of the cup */
  minHandleDepth: number; maxHandleDepth: number; maxHandleRatio: number;
  /** a handle of at least namedHandleBars bars and namedHandleRatio of the cup's bars names a Cup and Handle; a shorter
      one a Cup Breakout (the user's gallery C1, 2026-12-15: 9 of 9 accepted cups have it, 10 of 11 "hanya tembus
      resistance" do not; in sample) */
  namedHandleBars: number; namedHandleRatio: number;
  /** of the named handles, one under longHandleBars bars is a Cup with a Short Handle (three names, the user 2026-12-15) */
  longHandleBars: number;
}
/** The tight flag's own rules (tightflag.ts); its pole and its limits on depth and length are the flag's. */
export interface TightFlagConfig {
  /** the pullback is one: at least minPullbackBars from the pole's top to its low, at least minRollback of the pole */
  minPullbackBars: number; minRollback: number;
  /** the bars the breakout line was fitted to span at least this share of the way from the pole's top to the breakout bar */
  minAnchorSpan: number;
  /** the `textbook` mark of a confirmed tight flag (never a gate): its pause, the bars from the pole's end to the
      breakout bar, is at least this long */
  textbookMinPauseBars: number;
}
/** The base family's rules (base.ts): Rally-Base-Rally, Drop-Base-Drop, Drop-Base-Rally, Rally-Base-Drop. */
export interface BaseConfig {
  /** the base lasts minBaseBars to maxBaseBars and at most maxBaseToLeg times the leg's bars */
  minBaseBars: number; maxBaseBars: number; maxBaseToLeg: number;
  /** the base stays within this share of the leg from the leg's end */
  maxDepth: number;
  /** a base goes sideways: the net move of its closes (from the leg's end) is at most this share of their path (a
      straight run away from the leg's end, a V, is no base) */
  maxBaseEff: number;
  /** a continuation base that TOUCHES one level (the user 2026-12-15: "triple top/bottom double top/ bottom malah itu
      bisa dijadikan kriteria base (apabila sblmnya ada pole)"; gallery T1: 22 of 24 accepted, the two refused are the
      longest against their leg, 4 and 5.7 legs): with at least minTouches touches of its top or of its bottom (a bar
      that is the extreme of two bars either side, within tolAtr ATR of the base's extreme, minGap bars after the touch
      before) the base may last maxBaseBars bars and maxBaseToLeg legs and go maxDepth of the leg deep (accepted up to 45
      bars, 3.2 legs and 0.57; longer was not shown) */
  touch: { minTouches: number; tolAtr: number; minGap: number; maxBaseBars: number; maxBaseToLeg: number; maxDepth: number };  /** the `textbook` mark of a confirmed base, per pattern type: its base has at least this many bars (a type not named
      carries no mark; never a gate) */
  textbookMinBars: Record<string, number>;
}
export interface FlagConfig {
  profile: string;
  /** the pattern families a scan looks for (flag, tight_flag, reversal, consolidation, cup, base, wave, sideways) */
  families: string[];
  reversal: ReversalConfig;
  consolidation: ConsolidationConfig;
  cup: CupConfig;
  tight: TightFlagConfig;
  base: BaseConfig;
  /** the continuation wave (wave.ts): the correction lasts minBars to maxBars; its low stays above the pole's start.
      minReach (CP177, the user 2026-12-24: "kepala cangkul itu panjang enough, baru ke titik dia terdetek"; CP179 "A: lama
      dan dalam"): main's reading shows a correction only while its reach is at least this: its bars over the pole's bars
      and how far the last close is below the pole's end over the pole's height, the two as one distance (a short
      correction counts once it is deep, a shallow one once it has lasted; CP182 "A: sembunyikan dulu": one whose price
      is back at the pole's end leaves the list until it pulls back, and its breakout is judged by the furthest it
      reached before); derived from the user's answers (calibration.ts WAVE_PULLBACK_LIMITS), 0 none */
  wave: { minBars: number; maxBars: number; minReach: number;
    /** how often a correction of main's reading shown inside its pause went on, by band of the last close's depth under
        the pole's end (band k: k x step pole heights; the last band everything beyond): measured on the training sets
        (calibration.ts WAVE_CHANCE; CP180, CP183). Internal (the user 2026-12-24: "itu d catat saja internally di mesin
        agar ketika peluang butuh dikeluarin, then its ready"): stated in the fingerprint (chance_goes_on), read by no
        rule and shown by no page; the stocks' table, as the pages show stocks (WAVE_CHANCE.crypto is kept for crypto) */
    chance: { step: number; share: readonly number[];
      /** the same of the box reading, by its own counts (WAVE_CHANCE.box; CP205 (3)) */
      box: readonly number[] };
    /** type A of the user's continuation (CP111, CP112; the user 2026-12-20: "Tipe A kuncinya ada dalam menentukan panjang
        poll dan menentukan titik konsolidasi di kotak hitamnya"): on (1), wave.ts reads the pole from the start of the
        whole move (the lowest low since the price was last above the pole's top, the latest of the lows within eqTol of
        the pole of it, at most lookback bars back; at least minPoleAtr ATR; the move against it before at most maxPriorMove poles,
        its own value: C1 c02 and c11, recoveries the user took as poles, stand at 1.9)
        and a sideways box after it (its span X from minBoxBars to maxBoxBars, its low at most maxBoxDepth of the pole
        under the top, the slope of its closes at most maxBoxSlope of the pole), breaking out above the box's highest high.
        minTouchTop, minTouchBottom (CP120, CP122; the user 2026-12-20: "zigzagnya itu harus beberapa kali, either
        mengenai touch point garis B atau touch point yang atas garis A", then on gallery C6: "zig zag nya bukan hana 1
        sided, tapi side atas bawah"): the box's breakout line (its top for a move up, its bottom for a move down) and its
        far line are each touched at least this many times (a touch: a bar within sideways.touchZone of the box's height
        of the line, touches more than sideways.touchGap bars apart count apart; the pole's top is not one), derived from
        the answers (calibration.ts WAVE_BOX_LIMITS).
        minBoxShape (CP124, the user 2026-12-20: "kita ambil saja logik penentuan double top double bottom, triple top, dan
        triple bottom. Dan kita aplikasikan logic tersebut untuk BOX konsolidasinya"): the box holds a double (2) or a
        triple (3) top or bottom by reversal.ts's rules and the reversal limits (wave.ts boxShape), its height (a top to
        the trough between) at least minShapeHeightAtr ATR, the box's own; 0 reads nothing; both derived from the answers.
        closeTop (CP117, Opsi A, the user 2026-12-20 on C4 c04): 1, the box's top is the pole's top or the highest close
        of the bars after it (not their wicks), and a breakout that falls back into the box lets the box go on from its
        start (a continued box) while a new pole on that breakout's peak is refused; 0, the top is the box's highest high
        and no box goes on: how galleries C2 to C4 were drawn, which their answers are read with (wave_answer_labels.ts).
        0 in both profiles: on HEAL 2020 (C4 c04) it reads the user's box, but it changes two of the user's corrections
        (C1 c07 DILD breaks out on 5 April 2021, not the 26 April the user called exact; C1 c02 WOOD loses its pole to 19
        August 2024, a breakout the price came back from), asked as CP118.
        cut, cutShare, cutBars, cutSize, cutMinAtr (CP185 to CP188, the user 2026-12-24: "khusus untuk continuation kita build separte engine
        to detect pole specific for continuation"): the pole starts after the last long move against it inside the whole
        move (wave.ts poleCuts: an episode lasting at least cutShare of the pole's bars and cutBars bars, its closes
        falling at least cutSize of the pole's height), when that pole is at least cutMinAtr ATR (else the whole move). Every rule of
        the box is measured on it; the whole move stays in the fingerprint (pole_whole_*), internal. The form and the
        floor are derived from the user's answers (calibration.ts WAVE_POLE_CUT), the floor from gallery T3 alone, and
        the box's limits from labels read with this pole. On (1) in both profiles since the user's decision of
        2026-12-24 (CP188: "saya pilih A + simpan abu-abu"); cut 0 reads the whole move.
        Off (0): the wave as before. On in both profiles since the user's go 2026-12-20 ("Nyalakan tipe A", after gallery C3:
        24 of 24). Type B (a correction leaning against the pole) is the flag, tight flag and pennant */
    box: { on: number; closeTop: number; minTouchTop: number; minTouchBottom: number; minBoxShape: number; minShapeHeightAtr: number; lookback: number; eqTol: number; minPoleAtr: number; maxPriorMove: number; maxPoleBars: number; minBoxBars: number; minBoxPole: number; maxBoxBars: number; maxBoxDepth: number; maxBoxSlope: number; cut: number; cutShare: number; cutBars: number; cutSize: number; cutMinAtr: number } };
  /** the sideways channel (sideways.ts): the box lasts minBars to maxBars, its Choppiness Index is at least minChop,
      its closes drift at most maxDrift of its height, each line is touched at least minTouches times (a touch: a bar
      within touchZone of the height of the line; touches more than touchGap bars apart count apart); the mark
      `lowerTimeframe` of a confirmed box under lowerTfBelowBars bars (never a gate) */
  sideways: { minBars: number; maxBars: number; minChop: number; maxDrift: number; touchZone: number; touchGap: number; minTouches: number; lowerTfBelowBars: number; startBack: number };
  /** pivot scales: a pivot at scale s is the extreme of s bars on its left and s on its right, known s bars later */
  scales: number[];
  atrLength: number;
  /** pole: height in ATR (ATR at the pole's start), most bars, least efficiency (net close move / sum of close moves) */
  minPoleAtr: number; maxPoleBars: number; minPoleEff: number;
  /** a pole is not the correction of a larger move the other way: the move against it over the bars before its start
      (twice the pole's bars, at least priorMoveBars) is at most maxPriorMove poles */
  maxPriorMove: number; priorMoveBars: number;
  /** the pole's start moves back to a lower low within this many bars before its swing low (0 = never) */
  poleStartBack: number;
  /** then further back, to the furthest lower low from which the move keeps minPoleEff and maxPoleBars (pole.ts) */
  poleStartFar: boolean;
  /** the band pole finder (pole.ts bandPole), asked where the swings give no pole: at least minCloses closes outside the
      Bollinger band on the pole's side, each at most maxGap bars after the one before; the start is the lowest low of
      startBack bars before the first; its own least height in ATR. null = off */
  bandPole: { minCloses: number; maxGap: number; startBack: number; minAtr: number } | null;
  /** pole start: at most this many shallow pauses are skipped; a pause is shallow up to this share of the pole so far */
  maxPoleSkips: number; maxPolePause: number;
  /** the correction gives back at most this share of the pole */
  maxRollback: number;
  /** the channel's width (at its first low) is at most this share of the pole */
  maxWidthRatio: number;
  /** the lower line (a bullish flag's; the far line from the breakout) drifts with the pole by at most this share of
      the pole over the channel. The breakout line itself cannot drift with the pole: the pole's end is the highest
      high of the pole and the channel, so the second high is at or below it. requireDrift: at least one line drifts
      against the pole */
  flatTol: number; requireDrift: boolean;
  /** the two lines' slopes differ, over the channel's span, by at most this share of its width */
  parallelTol: number;
  /** a pennant: the upper line falls, the lower rises, and the width shrinks over the channel by at least this share */
  pennantMinConverge: number;
  /** the `volumeDriesUp` mark of a confirmed flag or pennant, per pattern type (never a gate): the consolidation's
      average volume is at most this share of the pole's. Tuning round 1 (the user 2026-12-17, CP43): bullish flags and
      pennants at or under 0.7 stood above market-matched entries on daily, 4h and 1h, those above it below; not seen
      on the bearish types (in sample) */
  volumeDriesUpMax: Record<string, number>;
  /** the strict standard behind the `textbook` mark of a confirmed flag or pennant (the first round's verifiers';
      the user 2026-12-15, CP18: a mark on the page, not a rule of detection). minBreakoutAtr: the breakout close
      stands this many ATR beyond the line. A pennant is not held to parallelTol and flatTol */
  textbook: { maxRollback: number; parallelTol: number; maxWidthRatio: number; flatTol: number; maxConsolBars: number; maxDurationRatio: number; minPoleAtr: number; minBreakoutAtr: number;
    /** the consolidation's average volume is at most this multiple of the pole's (the literature: volume falls in the flag) */
    maxVolumeRatio: number };
  /** a close may pass the lower line by this share of the width; the last leg spans at least this share of the width */
  containTol: number; minLastLeg: number;
  /** the correction lasts at most this many bars and this multiple of the pole's bars */
  maxConsolBars: number; maxDurationRatio: number;
  /** at most this share of the pattern's bars may have no range (high = low: no trading, a suspended or dead stretch) */
  maxStillShare: number;
  /** a breakout is a close beyond the line by more than this many ATR (0: any close beyond; an equal close is none) */
  breakoutBufferAtr: number;
  /** target = breakout line + targetK x the pattern's height; the outcome is followed for this many bars */
  targetK: number; maxOutcomeBars: number;
  /** target = breakout line + poleTargetK x the height where the height is a POLE (the detector's measure says so,
      core.ts Detector.measure `pole`: the flags, the pennants, the tight flags, the continuation waves, Rally-Base-Rally
      and Drop-Base-Drop); targetK for every other height. EXEC-CHART-PATTERNS CP69 B (the user 2026-12-18: "Mungkin untuk
      yang sifatnya pole, targetnya kita potong 80% deh dari breakout. Just to be safe."; A and B "betul") */
  poleTargetK: number;
  /** keep the refused candidates and their reasons (bounded) */
  diagnostics: boolean; maxRejections: number;
  /** the shortest bar, in whole minutes, each pattern type named here is reported on (a type not named: every bar). The
      bar length is read from the bars' keys (barlength.ts: a date key is a day; an intraday key the most common gap of a
      date); while the keys do not tell it, every type is reported. A candidate is refused when it is proposed (core.ts),
      so a type held back never fires an event or a signal. EXEC-CHART-PATTERNS PS-R8, CP68 A (the user 2026-12-18:
      "tight kita exclude untuk time frame di bawah 1 jam"; "No, terminal juga tetap hide it"): one rule in the engine,
      for the Pattern Scan, the Terminal's I68, alerts and the Backtest */
  minBarMinutes: Record<string, number>;
  /** the shortest bar, in whole minutes, on which a pattern that carries the mark `lowerTimeframe` is a pattern (0: every
      bar). EXEC-CHART-PATTERNS CP214 (the user 2026-12-25: "Indikator lower TF itu paling kecil harus 1 jam, tidak boleh
      di bawah 1 jam"; "Potential Resistance Breakout Lower TF 15 mins --> ini tidak boleh ada"). The mark is read bar by
      bar (core.ts tooSmall), so a pattern that grows past it is reported from that bar on */
  minBarMinutesLowerTf: number;
}
export const REVERSAL_V0: ReversalConfig = {
  minHeightAtr: 4, minPriorTrend: 1.5, trendLookback: 60,
  headProminence: 0.2, shoulderTol: 0.35, maxNeckSlope: 0.35, minTimeSymmetry: 0.3, maxFormationBars: 150, containTol: 0.05, maxInnerRebound: 0.5,
  leadInSpan: 1.4, leadInMinBars: 5, maxSkip: 2, ...REVERSAL_DT_LIMITS.strict, tripleSecond: REVERSAL_TRIPLE_SECOND.strict,
};
export const REVERSAL_V0_LOOSE: ReversalConfig = {
  ...REVERSAL_V0, minHeightAtr: 3, minPriorTrend: 1.2,
  headProminence: 0.15, shoulderTol: 0.5, maxNeckSlope: 0.6, minTimeSymmetry: 0.2, maxFormationBars: 250, containTol: 0.1, maxInnerRebound: 0.6, ...REVERSAL_DT_LIMITS.loose, tripleSecond: REVERSAL_TRIPLE_SECOND.loose,
};
/** one set for both profiles: the galleries drew from the loose profile's wedges, and no shape figure separated the
    user's yes from the rest (verification/chart_patterns/wedge_labels.py) */
export const WEDGE_V1: WedgeConfig = { ...WEDGE_LIMITS.strict, maxSkip: 2 };
export const WEDGE_V1_LOOSE: WedgeConfig = { ...WEDGE_LIMITS.loose, maxSkip: 2 };
export const CONSOLIDATION_V0: ConsolidationConfig = { wedge: WEDGE_V1, minHeightAtr: 3, minBars: 15, maxBars: 120, flatTol: 0.15, levelTol: 0.07, maxDrift: 1.25, minConverge: 0.3, minOpenWidth: 0.25, minAnchorSpan: 0.4, minApexProgress: 0.5, maxOneSide: 0.5, containTol: 0.1, minLastLeg: 0.4 };
export const CONSOLIDATION_V0_LOOSE: ConsolidationConfig = { wedge: WEDGE_V1_LOOSE, minHeightAtr: 2.5, minBars: 12, maxBars: 200, flatTol: 0.2, levelTol: 0.07, maxDrift: 2, minConverge: 0.2, minOpenWidth: 0.1, minAnchorSpan: 0.3, minApexProgress: 0.35, maxOneSide: 0.65, containTol: 0.15, minLastLeg: 0.3 };
export const CUP_V0: CupConfig = { minCupBars: 25, maxCupBars: 250, minDepthAtr: 4, lipTol: 0.15, minBottomPos: 0.25, minFill: 0.45, minBowlR2: 0.4, minPriorAdvance: 0.3, trendLookback: 60, minHandleDepth: 0.08, maxHandleDepth: 0.6, maxHandleRatio: 0.6, namedHandleBars: 6, namedHandleRatio: 0.1, longHandleBars: 10 };
export const CUP_V0_LOOSE: CupConfig = { ...CUP_V0, minCupBars: 20, minDepthAtr: 3.5, lipTol: 0.25, minBottomPos: 0.15, minFill: 0.4, minBowlR2: 0.3, minPriorAdvance: 0.2, minHandleDepth: 0.05, maxHandleDepth: 0.7, maxHandleRatio: 0.7 };
/* the mark (the user's galleries B2 and F1 of 2026-12-16, CP32 "Beri tanda kualitas"): a pause of 7 bars or more read as
   a clear flag in 13 of 13 pictures, a shorter one in 8 of 17 */
export const TIGHT_V0: TightFlagConfig = { minPullbackBars: 3, minRollback: 0.15, minAnchorSpan: 0.4, textbookMinPauseBars: 7 };
export const TIGHT_V0_LOOSE: TightFlagConfig = { minPullbackBars: 2, minRollback: 0.1, minAnchorSpan: 0.3, textbookMinPauseBars: 7 };
/* the base as the user judged it on 24 pictures (2026-12-15): every base he accepted has at least 11 bars (11 to 28;
   0.44 to 2.2 times the leg's bars), most he refused are shorter; the base's height did not decide (one accepted base
   is 0.55 of the leg high). In sample: 5 of 5 accepted kept, 16 of 19 others dropped */
const TOUCH_V0 = { minTouches: 2, tolAtr: 0.5, minGap: 5, maxBaseBars: 46, maxBaseToLeg: 3.5, maxDepth: 0.6 };
/* a base's length (the user's gallery L1 of 2026-12-16, 24 bases the caps of 30 bars and 2.5 legs refused): 19 accepted,
   3 refused, 2 unsure, so every base may run to 46 bars and 3.5 legs, as a touched one already could */
/* the mark (the user's gallery D1 of 2026-12-16, 24 Rally-Base-Drops; CP38 "A"): a base of 21 bars or more 11 accepted,
   none unsure; 20 or fewer 2 accepted, 11 unsure. Only that type was judged by its base's length */
const BASE_TEXTBOOK_V0 = { rally_base_drop: 21 };
export const BASE_V0: BaseConfig = { minBaseBars: 11, maxBaseBars: 46, maxBaseToLeg: 3.5, maxDepth: 0.5, maxBaseEff: 0.6, touch: TOUCH_V0, textbookMinBars: BASE_TEXTBOOK_V0 };
export const BASE_V0_LOOSE: BaseConfig = { minBaseBars: 2, maxBaseBars: 46, maxBaseToLeg: 3.5, maxDepth: 0.62, maxBaseEff: 0.8, touch: { ...TOUCH_V0, maxDepth: 0.62 }, textbookMinBars: BASE_TEXTBOOK_V0 };
/* the sideways channel as the user judged it (galleries W1 and W2 of 2026-12-16): with two touches of each line 17 of
   24 boxes accepted (13 of 24 without); under 30 bars the accepted ones carry "ya lower TF". 15 bars = 3 weeks, the
   floor under which the literature calls a range a flag; 61.8 = the Choppiness Index's usual sideways level */
export const SIDEWAYS_V0 = { minBars: 15, maxBars: 60, minChop: 61.8, maxDrift: 0.35, touchZone: 0.15, touchGap: 2, minTouches: 2, lowerTfBelowBars: 30, startBack: 12 };
export const FLAG_V0: FlagConfig = {
  profile: 'flag-v0-uncalibrated', families: ['flag', 'tight_flag', 'reversal', 'consolidation', 'cup', 'base', 'wave', 'sideways'], reversal: REVERSAL_V0, consolidation: CONSOLIDATION_V0, cup: CUP_V0, tight: TIGHT_V0, base: BASE_V0, wave: { minBars: 4, maxBars: 60, ...WAVE_PULLBACK_LIMITS.strict, chance: { step: WAVE_CHANCE.step, share: WAVE_CHANCE.stock, box: WAVE_CHANCE.box.stock }, box: { on: 1, closeTop: 0, lookback: 250, eqTol: 0.05, maxBoxBars: 200, ...WAVE_BOX_LIMITS.strict, cut: 1, ...WAVE_POLE_CUT } }, sideways: SIDEWAYS_V0, scales: [2, 3, 5, 8], atrLength: 14,
  /* the pole as the user judged it on 36 pictures (2026-12-15): long and uneven poles are poles (up to 31 bars,
     efficiency from 0.42), small ones are not (under about 4.5 ATR), and a move that only wins back part of a larger
     move the other way is that move's correction. In sample: all 12 accepted poles kept, 9 of 12 refused ones dropped */
  minPoleAtr: 4.5, maxPoleBars: 35, minPoleEff: 0.4, maxPoleSkips: 2, maxPolePause: 0.25, maxPriorMove: 1.5, priorMoveBars: 20, poleStartBack: 10, poleStartFar: true,
  /* the user's gallery B1 (2026-12-15, 18 band moves the swings miss): 3 closes outside the band keep 5 of 7 accepted
     and none of the 3 refused; the accepted ones ran from 2.6 ATR */
  bandPole: { minCloses: 3, maxGap: 2, startBack: 10, minAtr: 2.5 },
  maxRollback: 0.5, maxWidthRatio: 0.5, flatTol: 0.1, requireDrift: true, parallelTol: 0.5, pennantMinConverge: 0.3,
  volumeDriesUpMax: { bullish_flag: 0.7, bullish_pennant: 0.7 },
  textbook: { maxRollback: 0.45, parallelTol: 0.4, maxWidthRatio: 0.4, flatTol: 0.05, maxConsolBars: 25, maxDurationRatio: 2.5, minPoleAtr: 3.5, minBreakoutAtr: 0.2, maxVolumeRatio: 1 },
  containTol: 0.1, minLastLeg: 0.4, maxConsolBars: 30, maxDurationRatio: 3, maxStillShare: 0.2,
  breakoutBufferAtr: 0, targetK: 1, maxOutcomeBars: 60, diagnostics: false, maxRejections: 5000,
  /* CP69 B: a pole's measured move is taken at 80 % */
  poleTargetK: 0.8,
  /* CP68 A: no tight flag on a bar shorter than one hour (15m, 5m); 1h, 4h and a day keep it */
  minBarMinutes: { bullish_tight_flag: 60, bearish_tight_flag: 60 },
  /* CP214: nor a pattern marked Lower TF */
  minBarMinutesLowerTf: 60,
};
export const FLAG_V0_LOOSE: FlagConfig = {
  ...FLAG_V0, profile: 'flag-v0-loose-uncalibrated', wave: { minBars: 4, maxBars: 60, ...WAVE_PULLBACK_LIMITS.loose, chance: { step: WAVE_CHANCE.step, share: WAVE_CHANCE.stock, box: WAVE_CHANCE.box.stock }, box: { on: 1, closeTop: 0, lookback: 250, eqTol: 0.05, maxBoxBars: 200, ...WAVE_BOX_LIMITS.loose, cut: 1, ...WAVE_POLE_CUT } }, reversal: REVERSAL_V0_LOOSE, consolidation: CONSOLIDATION_V0_LOOSE, cup: CUP_V0_LOOSE, tight: TIGHT_V0_LOOSE, base: BASE_V0_LOOSE,
  minPoleAtr: 3.5, maxPolePause: 0.35, maxPriorMove: 2, bandPole: { minCloses: 2, maxGap: 2, startBack: 10, minAtr: 2.5 },
  maxRollback: 0.62, maxWidthRatio: 0.7, flatTol: 0.2, requireDrift: false, parallelTol: 0.9, pennantMinConverge: 0.25,
  containTol: 0.2, minLastLeg: 0.25, maxConsolBars: 45, maxDurationRatio: 5,
};
/** The candidate of tuning round 1 (verification/chart_patterns/reports/round1_calibration_analysis.md, section 5.1):
    the loose profile with the eight thresholds the two verifiers' per-check answers on 200 training candidates point
    to. NOT ADOPTED: the labels are the verifiers', and the user's own judgement of them (step 1.9) decides whether
    these values stand; alone it finds 4 of the 40 flags the scouts marked (the report's finding 3). */
export const FLAG_V1_CANDIDATE: FlagConfig = {
  ...FLAG_V0_LOOSE, profile: 'flag-v1-candidate',
  minPoleAtr: 3.5, maxRollback: 0.45, maxWidthRatio: 0.4, flatTol: 0.05, parallelTol: 0.4,
  maxConsolBars: 25, maxDurationRatio: 2.5, breakoutBufferAtr: 0.2,
};

const RULES: [keyof FlagConfig, number, number, boolean][] = [       // key, min, max, integer
  ['atrLength', 2, 200, true], ['minPoleAtr', 0, 100, false], ['maxPriorMove', 0, 100, false], ['priorMoveBars', 1, 1000, true], ['poleStartBack', 0, 200, true], ['maxPoleBars', 1, 500, true], ['minPoleEff', 0, 1, false],
  ['maxPoleSkips', 0, 10, true], ['maxPolePause', 0, 1, false], ['maxRollback', 0, 1, false], ['maxWidthRatio', 0, 5, false],
  ['flatTol', 0, 5, false], ['parallelTol', 0, 10, false], ['containTol', 0, 1, false], ['minLastLeg', 0, 1, false],
  ['pennantMinConverge', 0, 5, false], ['maxConsolBars', 2, 1000, true], ['maxDurationRatio', 0, 100, false], ['maxStillShare', 0, 1, false], ['breakoutBufferAtr', 0, 10, false],
  ['targetK', 0.01, 10, false], ['poleTargetK', 0.01, 10, false], ['maxOutcomeBars', 1, 5000, true], ['maxRejections', 0, 1e6, true],
  ['minBarMinutesLowerTf', 0, DAY_MINUTES, true],
];
export const FAMILIES = ['flag', 'tight_flag', 'reversal', 'consolidation', 'cup', 'base', 'wave', 'sideways'];
const TIGHT_RULES: [keyof TightFlagConfig, number, number, boolean][] = [
  ['minPullbackBars', 1, 500, true], ['minRollback', 0, 1, false], ['minAnchorSpan', 0, 1, false], ['textbookMinPauseBars', 1, 500, true],
];
const CUP_RULES: [keyof CupConfig, number, number, boolean][] = [
  ['minCupBars', 3, 5000, true], ['maxCupBars', 5, 5000, true], ['minDepthAtr', 0, 100, false], ['lipTol', 0, 1, false],
  ['minBottomPos', 0, 0.5, false], ['minFill', 0, 1, false], ['minBowlR2', 0, 1, false], ['minPriorAdvance', 0, 20, false], ['trendLookback', 5, 1000, true],
  ['minHandleDepth', 0, 1, false], ['maxHandleDepth', 0, 1, false], ['maxHandleRatio', 0, 5, false], ['namedHandleBars', 1, 1000, true], ['namedHandleRatio', 0, 5, false], ['longHandleBars', 1, 1000, true],
];
const WEDGE_RULES: [keyof WedgeConfig, number, number, boolean][] = [
  ['minAnchorSpan', 0, 1, false], ['minConverge', 0, 1, false], ['maxDrift', 0, 20, false], ['minLegBars', 1, 500, true], ['minLastLegBars', 1, 500, true], ['maxLastLowAbove', 0, 5, false], ['maxWaitBars', 1, 500, true], ['maxWaitShare', 0, 5000, false], ['emptyOver', 0, 1, false], ['maxEmptyRun', 0, 1, false], ['lineTol', 0, 1, false], ['tidyMax', 1, 100, false], ['maxSkip', 0, 10, true],
  ['minHeightAtr', 0, 100, false], ['minBars', 1, 5000, true], ['maxBars', 5, 5000, true], ['minOpenWidth', 0, 1, false], ['maxOneSide', 0, 1, false], ['containTol', 0, 1, false], ['minLastLeg', 0, 5, false],
];
const CONSOLIDATION_RULES: [Exclude<keyof ConsolidationConfig, 'wedge'>, number, number, boolean][] = [
  ['minHeightAtr', 0, 100, false], ['minBars', 1, 5000, true], ['maxBars', 5, 5000, true], ['flatTol', 0, 5, false], ['levelTol', 0, 5, false], ['maxDrift', 0, 20, false],
  ['minConverge', 0, 1, false], ['minOpenWidth', 0, 1, false], ['minAnchorSpan', 0, 1, false], ['minApexProgress', 0, 1, false], ['maxOneSide', 0, 1, false], ['containTol', 0, 1, false], ['minLastLeg', 0, 5, false],
];
const REVERSAL_RULES: [keyof ReversalConfig, number, number, boolean][] = [
  ['minHeightAtr', 0, 100, false], ['minPriorTrend', 0, 20, false], ['trendLookback', 5, 1000, true], ['extremumTol', 0, 1, false],
  ['necklineTol', 0, 1, false], ['headProminence', 0.01, 1, false], ['shoulderTol', 0, 2, false], ['maxNeckSlope', 0, 5, false],
  ['minTimeSymmetry', 0, 1, false], ['minSeparation', 1, 500, true], ['maxFormationBars', 5, 5000, true], ['containTol', 0, 1, false], ['maxInnerRebound', 0, 5, false],
  ['leadInSpan', 0, 20, false], ['leadInMinBars', 1, 500, true], ['maxSkip', 0, 10, true], ['maxLastPast', 0, 1, false], ['maxLastShort', 0, 1, false],
  ['dtMinHeightAtr', 0, 100, false], ['dtMinPriorTrend', 0, 20, false], ['dtMaxFormationBars', 5, 5000, true], ['dtMaxWaitBars', 1, 5000, true], ['dtMinLegAB', 1, 500, true], ['dtMinLegBC', 1, 500, true], ['dtMinLegRatio', 0, 1, false], ['dtMaxLastLegAtr', 0, 5000, false], ['dtMinPairBars', 1, 500, true], ['dtMinPairRatio', 0, 1, false], ['dtMinHumpBars', 0, 500, true], ['dtMinHumpRatio', 0, 1, false], ['dtMaxBand', 0, 1, false],
];
/** The pattern types a mark can stand on: those its detector sets it for (flag.ts marks, base.ts marks). */
export const MARK_TYPES = {
  volumeDriesUp: ['bullish_flag', 'bearish_flag', 'bullish_pennant', 'bearish_pennant'],
  baseTextbook: ['rally_base_rally', 'drop_base_drop', 'drop_base_rally', 'rally_base_drop'],
} as const;
/** The problems of a profile (empty: valid). A scan refuses an invalid profile: no hidden fallback. */
export function configProblems(c: FlagConfig): string[] {
  const out: string[] = [];
  if(!c || typeof c.profile !== 'string' || !c.profile) out.push('profile: a name is required');
  if(!Array.isArray(c?.scales) || !c.scales.length || c.scales.some(s => !Number.isInteger(s) || s < 1 || s > 100)
    || new Set(c.scales).size !== c.scales.length) out.push('scales: distinct whole numbers from 1 to 100');
  for(const [k, lo, hi, int] of RULES){
    const v = c?.[k] as unknown;
    if(typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) out.push(`${k}: ${int ? 'a whole number' : 'a number'} from ${lo} to ${hi}`);
  }
  if(c?.bandPole !== null) for(const [k, lo, hi, int] of [['minCloses', 1, 100, true], ['maxGap', 1, 100, true], ['startBack', 0, 200, true], ['minAtr', 0, 100, false]] as [keyof NonNullable<FlagConfig['bandPole']>, number, number, boolean][]){
    const v = c?.bandPole?.[k] as unknown;
    if(typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) out.push(`bandPole.${k}: ${int ? 'a whole number' : 'a number'} from ${lo} to ${hi}`);
  }
  for(const k of ['requireDrift', 'diagnostics', 'poleStartFar'] as const) if(typeof c?.[k] !== 'boolean') out.push(`${k}: true or false`);
  if(!Array.isArray(c?.families) || !c.families.length || c.families.some(f => !FAMILIES.includes(f)) || new Set(c.families).size !== c.families.length) out.push(`families: one or more of ${FAMILIES.join(', ')}`);
  for(const [k, lo, hi, int] of REVERSAL_RULES){
    const v = c?.reversal?.[k] as unknown;
    if(typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) out.push(`reversal.${k}: ${int ? 'a whole number' : 'a number'} from ${lo} to ${hi}`);
  }
  /* the triple's second way: null, or every derived limit and nothing else, each in the range of the limit it stands for */
  const second = c?.reversal?.tripleSecond as unknown;
  if(second !== null){
    if(!second || typeof second !== 'object' || Array.isArray(second)) out.push('reversal.tripleSecond: null or the derived limits');
    else {
      const own = Object.keys(REVERSAL_DT_LIMITS.strict);
      for(const k of Object.keys(second)) if(!own.includes(k)) out.push(`reversal.tripleSecond.${k}: not a derived limit`);
      for(const [k, lo, hi, int] of REVERSAL_RULES) if(own.includes(k)){
        const v = (second as Record<string, unknown>)[k];
        if(typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) out.push(`reversal.tripleSecond.${k}: ${int ? 'a whole number' : 'a number'} from ${lo} to ${hi}`);
      }
    }
  }
  for(const k of ['maxRollback', 'parallelTol', 'maxWidthRatio', 'flatTol', 'maxConsolBars', 'maxDurationRatio', 'minPoleAtr', 'minBreakoutAtr', 'maxVolumeRatio'] as const){
    const v = c?.textbook?.[k] as unknown;
    if(typeof v !== 'number' || !Number.isFinite(v) || v < 0) out.push(`textbook.${k}: a number from 0`);
  }
  for(const [k, lo, hi, int] of [['minBaseBars', 1, 500, true], ['maxBaseBars', 2, 5000, true], ['maxBaseToLeg', 0, 100, false], ['maxDepth', 0, 1, false], ['maxBaseEff', 0, 1, false]] as [keyof BaseConfig, number, number, boolean][]){
    const v = c?.base?.[k] as unknown;
    if(typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) out.push(`base.${k}: ${int ? 'a whole number' : 'a number'} from ${lo} to ${hi}`);
  }
  for(const [k, lo, hi, int] of [['minTouches', 0, 100, true], ['tolAtr', 0, 100, false], ['minGap', 0, 500, true], ['maxBaseBars', 2, 5000, true], ['maxBaseToLeg', 0, 100, false], ['maxDepth', 0, 1, false]] as [keyof BaseConfig['touch'], number, number, boolean][]){
    const v = c?.base?.touch?.[k] as unknown;
    if(typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) out.push(`base.touch.${k}: ${int ? 'a whole number' : 'a number'} from ${lo} to ${hi}`);
  }
  /* a mark's limits per pattern type: a plain object whose every key is a type its detector marks (a misspelt or a
     foreign type would silently give no mark) */
  /* minBarMinutes: any pattern type, up to a day (a date key reads as one day, barlength.ts, so a longer limit would hold a
     type back on daily bars too) */
  for(const [name, v, types, lo, hi, int] of [['volumeDriesUpMax', c?.volumeDriesUpMax, MARK_TYPES.volumeDriesUp, 0, 100, false], ['base.textbookMinBars', c?.base?.textbookMinBars, MARK_TYPES.baseTextbook, 1, 5000, true],
    ['minBarMinutes', c?.minBarMinutes, PATTERN_TYPES, 1, DAY_MINUTES, true]] as [string, unknown, readonly string[], number, number, boolean][]){
    if(!v || typeof v !== 'object' || Array.isArray(v) || Object.entries(v as object).some(([k, x]) => !types.includes(k) || typeof x !== 'number' || !Number.isFinite(x) || x < lo || x > hi || (int && !Number.isInteger(x))))
      out.push(`${name}: ${int ? 'whole numbers' : 'numbers'} from ${lo} to ${hi} per pattern type, of ${types.join(', ')}`);
  }
  /* a lower bound above its upper bound finds nothing, silently */
  for(const [name, lo, hi] of [['wave.minBars <= wave.maxBars', c?.wave?.minBars, c?.wave?.maxBars], ['sideways.minBars <= sideways.maxBars', c?.sideways?.minBars, c?.sideways?.maxBars], ['base.minBaseBars <= base.maxBaseBars', c?.base?.minBaseBars, c?.base?.maxBaseBars],
    ['consolidation.minBars <= consolidation.maxBars', c?.consolidation?.minBars, c?.consolidation?.maxBars], ['cup.minCupBars <= cup.maxCupBars', c?.cup?.minCupBars, c?.cup?.maxCupBars], ['cup.minHandleDepth <= cup.maxHandleDepth', c?.cup?.minHandleDepth, c?.cup?.maxHandleDepth]] as [string, unknown, unknown][])
    if(typeof lo === 'number' && typeof hi === 'number' && lo > hi) out.push(name);
  /* the same across keys (re-check 2026-12-17): a mark or a second limit that the first limit makes unreachable */
  const baseMax = Math.max(Number(c?.base?.maxBaseBars), Number(c?.base?.touch?.maxBaseBars));
  for(const [name, lo, hi] of [['base.minBaseBars <= base.touch.maxBaseBars', c?.base?.minBaseBars, c?.base?.touch?.maxBaseBars], ['reversal.minSeparation <= reversal.dtMaxFormationBars', c?.reversal?.minSeparation, c?.reversal?.dtMaxFormationBars],
    ['tight.textbookMinPauseBars <= maxConsolBars', c?.tight?.textbookMinPauseBars, c?.maxConsolBars], ['sideways.lowerTfBelowBars: 0 (no mark) or above sideways.minBars', c?.sideways?.lowerTfBelowBars === 0 ? undefined : c?.sideways?.minBars, Number(c?.sideways?.lowerTfBelowBars) - 1],
    ...Object.entries(c?.base?.textbookMinBars && typeof c.base.textbookMinBars === 'object' ? c.base.textbookMinBars : {}).map(([t, v]) => [`base.textbookMinBars.${t} <= the longest base`, v, baseMax])] as [string, unknown, unknown][])
    if(typeof lo === 'number' && typeof hi === 'number' && lo > hi) out.push(name);
  for(const k of ['minBars', 'maxBars'] as const){ const v = c?.wave?.[k] as unknown; if(typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > 5000) out.push(`wave.${k}: a whole number from 1 to 5000`) }
  for(const [k, lo, hi, int] of [['on', 0, 1, true], ['closeTop', 0, 1, true], ['minTouchTop', 0, 100, true], ['minTouchBottom', 0, 100, true], ['minBoxShape', 0, 3, true], ['minShapeHeightAtr', 0, 100, false], ['lookback', 5, 5000, true], ['eqTol', 0, 1, false], ['minPoleAtr', 0, 100, false], ['maxPriorMove', 0, 50, false], ['maxPoleBars', 1, 5000, true], ['minBoxBars', 1, 5000, true], ['minBoxPole', 0, 50, false], ['maxBoxBars', 1, 5000, true], ['maxBoxDepth', 0, 5, false], ['maxBoxSlope', 0, 20, false], ['cut', 0, 1, true], ['cutShare', 0, 1, false], ['cutBars', 1, 5000, true], ['cutSize', 0, 5, false], ['cutMinAtr', 0, 100, false]] as [string, number, number, boolean][]){
    const v = (c?.wave?.box as Record<string, unknown> | undefined)?.[k];
    if(typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) out.push(`wave.box.${k}: ${int ? 'a whole number' : 'a number'} from ${lo} to ${hi}`);
  }
  for(const [k, lo, hi, int] of [['minBars', 2, 5000, true], ['maxBars', 2, 5000, true], ['minChop', 0, 100, false], ['maxDrift', 0, 1, false], ['touchZone', 0, 0.5, false], ['touchGap', 0, 500, true], ['minTouches', 0, 100, true], ['lowerTfBelowBars', 0, 5000, true], ['startBack', 1, 500, true]] as [keyof FlagConfig['sideways'], number, number, boolean][]){
    const v = c?.sideways?.[k] as unknown;
    if(typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) out.push(`sideways.${k}: ${int ? 'a whole number' : 'a number'} from ${lo} to ${hi}`);
  }
  for(const [k, lo, hi, int] of TIGHT_RULES){
    const v = c?.tight?.[k] as unknown;
    if(typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) out.push(`tight.${k}: ${int ? 'a whole number' : 'a number'} from ${lo} to ${hi}`);
  }
  for(const [k, lo, hi, int] of CUP_RULES){
    const v = c?.cup?.[k] as unknown;
    if(typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) out.push(`cup.${k}: ${int ? 'a whole number' : 'a number'} from ${lo} to ${hi}`);
  }
  for(const [k, lo, hi, int] of CONSOLIDATION_RULES){
    const v = c?.consolidation?.[k] as unknown;
    if(typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) out.push(`consolidation.${k}: ${int ? 'a whole number' : 'a number'} from ${lo} to ${hi}`);
  }
  for(const [k, lo, hi, int] of WEDGE_RULES){
    const v = c?.consolidation?.wedge?.[k] as unknown;
    if(typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi || (int && !Number.isInteger(v))) out.push(`consolidation.wedge.${k}: ${int ? 'a whole number' : 'a number'} from ${lo} to ${hi}`);
  }
  return out;
}
/** A stable hash of the profile (FNV-1a over its canonical JSON, keys sorted): part of every result's identity. */
export function configHash(c: FlagConfig): string {
  const canon = (o: unknown): unknown => o && typeof o === 'object' && !Array.isArray(o) ? Object.keys(o).sort().map(k => [k, canon((o as Record<string, unknown>)[k])]) : o;
  const s = JSON.stringify(canon(c));
  let h = 0x811c9dc5;
  for(let i = 0; i < s.length; i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0 }
  return h.toString(16).padStart(8, '0');
}

export type PatternConfig = FlagConfig;
