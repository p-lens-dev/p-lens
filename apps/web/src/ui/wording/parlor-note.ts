/** What a book notes of a parlor is called on screen. */
export const PARLOR_NOTE = "店舗メモ"

/** The dialog's title, for a parlor as it is shown. */
export const parlorNoteTitle = (shownName: string): string => `${PARLOR_NOTE}（${shownName}）`

/** What may be noted, said in the empty field. */
export const PARLOR_NOTE_HINT = "暗証番号、有効期限、再プレイの上限など"

/** Who reads a note. */
export const PARLOR_NOTE_REACH = "この帳簿を見られる人みんなが読めます。"

export const PARLOR_NOTE_NOT_SAVED = "店舗メモを保存できませんでした"
