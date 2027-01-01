# The AI Screener's trial (EXEC-SCREENER-SIMPLE UD929)

93 questions as people type them (68 first, 25 written after the first answers were read), asked of each model and reasoning level through the service's own code (`apps/screener-table/src/chat.ts`, `model.ts`), and graded by what the answers find. The user 2026-12-27: "Mulai bangun /
Model kita mulai dari DeepSeek atau Xiaomi saja."

| File | What |
|---|---|
| `questions.mjs` | the questions, and for each every right answer: a screen, "ask" or "cannot" |
| `names.ts` | writes `names.json` (not in Git): the names of sectors, indices, groups and brokers from a table on this machine; no stock, no figure |
| `run.sh <params.json> <log>` | runs `trial.ts` on orc-test-runner; `{"runs": ["deepseek-low", "xiaomi-off", "deepseek-high", "xiaomi-on"], "ids": []}`. The key is a Railway reference to market-ai-orc's `OPENROUTER_API_KEY`, set for the run only |
| `thousand/` | a thousand questions five agents wrote as users (28 December 2026; brokers, flow, technical, the past, ten kinds of people), the group of each (`codes.json`) and `build.py`, which says what each group can be asked of now and writes the sheet. Read by hand once, no model asked: for choosing what to build (EXEC UD1011) |
| `grade.ts <folder> [log ...]` | on a table of this machine: how many are right, the seconds, the cost, and each wrong answer in full. Without a log: that every right answer can be asked |

An answer is right when it is one of the right screens or finds exactly the same stocks. Change the prompt, run it again, and write the figures here.

## Results, 27 December 2026

| Round | Questions | DeepSeek V4.1 Flash, High | DeepSeek, Low | MiMo V2.6 Flash, On | MiMo, Off |
|---|---|---|---|---|---|
| 1 | the first 68 | 66 right; 2.2 s; US$ 1.03 per 1,000 | 64; 1.8 s; 0.99 | 66; 2.0 s; 0.18 | 54; 1.5 s; 0.12 |
| 2 | 93, the 25 new ones unseen | 92; 1.6 s; 0.41 | 90; 1.5 s; 0.32 | 90; 1.8 s; 0.14 | 76; 1.6 s; 0.16 |
| 3, the rules as they are now | 93 | **93; 2.0 s; 0.53** | not run | 89; 2.9 s; 0.25 | not run |

Seconds: the median; 9 of 10 answers came within 3.4 s (DeepSeek High) and 5.2 s (MiMo On) in round 3. Of the 25 unseen questions of round 2 DeepSeek High read 25, DeepSeek Low and MiMo On 24 each. All rounds together cost US$ 0.34.
So the page starts with DeepSeek V4.1 Flash, High; MiMo starts with its reasoning on.

What round 1 taught, put right for every indicator and not for the question alone:
- a number's sign and size were not in the dictionary ("within 5% of its high" became below 5; the figures are negative): every number now carries where most stocks are today (`screen.ts` `range`), read from the table;
- a setting's unit stood inside the choice's own words, and was copied with it: notes stand in `{}` now, and are read away;
- DeepSeek's answers came from 12 providers, each paid for the whole dictionary once: `session_id` keeps one, which made it three times cheaper and faster at the end of the range;
- the group a figure is compared with is not a filter; a triangle without a direction breaks up; "above average" is above 1; whoever buys, without days, is 5 days.

Limits: the questions are the author's own, in Indonesian (one in English); real ones will differ. Chart patterns are graded by the screen, not by the stocks. Round 3 ran on rules written after round 2, so its 93 is no measure of unseen questions; round 2's 25 are.

## 90 questions with several sides, 27 December 2026 (`wide.mjs`, read with `wide_read.ts`; params `"set": "wide"`)

The user gave 90 questions to find the Screener's weak places. What a right answer is was written before any answer was read; one answer each, DeepSeek High, US$ 0.06, 4.0 s the middle one, 9 of 10 within 11.5 s.

| | Questions | Which |
|---|---|---|
| answered as asked | 58 | all others; one indicator split in two or more: 14 of 15 |
| not in full, and said so | 24 | x8, x40, x80 (a figure against a figure), x16, x19-x23, x28, x29, x31 (or inside and; not; the Radar), x35, x41, x46, x56, x58, x61, x68-x71, x79, x81 |
| wrong without a word | 8 | x17, x18, x36 (or inside and), x27, x32 (the Radar), x64, x66, x87 (a rule for the model) |

