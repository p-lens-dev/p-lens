import type { HandoverFailure } from "../../backup/port/handover"

/** Why a file did not reach the person, as they are told. */
export const describeHandoverFailure = (failure: HandoverFailure): string => {
  switch (failure.type) {
    case "handover-cancelled":
      return "書き出しをやめました。"
    case "handover-unwritten":
      return "選んだ保存先に書き込めませんでした。保存先の空き容量と電波を確かめるか、別の保存先を選んでください。"
    case "handover-unavailable":
      return "この端末ではファイルを書き出せません。ブラウザを最新にしてください。"
  }
}
