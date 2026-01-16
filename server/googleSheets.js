const { google } = require("googleapis");

const KEY_FILE = "./credentials.json";          // đặt cùng thư mục server.js
const SPREADSHEET_ID = "1hXToUTtJ76zjctTjGypZiF04bHJzq3tHMRO1HO50iTQ";   // dán ID bạn copy ở bước 1
const SHEET_NAME = "ability_tests";             // đúng tên tab bạn tạo

async function appendAbilityTestRow(rowValues) {
  const auth = new google.auth.GoogleAuth({
    keyFile: KEY_FILE,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });

  const sheets = google.sheets({ version: "v4", auth });

  await sheets.spreadsheets.values.append({
    spreadsheetId: SPREADSHEET_ID,
    range: `${SHEET_NAME}!A:G`,
    valueInputOption: "USER_ENTERED",
    requestBody: { values: [rowValues] },
  });
}

module.exports = { appendAbilityTestRow };