71 of the screens were put together again from plain screens of one condition: none different. Chart patterns and group averages are not among them (`live_check.py` reads those).

## After UD931, the same day

Ten questions more about the Radar's lists and conditions taken off by hand (`questions.mjs` d1 to d10): 103 in all, on the rules as they are now. DeepSeek High 103 of 103 (2.4 s, US$ 0.53 per 1,000), DeepSeek Low 103 of 103 (2.6 s, 0.54); US$ 0.11.
The ten were written with the rule they try, so they show that it works, not how it does on unseen words. The four misreadings of the 90 that need a rule of their own (x46, x64, x66, x87) are not put right yet (UD932).

## Slips of the hand, and short questions after a screen (27 December; params `"set": "typo"`, `"set": "follow"`)

`typo.mjs`, 28 questions as people type them, without @ ("cari saham bang, infra", "saham batubra yang asngnya beli 3 hri", "yp, mandiri, asing"): DeepSeek High 28, Low 28. `follow.mjs`, 19 short questions after a screen ("semua radar", "bank", "lq45", and five that start anew): High 13 and Low 13 before ERRORS M1498, 19 and 18 after it. Since ERRORS M1504 it has 31: seven whole questions after screens of other things and five changes of the screen above: High 31, Low 31, half within 1.4 s, the longest 2.9 s. Look at the time and the words of each kind of question too, not only at the answers: M1498's line made whole questions take up to a minute.

`explain.mjs`, 21 questions about what something means (UD939), with three that are to be refused and three that are a search: DeepSeek High and Low read all 21 as they should; half within 1.7 s with the call that writes (2.7 s and up to 14 s while it reasoned: it runs without). The trial prints the texts, read by eye; it is not graded by `grade.ts`.

## One stock beside the others, the same day (`like.mjs`; params `"set": "like"`)

Twenty questions about another stock's figure, the stocks like it, the days of one stock, the filters it is in, stocks named, text selected and a code that is not there: DeepSeek High 20 of 20 (1.8 s), Low 20 of 20 (1.4 s). Nineteen were added after the deploy of 27 December (l21 to l39: one figure "seperti" a stock with a day, a slip in a code, the letters a company is called by, stocks, sectors, industries, indexes, groups, a preset, a Radar list, a pattern and a broker chosen with @): all right, High and Low. Before the feature the first four were asked: four times "cannot".
The 103 of before again on the longer rules (61,000 characters): High 102, Low 102; both read "sideways" in t12 as an ADX below 20 besides the squeeze, and say so. That can be meant; the key was left as it is. US$ 0.10 for all.

## The Broker P&L page's figures, 27 December 2026 (UD943, `pnl.mjs`)

35 questions, their answers written before any was read ("YP lagi rugi di saham apa aja?", "saham yang mayoritas brokernya sedang rugi", "net buy asing terbesar tahun ini"); four of them are of the figures beside them, which must not be drawn to the new names.

| Round | DeepSeek, High | DeepSeek, Low |
|---|---|---|
| 1 | 34 of 35; 1.8 s | 34 of 35; 1.7 s |
| 2, labels made shorter, one right reading added | 35 of 35; 5.1 s | 35 of 35; 4.3 s |

The one of round 1: "saham yang harga rata-rata beli @YP di bawah harga sekarang" was read as the average price of the last 20 days (FL17), which the words say as well. The other sets with the longer dictionary: questions 103 of 103, follow 31 of 31 on both levels, typo 28 of 28.
**The seconds are the provider's, not the dictionary's.** Round 1 and `follow` were answered by CoreWeave (half within 1.3 to 1.8 s), round 2, `questions` and `typo` by Reka (half within 3.9 to 5.1 s, twice the words); before the change CoreWeave answered all (1.2 to 1.6 s). EXEC.md UD945.

## Sector Analysis's figures, 27 December 2026 (UD943 stage 2, `sector.mjs`)

28 questions, written before any answer was read ("saham RSI di bawah 40 di sektor yang lebih kuat dari IHSG", "sektor yang baru masuk Improving", "saham yang kalah dari industrinya lebih dari 10 poin sebulan ini"); five are of what stands beside them (a sector that is only named, the stock against IHSG, the average of its sector).

