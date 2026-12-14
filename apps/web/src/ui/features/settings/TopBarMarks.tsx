import { For, type JSX } from "solid-js"

import { useApp } from "../../context"
import { BackupIcon, CloudOffIcon, CollisionIcon, KeptOnDeviceIcon, MaskIcon, NewVersionIcon, QuestionIcon, RefreshIcon, StoppedIcon } from "../../primitives/icons"
import { backupButtonText, noteText } from "../../wording/backup"
import { MUMMER_HEADING, PLAIN_LABEL } from "../../wording/mummer"
import { SYNC_NOW, troubleText } from "../../wording/sync"
import { OFFLINE_READY, UPDATE_READY } from "../../wording/update"

/** One mark of the top bar: as it looks there, its name, when it is there, and what a press does. */
interface Mark {
  readonly look: () => JSX.Element
  readonly paint: string
  readonly name: string
  readonly when: string
  readonly pressed: string
}

const RED = "bg-negative text-accent-contrast"
const QUIET = "text-text-muted"

const LEFT: readonly Mark[] = [
  { look: MaskIcon, paint: "text-negative", name: MUMMER_HEADING, when: "配信モードの間、左上に出ます。", pressed: "設定の「配信モード」を開きます。" },
  { look: () => <span class="text-[0.625rem] opacity-60">{PLAIN_LABEL}</span>, paint: QUIET, name: PLAIN_LABEL, when: "その営業日に配信モードを切ったあと、左上に薄く出ます。", pressed: "配信モードになります。" },
]

const SYNC: readonly Mark[] = [
  { look: CollisionIcon, paint: RED, name: troubleText("conflict"), when: "同じ箇所がほかの端末と別々に書き換えられ、残すほうを選ぶまで出ます。", pressed: "「端末の同期」か「帳簿の共有」の、選ぶところを開きます。" },
  { look: StoppedIcon, paint: RED, name: troubleText("stopped"), when: "途中の変更が届いていないか、同期が止まっている間、出ます。", pressed: "「端末の同期」か「帳簿の共有」を開きます。理由が書いてあります。" },
]

/** The backup's mark as the top bar draws it: in the text's own colour, with the red dot it wears while a book wants backing up. */
const BackupMark = (props: { readonly dotted: boolean }): JSX.Element => (
  <span class="relative">
    <BackupIcon />
    {props.dotted ? <span aria-hidden="true" class="absolute -right-0.5 -top-0.5 size-2 rounded-full bg-negative ring-2 ring-surface-2" /> : undefined}
  </span>
)

const BACKUP_PRESSED = "設定の「バックアップ」を開きます。押しただけでは、何も送りません。"

const BACKUP: readonly Mark[] = [
  { look: () => <BackupMark dotted={false} />, paint: "text-text-primary", name: backupButtonText(undefined), when: "いつも出ています。", pressed: BACKUP_PRESSED },
  {
    look: () => <BackupMark dotted />,
    paint: "text-text-primary",
    name: `${noteText("never")}・${noteText("changed")}`,
    when: "一度もバックアップしていない帳簿か、バックアップしたあとに変わった帳簿があると、赤い点が付きます。幅の広い画面では、そのどちらかを横に言葉でも出します。",
    pressed: BACKUP_PRESSED,
  },
]

const VERSION: readonly Mark[] = [
  { look: NewVersionIcon, paint: "bg-accent text-accent-contrast", name: UPDATE_READY, when: "アプリの新しい版の準備ができると出ます。", pressed: "新しい版に切り替わり、アプリが開き直されます。" },
  { look: KeptOnDeviceIcon, paint: QUIET, name: OFFLINE_READY, when: "アプリが端末に保存され、オフラインでも使えるようになると出ます。", pressed: "閉じます。" },
]

const SYNCING: readonly Mark[] = [
  { look: RefreshIcon, paint: QUIET, name: SYNC_NOW, when: "「端末の同期」か「帳簿の共有」を使っている端末にだけ出ます。", pressed: "つなぎ直して、書いたものを送り、届いているものを読みます。押さなくても、同期は自動でしています。店舗・機種カタログの更新はしません。" },
]

const OFFLINE: readonly Mark[] = [
  { look: CloudOffIcon, paint: QUIET, name: "オフライン", when: "電波がない間、出ます。アプリはそのまま使えます。", pressed: "同期している端末では、つながるかどうか試します。" },
]

const ABOUT: readonly Mark[] = [{ look: QuestionIcon, paint: QUIET, name: "このアプリについて", when: "いつも出ています。", pressed: "アプリの説明や、このページへのリンクが開きます。" }]

/** The marks of the top bar, left to right, each as it looks in a narrow window, with what it stands for and what a press does: those this build can show. */
export function TopBarMarks(): JSX.Element {
  const app = useApp()
  const marks = (): readonly Mark[] => [...LEFT, ...(app.crossing === undefined ? [] : SYNC), ...BACKUP, ...VERSION, ...(app.crossing === undefined ? [] : SYNCING), ...OFFLINE, ...ABOUT]
  return (
    <>
      <p>画面の上のバーに出るアイコンです。幅の広い画面では、アイコンの代わりに言葉で出るものがあります。</p>
      <ul class="flex flex-col gap-3">
        <For each={marks()}>
          {(mark) => (
            <li class="flex items-start gap-3">
              <span class={`flex h-7 min-w-7 shrink-0 items-center justify-center rounded [&_svg]:size-5 ${mark.paint}`}>{mark.look()}</span>
              <div class="flex min-w-0 flex-col">
                <span class="font-semibold text-text-primary">{mark.name}</span>
                <span>{mark.when}</span>
                <span>
                  <span class="text-text-muted">押すと: </span>
                  {mark.pressed}
                </span>
              </div>
            </li>
          )}
        </For>
      </ul>
    </>
  )
}
