import type { IsoDate, IsoMonth } from "../../../core/calendar/calendar"
import { UNPLAYED_GROWS_BETWEEN, type ClockTime, type Growth } from "../../../core/pasture/pasture"
import { formatDay, formatDayOfYear } from "../../wording/dates"
import { formatCount } from "../../wording/numbers"
import type { WeekStart } from "../../theme/week-start"

/** What the pasture is called in a book's list of views. */
export const PASTURE = "非稼働グラフ"

/**
 * What the pasture asks when it is opened with days since it was last seen on
 * this device, naming that day with its weekday, since the grid marks only
 * months and weekdays, or since the book began where it was never seen here;
 * the days asked of are framed. The day is apart, for the view to set it off.
 */
export const askWalkAways = (seen: IsoDate | undefined): { readonly before: string; readonly day: string | undefined; readonly after: string } => ({
  before: seen === undefined ? "これまで" : "前回",
  day: seen === undefined ? undefined : formatDayOfYear(seen),
  after: `${seen === undefined ? "" : "の閲覧から今日まで"}で、打ちたい気持ちが強かったけど踏みとどまれた日があれば、長押ししてください。枠の日がそうです。`,
})

/** What the choice of the days shown is called. */
export const SPAN = "期間"

/** A person's mood on a day, as it is asked beside the day: a word left vague on purpose (`Mood`). */
export const MOOD = "気分"

/** What the ends of the five steps mean, said beside them. */
export const MOOD_ENDS = { low: "低", high: "高" } as const

/** A step as it is read out: `気分 3（5段階）`. */
export const moodLabel = (step: number): string => `${MOOD} ${String(step)}（5段階）`

/** A step drawn as how much: so many filled of five, the rest left empty, `●●●○○`. */
export const MOOD_FILLED = "●"

export const MOOD_EMPTY = "○"

/** Where no step was said: never five empty marks, which would read as a step said. */
export const NO_MOOD = "--"

/** How a step is taken back. */
export const MOOD_TAKE_BACK = "選んだ数字をもう一度押すと取り消せます。"

export const MOOD_NOT_SAVED = "気分を保存できませんでした"

/** The buttons over the pasture that lay it out as a list of the days said of, and back as a grid. */
export const SHOW_LIST = "リスト表示"

export const SHOW_GRID = "グラフ表示"

/** Said where a book says nothing of any day yet. */
export const NO_SAID_DAYS = "記録した日はまだありません。"

/** A note as the list shows it, its lines run together into one, blanks between them closed up; nothing where there is no note. */
export const noteOnOneLine = (note: string | undefined): string => (note ?? "").split("\n").map((line) => line.trim()).filter((line) => line !== "").join(" ")

/** What a day's note is called on screen. */
export const WALK_AWAY_NOTE = "メモ"

/** Said in the empty field: a note is there if wanted, never asked for. */
export const WALK_AWAY_NOTE_HINT = "残したいことがあれば"

/** Said where a day has no note and the person may only read the book. */
export const NO_WALK_AWAY_NOTE = "メモはありません。"

export const WALK_AWAY_NOTE_NOT_SAVED = "メモを保存できませんでした"

/** A day opened beside the pasture, as its panel is headed: `2026年12月9日(火)`. */
export const pastureDayTitle = (day: IsoDate): string => formatDay(day)

/** What the days shown are called where they are a year back from today. */
export const LAST_YEAR = "直近1年"

/** What the days shown are called where they are every day since the book began. */
export const SO_FAR = "これまで"

/** A calendar year among the days that can be shown. */
export const yearText = (year: number): string => `${year}年`

/** A time of day as it is said: `21時20分`, or `22時` on the hour. */
const clockTimeText = (time: ClockTime): string => `${time.hour}時${time.minute === 0 ? "" : `${time.minute}分`}`

const GROWTH_WORDS: Readonly<Record<Growth, string>> = {
  unplayed: "打たなかった日",
  "walked-away": "踏みとどまった日",
  "played-and-walked-away": "深追いせずにやめた日",
  played: "打った日",
  bare: "帳簿を作る前",
  growing: "育ち中",
}

/** What each growth is called, read out on its day and, all but one, in the legend: bare ground is before the book where the pasture begins with it, and before the start date where the person chose one. */
export const growthWord = (growth: Growth, beganChosen: boolean): string => (growth === "bare" && beganChosen ? "開始日より前" : GROWTH_WORDS[growth])

/** What each growth is called in the legend, where a day walked away on is counted among the days not played said before it: うち踏みとどまった日. */
export const legendWord = (growth: Growth, beganChosen: boolean): string => `${growth === "walked-away" ? "うち" : ""}${growthWord(growth, beganChosen)}`

/** When a day not played grows, said under the pasture: about its likeliest time, and no more exactly, since each day grows at its own minute. */
export const GROWS_AT_TEXT = `打たなかった日の草は、毎日${clockTimeText(UNPLAYED_GROWS_BETWEEN.likeliest)}ごろに生えます。`

/** How much a pasture has grown: the days it grew anything other than a play or bare ground, said as news rather than a score, and as a start where nothing has grown yet. */
export const grownText = (days: number): string => (days === 0 ? "これから草が育ちます。" : `${formatCount(days)}日の草が育ちました。`)

/** A count of days beside its growth in the legend. */
export const daysText = (days: number): string => `${formatCount(days)}日`

/** `2026-10` as `10月`, over the week the month begins in. */
export const monthMarkText = (month: IsoMonth): string => `${Number(month.slice(5, 7))}月`

/** A day as it is read out, with what grew on it: `2026年12月9日 打たなかった日`. */
export const tuftLabel = (day: IsoDate, growth: Growth, beganChosen: boolean): string => `${Number(day.slice(0, 4))}年${Number(day.slice(5, 7))}月${Number(day.slice(8, 10))}日 ${growthWord(growth, beganChosen)}`

/** How many days are left until a start date yet to come, said plainly under the pasture's heading. */
export const untilBegunText = (days: number): string => `開始日まであと${formatCount(days)}日です。`

/** What the pasture's view says where it is hidden on this device, and the button that shows it again. */
export const HIDDEN_TEXT = "非稼働グラフは非表示になっています。"

export const SHOW = "非稼働グラフを表示する"

export const HIDE = "非稼働グラフを非表示にする"

/** What the switch in settings is for. */
export const SHOWN_NOTE = "帳簿のビューの一覧に、非稼働グラフを出すかどうかを選びます。"

/** The day every pasture on the device begins on, as the person chooses it, what it means, and the button that takes it away. */
export const BEGAN_LABEL = "非稼働グラフの開始日"

export const BEGAN_NOTE = "この日から草が育ちます。"

export const CLEAR_BEGAN = "開始日を消す"

/** Said under each of the pasture's settings. */
export const DEVICE_ONLY = "この端末だけの設定です。"

/** The days of a week named at the side of the rows, as GitHub does: every other day, from the second. */
export const weekdayMarks = (start: WeekStart): readonly string[] => (start === "monday" ? ["", "火", "", "木", "", "土", ""] : ["", "月", "", "水", "", "金", ""])
