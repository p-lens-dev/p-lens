/** What the owner of a book notes of a parlor is called on screen: one's own, said so that nobody is told to look for it on their own device. */
export const PARLOR_NOTE = "自分用メモ"

/** The dialog's title, for a parlor as it is shown. */
export const parlorNoteTitle = (shownName: string): string => `${shownName}の${PARLOR_NOTE}`

/** What may be noted, said in the empty field. */
export const PARLOR_NOTE_HINT = "暗証番号、有効期限、再プレイの上限など"

/** Who sees a note, and where else it goes. */
export const PARLOR_NOTE_REACH = "画面に出るのは、この帳簿の持ち主だけです。バックアップや、共有した相手に渡るファイルには含まれます。"

export const PARLOR_NOTE_NOT_SAVED = "自分用メモを保存できませんでした"
