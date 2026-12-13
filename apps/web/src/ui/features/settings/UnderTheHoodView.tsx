import type { JSX } from "solid-js"
import { MainContent } from "solid-gathering-shell"

import { SampleBookGuide } from "../../../sample-book"

import type { Place } from "../../navigation/place"
import { UNDER_THE_HOOD_TITLE } from "../../wording/under-the-hood"
import * as PachinkoViews from "../pachinko"
import { ViewHeader } from "../shell/ViewHeader"
import { TopBarMarks } from "./TopBarMarks"

/** One thing the screens do not show, folded under a heading that says it in a line, opened by whoever wants the rest. */
function Fold(props: { readonly title: string; readonly children: JSX.Element }): JSX.Element {
  return (
    <details class="group border-b border-border py-2">
      <summary class="cursor-pointer list-none py-1 text-sm font-semibold text-text-primary marker:hidden hover:text-accent">
        <span class="mr-1.5 inline-block text-text-muted transition-transform group-open:rotate-90">›</span>
        {props.title}
      </summary>
      <div class="flex flex-col gap-2 pb-2 pl-4 pt-1 text-sm leading-relaxed text-text-secondary">{props.children}</div>
    </details>
  )
}

/**
 * このアプリの仕様: what cannot be seen from the screens alone, each folded under a
 * heading that says it in a line — what the colours of the buttons say,
 * what the top bar's marks stand for and what a press of each does,
 * that cash never rises, how a book is kept as hledger's text with savings
 * as each parlor's currency and shared and consolidated, when a day turns, how a reading's outlay is
 * counted, how a spin performance and a border are, how far a measured
 * spin performance may stand from the cabinet's own, how a stretch
 * across a jackpot is measured where its hand was not counted, what the marks beside
 * pachinko's live spin performance stand for, which formula opens first,
 * how many jackpots a bonus is, how a pachislot play's medals in hand are
 * likely reckoned at 収支を記帳, what stays out of 収支, how 推定期待値
 * answers, how a sample book is made, and when a backup is made. Never how to use the app, which its
 * own site says, nor anything of the catalog, which its users make.
 */
