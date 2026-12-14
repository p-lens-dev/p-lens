import type { DocumentKind } from "../../core/document/document"

const TITLES: Readonly<Record<DocumentKind, string>> = { terms: "利用規約", privacy: "プライバシーポリシー" }

/** What a document is called wherever it is linked to. */
export const documentTitle = (kind: DocumentKind): string => TITLES[kind]

/** What the link to the page of whoever runs the deployment is called: who they are, and how to write to them. */
export const OPERATOR_PAGE = "運営元・お問い合わせ"

/** What the about panel says at its foot of the machines' and parlors' names it shows: that their owners have nothing to do with it, and whose the names are. */
export const NAMES_NOTICE = "各遊技機メーカー、作品の権利者およびホールとは関係ありません。機種名・店舗名などは各社の登録商標等です。"
