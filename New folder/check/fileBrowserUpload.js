const path = require("path");
const { chromium } = require("playwright");

async function uploadFileToFileBrowser(localFilePath) {
  const browser = await chromium.launch({
    headless: true
  });

  const page = await browser.newPage();

  try {
    const baseUrl = process.env.FILE_BROWSER_URL;
    const username = process.env.FILE_BROWSER_USERNAME;
    const password = process.env.FILE_BROWSER_PASSWORD;
    const fileName = path.basename(localFilePath);

    await page.goto(`${baseUrl}/login?redirect=/files/`, {
      waitUntil: "domcontentloaded"
    });

    // login
    await page.locator('input[type="text"]').first().fill(username);
    await page.locator('input[type="password"]').fill(password);

    const loginButton = page.locator(
      'input[type="submit"], input[value="Login"]'
    ).first();

    await loginButton.waitFor({
      state: "visible",
      timeout: 15000
    });

    await loginButton.click();

    await page.waitForURL(/\/files/, { timeout: 15000 });
    console.log("Login successful");

 
    // IMPORTANT PART
    // All_Medicines folder ke andar jaana
   
    console.log("Opening All_Medicines folder...");

    const folderLocator = page.locator('text=All_Medicines').first();

    await folderLocator.waitFor({
      state: "visible",
      timeout: 15000
    });

    await folderLocator.click();

    // folder open hone ka wait
    await page.waitForTimeout(2000);

    console.log("All_Medicines opened");

    // ===============================
    // Upload button
    // ===============================
    console.log("Finding upload button...");

    const uploadButton = page.locator(
      'button[aria-label="Upload"], button:has-text("Upload"), [title="Upload"]'
    ).first();

    await uploadButton.waitFor({
      state: "visible",
      timeout: 15000
    });

    await uploadButton.click();

    console.log("Upload clicked");

    await page.waitForTimeout(1000);

    // ===============================
    // File select
    // ===============================
    const fileInput = page.locator('input[type="file"]').first();

    await fileInput.setInputFiles(localFilePath);

    console.log("File uploaded inside All_Medicines");

    await page.waitForTimeout(4000);

    await browser.close();

    return {
      success: true,
      fileName
    };

  } catch (error) {
    await page.screenshot({
      path: "upload-debug.png",
      fullPage: true
    });

    await browser.close();
    throw error;
  }
}

module.exports = { uploadFileToFileBrowser };