export function UnderTheHoodView(props: { readonly place: Place }): JSX.Element {
  return (
    <MainContent header={<ViewHeader place={props.place} title={UNDER_THE_HOOD_TITLE} />}>
      <div class="max-w-3xl">
        <div class="flex flex-col p-4">
          <Fold title="ボタンの色と機能の深さ">
            <p>
              <span class="font-semibold text-amateur">青</span>のボタンだけで、ひととおり使えるように作っています。もっと深く見たい人は
              <span class="font-semibold text-semipro-ink">緑</span>、さらに深く潜りたい人は<span class="font-semibold text-nerdpro-ink">紫</span>
              へ。パチンコの保留の期待度と同じように、色が変わるほど深くなります。
            </p>
          </Fold>
          <Fold title="上のバーに出るアイコン（押すとどうなるか）">
            <TopBarMarks />
          </Fold>
          <Fold title="勝ち分の記録（現金は増加しない）">
            <p>勝った分は、現金ではなく景品（特殊景品・端玉景品等）として帳簿に残ります。玉やメダルを景品に替えるときに出る端数は、換算調整勘定で合わせます。</p>
            <p>記録するのは、現金で玉やメダルを借りてから景品に交換するまでです。景品を受け取ったあとのことは記録しません。</p>
          </Fold>
          <Fold title="帳簿の形式（hledger のテキスト）">
            <p>帳簿は会計ソフト hledger のテキスト形式で、この端末に保存されます。貯玉は店ごとの通貨として、交換率と一緒に記録します。</p>
            <p>帳簿は仲間うちで共有でき、複数の帳簿をまとめた連結会計も見られます。</p>
          </Fold>
          <Fold title="日付の区切り（標準は午前5時）">
            <p>稼働の日付は営業日で数えます。0時から5時までの稼働は、前の日の分になります。切り替わる時刻は、設定の「日付の区切り」で変えられます。</p>
          </Fold>
          <Fold title="投資の計上時点">
            <p>パチンコライブ計測で、ある行に書いた投資や貯玉引出は、「前の行からその行までに打ち切った分」として回転率を測ります。</p>
            <p>座ってすぐ、0回転の行に書いた分は、計測の起点になります。</p>
          </Fold>
          <Fold title="回転率とボーダーの算出基準">
            <p>回転率は、払った1,000円で借りられる玉あたりの回転数です。貯玉や持ち玉で打った分も、貸玉に直して数えます。貸玉が割高な島（1,000円で232玉など）では、ボーダーが上がるのではなく、回転率が下がる形で表れます。</p>
            <p>パチンコライブ計測の実質ボーダーは、打った玉の値段で決まります。現金で借りた玉は借りた値段、貯玉や持ち玉は交換の値段で数えるので、それらで打つほど下がり、持ち玉だけなら交換率に関係なく等価のボーダーになります。</p>
            <p>推定期待値のボーダーは、推定した持ち玉比率で同じように計算します。機種情報などに出るほかのボーダーは、すべて現金で打ったときのものです。</p>
            <p>電サポ中に増えた・減った玉は、回転率には入れず、実質ボーダーにだけ表れます。実質ボーダーは算出条件の「電サポ中の増減」のとおり、電サポ1回転ごとに玉が増減するものとして計算し、パチンコライブ計測の「電サポ増減」に玉数を入れた稼働は、その玉数で計算します（0と入れれば増減なし）。</p>
            <p>「電サポ増減」を空欄のまま通常に戻った確変・時短は、それをはさむ区間の回転率を測りません。通常に戻ってから持ち玉を数えたところ（または持ち玉がなくなって玉を借りたところ）から測り直します。大当りの記録で持ち玉（当たった時点の数で、出玉は含めない）を入れておくと、その大当りまでの回転率も測れます。</p>
            <p>ボーナスの後のCZなど、ヘソで打つ回転は、時短として入力してかまいません。算出条件が「初当り1回あたり平均何回ヘソで打つか」を持っているので、通常時の大当りのたびにその回数を、期待値の計算でだけ通常時と同じく玉を使う回転として数えます。回転率には入れず、画面の通常回転の数も変わりません。</p>
          </Fold>
          <Fold title="回転率のブレ（理論上の幅）">
            <PachinkoViews.SpinSpreadGuide />
          </Fold>
          <Fold title="大当りをはさむ区間の回転率">
            <p>パチンコライブ計測で、通常時の大当りの持ち玉を空欄にすると、大当りの行の回転率は「--」のままにします。次に持ち玉がわかった行（持ち玉を入れた行か、玉がなくなって玉を借りた行）に、大当りの前と後の通常回転をまとめた回転率を「初当り行と2区間通算」と添えて出します。</p>
            <p>当たったときに残っていた玉は、大当りの後に出玉と一緒に打たれるので、全体の回転率は持ち玉が空欄でも変わりません。大当りの持ち玉（当たった時点の数で、出玉は含めない）を入れると、大当りまでとその後の2つに分かれて出ます。</p>
            <p>あいだに確変・時短をはさむときは、通常に戻るときに電サポ増減（増減がなければ0）を入れておくと、はさんだ確変・時短を除いた2区間通算で出します。持ち玉も入れておけば、通常に戻った行で出ます。電サポ増減を空欄のまま通常に戻ると、まとめた回転率は出さず、大当りまでの分は測りません。</p>
          </Fold>
          <Fold title="回転率の記号と時給の目安">
            <p>パチンコライブ計測の回転率の横の記号は、1回転あたりの期待値を、どの機種でも1時間200回転として時給に直したものです。記号ごとの時給はこうなります。</p>
            <PachinkoViews.StandingMarksLegend />
            <p class="text-xs text-text-muted">上の4つは、100回転以上測って、期待時給のぶれ（標準偏差）が約1,070円以内に収まったうえで、打った時間で順に出ます。回転率の低い台ほど、ぶれが収まるまでに多く回します。赤い星は30分、金の星は60分、金の六芒星は90分、王冠は120分からで、それまではその時点で出せるいちばん上の記号で止まります。期待値（1回転）の横の i にある期待時給は、算出条件に1時間の回転数があればそれを使います。</p>
          </Fold>
          <Fold title="仕事量と期待時給（パチンコライブ計測）">
            <p>期待値（1回転）は、ここまでに測った回転率での回転単価です。横の i の期待時給は、それに算出条件の1時間の回転数（時速）を掛けたものです。</p>
            <p>期待値（ここまで）の横の i の仕事量は、今から21:00まで打ち続けたときの期待値です。閉店時刻は地域で違うので、どの店でも21:00までとします。ここまでの期待値に、これから打つ回転数と今の回転単価を掛けたものを足します。</p>
            <p>これから打つ回転数は、今から21:00までを、2時間ごとに10分休む（110分打って10分休む）として打つ時間を出し、時速を掛けたものです。21:00を過ぎていれば、ここまでの期待値と同じです。</p>
            <p>範囲は、回転率の横の i にある回転率の範囲の両端で、これから打つ分の回転単価を計算し直したものです。確率はその回転率の範囲と同じです。ここまで打った分は、回転率がどうであれ期待値は変わらないので、範囲に入れません。</p>
            <p>時速は算出条件の1時間の回転数です。算出条件にないときは、回転率の記号と同じく1時間200回転とします。</p>
          </Fold>
          <Fold title="算出条件の自動選択の順位">
            <p>機種を選ぶと、帳簿のお気に入りの算出条件があればそれが開きます。なければ、点数のいちばん高いものが開きます。</p>
            <p>点数は、作り方（計算エンジンで解いたもの16点、シミュレーションで推定したもの3点、手入力0点）に、検証OK・検証NGが1人あたり±10点、イチオシ・非推奨が1人あたり±2点、使われた回数が1回あたり0.01点（最大で約16点）を足したものです。同じ点数なら、期待値の辛いほう、古いほうが先です。</p>
          </Fold>
          <Fold title="ボーナスと大当り回数の対応">
            <p>「3000発（1500発×2回）」のように、1つのボーナスが大当り何回分かは機種ごとに決まっていて、大当りはデータカウンタと同じく1回ずつ数えます。</p>
            <p>ホールのデータカウンタが、どのボーナスも1回と数える台では、台の画面の「どのボーナスも1回でカウント」をオンにすると、そちらに合わせられます。</p>
            <p>パチンコライブ計測の大当りは「8 / 11」のように、左に記録した大当り回数、右に今データカウンタに出ているはずの回数（着席時の大当り回数に、記録した回数を足したもの）を出します。着席時の大当り回数を入れていなければ、左だけです。</p>
          </Fold>
          <Fold title="スロットの持ちメダルの目安（記帳時）">
            <p>スロットの稼働を記帳するとき、最後の記録で持ちメダルを数えていなければ、持ちメダル欄に目安を入れておきます。数えたら直してください。</p>
            <p>目安は、最後に数えた持ちメダル（なければ開始時の持ちメダル）に、そこから借りたメダルと貯メダルの引出を足し、その後のゲームの増減を足したものです。</p>
            <p>ボーナス機は、ボーナス1回あたりの純増と、残りのゲームの増減（設定1の機械割から割り出したもの）で数えます。AT機は、ATの獲得枚数（入れていなければ平均獲得枚数）と、通常時のベースで数えます。</p>
          </Fold>
          <Fold title="失効・交換率変動の扱い（収支に含めない）">
            <p>貯玉の失効や、店の交換率が変わって貯玉の値打ちが増えたり減ったりした分は、「その他損益」として別に出します。稼働の収支には入れません。</p>
          </Fold>
          <Fold title="推定期待値の再現性">
            <p>同じ稼働は、何度推定しても同じ結果になります。押し直して引き直すことはできません。</p>
            <p>めったにない展開の稼働は、期待値の代わりに「約○回に1回」の珍しさで出ます。手がかりが少なすぎる稼働は、推定できないと出ます。</p>
          </Fold>
          <Fold title="操作履歴の軽量化（90日より前）">
            <p>帳簿の操作履歴（logs/activity.jsonl）は、ずっと残します。ただし90日より前の行からは、そのときファイルのどこをどう書き換えたかの記録を外して、軽くします。いつ・誰が・何をしたかは残ります。アプリを開いて1分ほどたったころに、書き込める帳簿ごとに1回だけ行います。</p>
            <p>収支の削除は、この記録が残っている90日のあいだ、操作履歴の「取り消す」で元に戻せます。ほかの帳簿へ移した収支は戻せません。</p>
            <p>貯玉・貯メダルの開始残高・残高調整・交換払出・失効も、同じ90日のあいだ「取り消す」で取り消せます。仕訳は帳簿から取り除かれ、取り消したことが操作履歴に残ります。仕訳を直接書き換えていると取り消せません。あとから残高調整をしていると、その調整の増減はそのまま残ります。</p>
            <p>交換率の変更も、同じように取り消せます。前の交換率に戻りますが、交換払出など、記録したときの交換率が仕訳に書かれているものは変わりません。取り消すと交換率の決まっていない日に記録が残るときは、取り消せません。</p>
            <p>アプリは、どのファイルも自動では消しません。仕訳・計測履歴・お気に入りなども、ずっと残ります。</p>
          </Fold>
          <Fold title="サンプル帳簿の作られ方">
            <SampleBookGuide />
          </Fold>
          <Fold title="バックアップの実行条件（手動のみ）">
            <p>バックアップは、ボタンを押したときにだけ作ります。アプリが自分からバックアップ先に送ったり、問い合わせたりすることはありません。共有している帳簿の同期は、これとは別です。</p>
          </Fold>
        </div>
      </div>
    </MainContent>
  )
}
