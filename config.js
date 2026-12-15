// Where the site reads its data from.
// The site reads the "Logs of Games" tab of the Duck House sheet, live, every time someone opens it.
// For this to work the tab must be published: in Google Sheets, File > Share > Publish to web,
// choose "Logs of Games" and "Comma-separated values (.csv)", then Publish.
window.DUCK_CONFIG = {
  // Optional: paste the link Google gives you when you publish (ends in output=csv).
  // Leave empty to use the sheet id below, which works once the tab is published.
  publishedCsvUrl: "",
  sheetId: "1i78UkU84-NU_Fj9QxfAeljAwUmxNG4fokhnKXY_JSGw",
  gid: "0", // the "Logs of Games" tab
  refreshSeconds: 120, // re-check the sheet this often while the page is open
};
