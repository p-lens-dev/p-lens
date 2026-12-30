import type { CloudDrive } from "../port/handover"

/** What a browser says of the device it is on. */
export interface SaysOfDevice {
  readonly userAgent: string
  readonly maxTouchPoints: number
}

/** The drive a device's own screen of where to keep a file reaches: iCloud Drive on an iPhone or an iPad, whose browsers alone say whether they are `standalone` and which may call itself a Mac; Google Drive on Android; none to be named anywhere else. */
export const cloudDriveOf = (device: SaysOfDevice): CloudDrive | undefined => {
  if ("standalone" in device && device.maxTouchPoints > 0) return "icloud"
  return /\bAndroid\b/.test(device.userAgent) ? "google" : undefined
}
