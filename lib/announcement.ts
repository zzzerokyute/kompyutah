export const ANNOUNCEMENT_STORAGE_KEY = "kompyutah.announcement.no-airdrop"

export const ANNOUNCEMENT_DISMISS_ATTR = "data-kompyutah-announce"

/** Runs before the marketing shell paints so a dismissed bar does not flash. */
export const announcementBootScript = `try{if(localStorage.getItem(${JSON.stringify(ANNOUNCEMENT_STORAGE_KEY)})==="1")document.documentElement.setAttribute(${JSON.stringify(ANNOUNCEMENT_DISMISS_ATTR)},"off")}catch(e){}`