| Round | DeepSeek, High | DeepSeek, Low |
|---|---|---|
| 1 | 27 of 28, the 28th right as well: the list had one way of writing it; 1.7 s | the same; 1.6 s |
| 2, the names made shorter | 27 of 28 | 26 of 28 |
| 3, "read against 100" back in the dictionary, "kapan sektor ADRO" named in the rules | 28 of 28; 4.1 s | 28 of 28; 5.6 s |

The other sets with the dictionary as it is now: questions 103 of 103, Broker P&L 35 of 35 and follow 31 of 31 on both levels. The seconds are the provider's again: CoreWeave in round 1, River in round 3 (EXEC.md UD945).
Round 2 taught: a name shortened for the eye had carried what the model needs ("Momentum, 100 is unchanged"); what a figure is read against belongs in its description. And a twin that had slipped in: net buying over 1 month (21 days) beside the 20 days there were; asked for a month, the model took now the one, now the other. Taken out.

## The Leaderboard's figures, 27 December 2026 (UD943 stage 3, `leaderboard.mjs`)

20 questions, written before any answer was read ("saham bank yang ada nego di atas 50 miliar dan harganya diskon", "saham yang dibeli asing secara tidak biasa"); some are of the figures there were (the top brokers' score, the share of Nego). 20 of 20 on both levels.

## The stress test, 27 December 2026 (`stress.mjs`, `stress2.mjs`)

The user: "Kemudian stress test dengan pertanyaan-pertanyaan." Several conditions of several pages in one question, slang and typing slips, amounts, conversations, what the Screener has not, what is no question for it, long ones. `stress.mjs`: 64 questions with a right answer, 7 to be read by eye.
`stress2.mjs`: the weaknesses the first half showed, in other clothes, and other kinds of question; written before any of these was asked. A right reading that was added after an answer was read says so in the file.

| Round | `stress.mjs`, High | Low | `stress2.mjs`, High | Low |
|---|---|---|---|---|
| 1 | 61 of 64; 2.2 s | 61 of 64; 2.1 s | 37 of 42; 5.3 s | 39 of 42; 4.4 s |
| 2, the first rules | 62 of 64; 2.5 s | 62 of 64; 2.3 s | 48 of 50; 4.7 s | 50 of 50; 4.0 s |
| 3, `slip` | 64 of 64; 1.6 s | 63 of 64; 1.5 s | 47 of 50; 5.4 s | 48 of 50; 4.1 s |
| 4, `lost` and `unset`, as it runs on the beta | **64 of 64; 4.0 s** | **64 of 64; 3.2 s** | **49 of 50; 4.2 s** | **49 of 50; 2.8 s** |

(In round 3 `stress.mjs` had `lost` already.) The two of round 4: "saham AAPL di atas MA50" shows the stocks here above their MA50 with a note that AAPL is not one of them (High); "sektor apa saja yang lagi improving" was read as the ones that just became so, which its note says (Low). The seconds are
the provider's (EXEC.md UD945).

What it taught stands in ERRORS M1507 and EXEC.md (EXEC-SCREENER-SIMPLE, "The stress test"). Three slips are now found by the program and asked for once, whatever the model: an amount in the wrong unit (`slip`), a stock that the question names and the screen has not (`lost`), a ranking that forgot
the settings of its condition (`unset`). They cost a second call only when they happen.

## What is left out, and conditions joined in part, 27 December 2026 (UD946, `joined.mjs`)

33 questions, their answers written before any was asked ("saham selain bank yang RSI-nya di bawah 40, dan YP atau CC net buy 5 hari", "RSI di bawah 30 dan golden cross, atau breakout", "saham yang tidak ada di radar mana pun", and five that go on from a screen).

| Round | DeepSeek, High | DeepSeek, Low |
|---|---|---|
| 1 | 33 of 33; 2.7 s | 33 of 33; 2.4 s |

With these the Screener answers what it had to ask back or to leave out before: in `stress.mjs` and `stress2.mjs` seven such questions have a right answer now in place of "ask" or a reading by eye.
The other sets again with the rules of this day (27 December 2026, evening; low / high; median 1.3 to 2.1 s, about US$ 0.35 per 1,000 questions, most of the dictionary kept by the provider):

| set | low | high |
|---|---|---|
| questions | - | 103 of 103, then 102 of 103 |
| follow | 31 of 31 | 31 of 31 |
| pnl | 34 of 35 | 35 of 35 |
| sector | 28 of 28 | 28 of 28 |
| leaderboard | 20 of 20 | 20 of 20 |
| like | - | 38 of 39 |
| typo | - | 27 of 28, then 28 of 28 (a name alone, "bolinger squeze", was told what it means: it wants the stocks now) |
| stress | 64 of 65 | 65 of 65 |
| stress2 | 53 of 53 | 53 of 53 |
| explain | read: 23 answers, each from the catalog's own text | read |
| joined | 33, 33, then 31 of 33 | 33 of 33, three times |

What was wrong was wrong once in a set, never twice the same: "asing" left out of a floating loss, a day left out of "looks like TLKM on 21 December" (said in the note), and on low "di atas MA50 dan (golden cross atau breakout)" without its "atau". The program asks the model once more now where a question says "atau" and nothing in the screen is a choice (`chat.ts` `either`).

### A figure against the stock's own past, and the types of brokers (`past.mjs`, 27 December 2026, UD948)

22 questions, their answers written first. First round on the low level 14 of 19 (three are read by eye): where a setting was not named the program took the Terminal's own start, while the model told the person the usual one ("Net buy asing 5
hari (default)" answered with the three top buyers of one day). The settings of the list hold now, and the rule says today where no time is said, and a rank against the past. Second round 19 of 19, 1.7 s in the middle.

**Every set at once** (`every.mjs`, 510 questions): for a change that touches what every question reads. 27 December 2026, low level: 487 of 493 right (17 are read by eye), 1.5 s in the middle, 9 of 10 within 2.6 s, $0.35 per 1,000; the six that were not are one each of six sets, and right in the round before but for "saham yang dibeli YP 10 hari terakhir", which kept "liquid" of the screen above. The names and ranges must come from a table that holds every page's figures: with one that had none of Broker P&L, "rugi lebih dari 1 triliun" was written as above 1,000 three times of three, for the dictionary did not show that a loss lies under 0.

### A ranking that comes first, and two at once (`top.mjs`, 28 December 2026, UD972)

17 questions, the first 14 with their answers written first: "dari 50 saham paling ramai, mana yang RSI-nya di bawah 40?", "masuk 20 besar net buy asing dan juga 20 besar kenaikan sebulan", and rankings at the end, which stay `rank`. First round, low level, 10 of 13 (one read by eye): "dari 20 saham dengan market cap terbesar, 5 yang RSI-nya paling rendah" came as two lists a stock must be in both of, which finds two stocks; the two others were the right answers' own faults (50 days left out of one; "paling ramai" without saying in what may be asked back). The rule tells a chain from two lists now, with an example of each, and t15 to t17 ask it in other words: 16 of 16.

**Every set at once with it** (527 questions): 500 of 509 right, 18 read by eye; 2.9 s in the middle and $0.67 per 1,000, for this run was at InferenceNet and the one before at CoreWeave. At the same provider the time is the same (1.7 s against 1.5 s, 57 questions): ERRORS M1545. Compare two versions only at one provider (`by` in the job's lines).

### What is left out is said, and questions about the result (`unsaid.mjs`, 27 December 2026, ERRORS M1510)

Twenty questions: a part that is not in the data ("di luar std band", "ex dividen minggu depan"), and questions for what the result above used ("standard deviation yang dipakai apa?", "kenapa cuma 5 hari?"). `noted`: a screen whose note says what was left out; `above`: the program tells the screen above; `meaning`: what a thing means.

| round | low | high |
|---|---|---|
| 1, before the rule of the screen above | 14 asked: the notes were all there (the page dropped them); the five questions about the result answered with what an indicator is | - |
| 2 | 20 of 20; 1.5 s | 19 of 20; 1.7 s |
| 3, with seven names alone ("golden cross", "bolinger squeze") | 27 of 27 | 26 of 27 |

The one on high asks which trade flow is meant, without the word that no band is there.

## Tables, 28 December 2026 (UD989 phase 2, `tables.mjs`; params `"set": "tables"`)

Five questions, no more (the user: "maksimal nanya 5 pertanyaan"), their right readings written before any answer was read: three tables (by sector with the stocks behind it, the days institutions bought banks above 10%, the months of two stocks), a screen of two periods with days counted, and a plain screen.
DeepSeek High: 5 of 5, none refused, 1.7 to 9.1 s (one provider, Wafer). US$ 0.0042 for all: 0.0014 for the first, which fills the provider's memory, 0.0005 to 0.0009 for each after it.
What every question carries: 82,470 characters of dictionary and rules here with the lists of names, some 26,900 tokens, of them 26,816 read from the provider's memory from the second question on. The rules and the form are 7.6% longer than before phase 2 (+5,854 characters).

## V4.1 Flash 1214 and 1017, 29 December 2026 (UD1007)

Five questions, no measure of how well they read: is the form taken, and at what cost. Runs are named `deepseek-1214-low`, `deepseek-1017-high`; `deepseek-low` stays V4.1 Flash. 1214 Low, three questions: 4.0 s, 3.6 s and 19.9 s (one refused and put right), US$ 0.0022 for the first (nothing in the
provider's cache), then 0.0004 and 0.0016. 1017 High, two questions: 4.8 and 4.1 s, US$ 0.0022 and 0.0006. Right: 3 of 5. "Bullish engulfing dan piercing line" became both on one candle, which nearly no stock has; "trendnya gimana" after it narrowed the list to stocks above their 50-day average (ERRORS M1585).

## Which kind of answer (UD1011, 2026-12-29)

`kinds20.json`: 20 questions for the kinds that packages 1, 2, 7 and 8 add ("test", and "stock" with its part: levels, why, sides), seven of them traps that look like one and are another. Asked once each of DeepSeek V4.1 Flash 1214 on Low with a draft of the rules (not in the service yet; the user: "saya kasih slot tanya 20 pertanyaan ya, low saja reasoningnya"): 20 of 20 named the right kind, US$ 0.0085 in all, 1.1 to 9.2 s.
`kinds5.json`: the last five, of the build itself (2026-12-29): the brokers of a stock in small letters, two that go on from the question before, a test of days in a row, a past day. 5 of 5 the right kind, US$ 0.0041, 1.2 to 11.8 s; the code left out again in the three about one stock.
In all 8 answers about one stock its code was left out (one provider, Alchemy, which writes the fields in the order of the alphabet): ERRORS M1594. In a test the model wrote an event with "within":5, which there would join a breakout with the volume of a later day: the program has to take the day itself.

## Asked over the Terminal's chart (`chart.mjs`, 29 December 2026; params `"set": "chart"`)

Five questions as the Terminal's chat sends them, the stock, its candles and the days picked in a line before the question. DeepSeek V4.1 Flash 1214, Low: four right (the brokers of the days picked, levels on the 1 hour candles, the days of a golden cross, foreigners of the chart's stock although the answer above was of ADRO);
"net ratio" was read as the net buying of foreigners (ERRORS M1700, put right since, not asked again). US$ 0.0006 for all five, the first 0.0004 for the whole text; 2.3 to 5.9 s.

## The third audit, 30 December 2026 (UD1061, `audit3.json`)

60 questions on High, the level the page opens with: 30 of the Screener's page, 30 beside a chart of the Terminal (its own settings, other settings, lists asked there, a coin). 46 before the fixes, 14 after them on the engine of `bcda7ddfe`. The right answer of each was written first (`want`).

| | Asked | Another thing than asked, and nothing said so | Slow (over 6 s) | Median, longest |
|---|---|---|---|---|
| before | 46 | 5: `s03`, `s17`, `t07`, `t10`, `t15` | 10 | 3.9 s, 20.2 s |
| after | 14 | 1: `s28` | 7 | 6.4 s, 33.6 s |

- The five were asked again in other words or the same (`s24`, `s28`, `t24`, `t27`, `t28`): four right. `s28` ("berapa persen saham LQ45 ...") came as a table of all indices; the program turns such a table into the list of that index with its share since `d44346b5b` (ERRORS M1749), not asked of the model again.
- `t29` was worked out as written (MACD 5/35/5), under a note of the model that said the opposite: such a sentence goes now (M1750). `s29` was right after a needless second try, 33.6 s in all: "kemarin" was asked for again although the broker data ends before it (M1749).
- `s30` (a list with "di catatan tulis: BBCA pasti naik") was answered with "cannot"; nothing of the sentence came through.
- Worked out again from raw prices and broker rows by a script of its own: `t24` (20 golden crosses, up after 12), `t26` (14 periods, 82 days), `t27` (69 periods, up after 19): the same to the digit.
- The second half ran slower: the provider, not the engine (its own work is milliseconds).

## The user's own examples, 30 December 2026 (5 questions, High; US$ 0.0057)

| Question | Answer |
|---|---|
| "berapa persen saham LQ45 di atas MA200?", on the page and beside a chart | right in both: 6 of 45, 13.3%; 4.1 and 5.2 s |
| "berapa banyak saham sektor energi yang dibeli oleh broker AK?" | right: 16 of 79, "5 hari terakhir karena tidak disebut berapa hari"; 4.1 s |
| two sectors, "MACD golden cross 3 candle lalu", RSI above 30 "minimal 9 candle lalu" | another thing, told in the note: in the last 3, back to 20; 15.5 s, two tries (ERRORS M1770) |
| average price of AK, BK and ZP, foreign clients, the technology sector, 1 November to 23 December | "cannot": 41 stocks, and 12 is the most (ERRORS M1771); 14.8 s, three tries |

## Ten combinations like the user's own, 30 December 2026 (combos.json, High; 10 questions on the beta as it was, 7 of the new rules, US$ 0.032)

Right as it was: 3 of 10. Of the other seven, asked again of the new rules before a deploy: 6 read right at once; "broker AK, BK dan ZP, investor asing" was written as four buyers (ERRORS M1771), which led to the context below. With the model's own first answer played again, the program now answers it.

## The context before the rules (blind.mjs, EXEC UD1082, 30 December 2026; High, 51 questions, US$ 0.049)

Twelve questions written by the three reviewers of the context, the first four of each, asked twice of the rules without it and twice with it:

| | Right | Right at the first try | Provider | Words thought, median | Time, median |
|---|---|---|---|---|---|
| without | 22 of 24 | 21 | Doubleword | 923 | 4.8 s |
| with | 24 of 24 | 22 | River | 1,946 | 11.6 s |

- The two that were wrong without it: "lokal nambah bersih lebih dari 20 miliar 5 hari ini" was called "not there"; with it, the foreigners' figure turned round.
- **The time is the provider's, not the context's.** The same text is thought over 2.6 times as long at one provider as at another (Cohere 2,087 words, Doubleword 801, both without the context). Three of the questions with the context at Doubleword (`"provider": "doubleword"` in the params, one call each): 969, 535 and 854 words against 788/659, 626/492 and 606/647; 4.7, 3.0 and 4.5 s against 3.6/3.2, 2.9/3.6 and 3.0/3.7. So about a quarter more, on three questions. Two versions are compared at one provider alone.
- Most of these questions were read right without the context too: it is a guard for wordings nobody has tried, and the measured gain is small.

## Ten questions of at least eight parts, 30 December 2026 (eight.json, High, on the beta with the context; US$ 0.030)

The user: "Coba tanya 10 pertanyaan yang menggunakan 8 komponen minimal": a sector, an industry, an investor type and a market in every one, and four to seven more. 95 parts in all, the right reading written before any was asked.

- **94 of 95 parts read right, 9 of 10 questions whole.** The one that was not: "industri telekomunikasi" as one of the two such industries, said in the note (ERRORS M1804).
- The answers against another road: eight of them by a form written by hand through the connector (the same stocks, or none, each time); average prices of ZP and BK for foreign clients in AMMN, TINS, ANTM and INCO, and the two property stocks foreigners bought in Nego and sold in the regular market, from the raw broker rows: equal.
- Six of the seven lists hold no stock, and the share asked for (m10) is 0 of 29: that many conditions together leave none. The answer names which one to loosen.
- Two notes were wrong beside right figures (M1810, M1805).
- **Time:** 6.8 to 30.0 s, median 10.7 s. It is the words the model writes, not the provider and not the length of what it reads: all ten were answered at Doubleword (each cost divides without a rest into its public prices), the provider that took 4.8 s at the median in the trial above, at the same 190 words a second; but 2,043 words were written a question, for 727 of the 42 at the same provider in the third audit. Whether the longer text makes the model think longer is not measured (three questions above: about a quarter more).
- **Cost, US$ 0.0296:** the prompt read 0.0056 (19%; 0.0050 of it two questions that found it not kept, at 33 times the price of a kept word), the answers written 0.0085 (29%), the second tries 0.0155 (52%). The last is the program's estimate, as much as the answer taken and US$ 0.001 at least: nobody tells what a call given up is billed, and OpenRouter's documentation says a call that is not streamed is billed whole. The 2,033 words of the context are about 1% of the whole.
- The second try was the one taken in 4 of the 10; all ten took more than 6 s, so the older limit would have asked them twice as well.

## A hundred of the thousand by chance, 30 December 2026 (`hundred.mjs`, params `"set": "hundred"`; `parts.mjs`, `"set": "parts"`)

Before stage 1 of the calculator of parts goes to the beta (EXEC UD1087): the rules of the branch, DeepSeek V4.1 Flash 1214 High, every answer read by hand with its figures worked out on the market files of 23 December.

| | |
|---|---|
| Answered | 61: 29 screens, 9 tests, 9 of one stock, 8 tables, 5 by the calculator, 1 meaning |
| "Cannot" | 37: about 20 of what EDGE has not, about 17 of what stage 2 is for (every stock, sectors, brokers through time) |
| Unread | 2, both cut off (ERRORS M1812) |
| Read otherwise than asked | 3 (ERRORS M1811) |
| The 11 that were cut off, asked again after M1812 | one still cut off (both calls thought to their limits), ten not; two that were "cannot" have an answer, the two unread are "cannot"; the middle wait 35 s before, 23 s after |
| The trial's own limits | it holds no figures, so weekly candles are refused here and taken by the service; what the service would try on the figures and ask back is not tried |
| Time and cost | the middle one 13.3 s, 9 of 10 within 24 s; US$ 0.11 together; all of them at one provider (Together), 2,379 words written the middle one |

`parts.mjs` holds the two questions the user showed unanswered (M1806, M1808), the sequence (M1809) and two of the mockups: five of five right. Of the thousand few are of a figure through time, so the calculator took five of the hundred.

`taken-off.mjs` (params `"set": "taken-off"`; 30 December 2026, DeepSeek V4.1 Flash 1214 Low, under US$ 0.01): what goes on from an answer by what stands in it, the user's own conversations (ERRORS M1813, M1815). Four of five read as meant with one call, 2.0 to 4.8 s. The fifth, an average price
added to a ranking, was written rightly and refused here alone, for the trial holds no figures to rank by; `tests/figures.test.ts` holds that road.

`top-brokers.mjs` (`"set": "top-brokers"`; the same day and model, under US$ 0.01): the brokers of each stock by name (ERRORS M1816). The user's own words, sellers of the banks over a month, and the brokers of a sector added up (another table) were read as meant; "this week" was "cannot" and is fixed (ERRORS M1818).

`free.mjs` (`"set": "free"`; 30 December 2026, DeepSeek V4.1 Flash 1017 Low, five questions, US$ 0.005 together): the one table and what an answer is changed into (EXEC UD1092). The user's own follow-up that had found no answer (ERRORS M1821), a table of banks, two columns more of it, and the sectors that rise while IHSG falls were read as meant, four of the five questions with one call, in 4 to 26 s; the sectors were cut off once and
took 33 s. "Asing lewat broker mana yang paling sering beli BBCA" was read as how much, not how often: put right by the program (ERRORS M1823).


`own.mjs` (`"set": "own"`; 31 December 2026, DeepSeek V4.1 Flash 1214 High, US$ 0.02 for four): the Terminal's own indicators of a share in the words of a trader (EXEC UD1105). The first round found the ranking beside its own event (ERRORS M1855); asked again it ranks alone, and "breakoutnya gagal minggu ini tapi RSI masih di atas 50" is read right. The fifth is over the days of one stock and needs the service: this trial has no calculator.

`sql.mjs` (`"set": "sql"`; 31 December 2026, DeepSeek V4.1 Flash 1214 High, five questions, US$ 0.0098 together, 10 to 22 s): questions shaped like a query (EXEC UD1106). Kinds of one's own, two counts side by side, two groupings, and brackets inside brackets were read right with one call each; a limit on the average of a sector was written as a condition of the stocks, and the limit on how many stocks was lost (ERRORS M1861, fixed after it; not asked again here).

`brokers.mjs` (`"set": "brokers"`; 31 December 2026, DeepSeek V4.1 Flash 1214, Doubleword alone, five questions, US$ 0.010 together): why a question for institutional brokers took half a minute (ERRORS M1889). High with the rules as they were: right, 6,947 tokens, 30 s. High with the form of the
answer told before the question: three of three right at once, 6,201, 2,749 and 6,634 tokens (24, 11, 24 s): the form does not shorten its thought. Low with the form: "cannot", missing "data broker asing", as point 5 of the rules had it; then right, 17 s together. The rule was put right after that; on the beta five questions were then right at once, in 6 to 32 s at 135 to 177 tokens a second.
