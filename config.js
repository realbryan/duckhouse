// Where the site reads its data from.
// The site reads the "Logs of Games" tab of the Duck House sheet, live, every time someone opens it.
// For this to work the tab must be published: in Google Sheets, File > Share > Publish to web,
// choose "Logs of Games" and "Comma-separated values (.csv)", then Publish.
window.DUCK_CONFIG = {
  // Optional: paste the link Google gives you when you publish (ends in output=csv).
  // Leave empty to use the sheet id below, which works once the tab is published.
  publishedCsvUrl: "https://docs.google.com/spreadsheets/d/e/2PACX-1vRIESkKZPoIUK1UjrAmJpBqKyAROzoHKPGvX9l94gB8fCHKQ1QRoWSVLc4MvhrsheAgd6zlQoTA5_6E/pub?gid=0&single=true&output=csv",
  // Same link with the look-alike letters (capital I / lowercase l) swapped, in case one was misread.
  altPublishedCsvUrls: [
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vRIESkKZPolUK1UjrAmJpBqKyAROzoHKPGvX9l94gB8fCHKQ1QRoWSVLc4MvhrsheAgd6zlQoTA5_6E/pub?gid=0&single=true&output=csv",
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vRIESkKZPoIUK1UjrAmJpBqKyAROzoHKPGvX9I94gB8fCHKQ1QRoWSVLc4MvhrsheAgd6zlQoTA5_6E/pub?gid=0&single=true&output=csv",
    "https://docs.google.com/spreadsheets/d/e/2PACX-1vRIESkKZPolUK1UjrAmJpBqKyAROzoHKPGvX9I94gB8fCHKQ1QRoWSVLc4MvhrsheAgd6zlQoTA5_6E/pub?gid=0&single=true&output=csv",
  ],
  sheetId: "1i78UkU84-NU_Fj9QxfAeljAwUmxNG4fokhnKXY_JSGw",
  gid: "0", // the "Logs of Games" tab
  refreshSeconds: 120, // re-check the sheet this often while the page is open
};
