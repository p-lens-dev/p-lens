import { rankOf, type Stance } from "../core/stance"

/** The stances a sample book may be made in, by name. */
const STANCE_NAMES: Readonly<Record<Stance, string>> = {
  pro: "プロ打ち",
  "semi-pro": "セミプロ打ち",
  border: "ボーダー打ち",
  enjoy: "エンジョイ打ち",
  fodder: "養分打ち",
}

/** A stance by name and rank, as the menu offers it and このアプリの仕様 lists it: プロ打ち(S). */
export const stanceLabelOf = (stance: Stance): string => `${STANCE_NAMES[stance]}(${rankOf(stance)})`

const WHOLE_DAYS = "10時から18〜21時まで、1日8〜11時間打ちます"

const SAVINGS_KEPT = "貯玉を使い、ときどき交換払出します"

/** How a stance plays, as a person is told before making a book in it: the hours, the machines of each game it sits at, how it judges them, what it does with savings, and honestly how the made-up result leans. */
interface StanceTerms {
  readonly hours: string
  readonly pachinko: string
  readonly pachislot: string
  readonly judging: string
  readonly savings: string
  readonly leaning: string
}

const STANCE_TERMS: Readonly<Record<Stance, StanceTerms>> = {
  pro: {
    hours: WHOLE_DAYS,
    pachinko: "パチンコは、ボーダー18回の台なら主に21〜24回まわる台に座ります",
    pachislot: "スロットは主に設定5〜6の台に座ります",
    judging: "前もって調べ、朝の抽選で取れた台を打ち切ります。思ったより悪い台だけ、5,000円〜1万円打ってから見切ります",
    savings: SAVINGS_KEPT,
    leaning: "抽選で作った架空の収支で、実際より勝ちやすい条件です",
  },
  "semi-pro": {
    hours: WHOLE_DAYS,
    pachinko: "パチンコは、ボーダー18回の台なら主に19〜22回まわる台に座ります",
    pachislot: "スロットは主に設定4、ときどき設定5・6の台に座ります",
    judging: "週に3日ほど打ち、座った台は打ち切ります。期待値がかなり低い台だけ、5,000円〜1万円打ってから見切ります",
    savings: SAVINGS_KEPT,
    leaning: "抽選で作った架空の収支で、理論上勝ちやすい条件です",
  },
  border: {
    hours: WHOLE_DAYS,
    pachinko: "パチンコは、ボーダー18回の台なら16〜19回まわる台に座ります",
    pachislot: "スロットは主に設定4、ときどき設定1〜3の台に座ります",
    judging: "回転率や設定を気にせず打ちます",
    savings: SAVINGS_KEPT,
    leaning: "抽選で作った架空の収支で、理論上、パチンコは勝ちやすく、スロットはほぼ五分の条件です",
  },
  enjoy: {
    hours: "週に1〜2日、平日は仕事帰りに2〜4時間、土日は昼から夕方まで打ちます",
    pachinko: "パチンコは、ボーダー18回の台なら13〜17回まわる台に座ります",
    pachislot: "スロットは主に設定1〜3の台に座ります",
    judging: "1万〜3万円使っても当たらなければ帰り、3,000発（スロットは600枚）を超えて当たったらすぐ帰ります",
    savings: "貯玉はせず、出玉はその日のうちに交換払出します",
    leaning: "抽選で作った架空の収支で、理論上負けやすい条件です",
  },
  fodder: {
    hours: "平日は仕事帰りに2〜5時間、土日は10時から18〜21時まで打ちます",
    pachinko: "パチンコは、ボーダー18回の台なら主に12〜16回まわる台に座ります",
    pachislot: "スロットは主に設定1〜2の台に座ります",
    judging: "回転率や設定を気にせず、7と8のつく日と給料日のあとはよく打ちます",
    savings: SAVINGS_KEPT,
    leaning: "抽選で作った架空の収支で、理論上負けやすい条件です",
  },
}

/** How a sample book of a stance is made, as a person is told before making one: honestly, that its plays are made up, and which way they lean. */
export const sampleTermsOf = (stance: Stance): readonly string[] => {
  const terms = STANCE_TERMS[stance]
  return ["その日に出ている新しい機種を中心に打ちます", terms.hours, terms.pachinko, terms.pachislot, terms.judging, terms.savings, terms.leaning]
}
