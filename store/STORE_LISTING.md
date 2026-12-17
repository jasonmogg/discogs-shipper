# Chrome Web Store listing: Label Autofill for Discogs

Copy each field below into the Chrome Web Store Developer Dashboard.

## Package
Upload `label-autofill-for-discogs-1.0.0.zip`.

## Store listing tab

**Name:** Label Autofill for Discogs

**Summary (max 132 characters):**
Fills the Discogs Purchase a Label form for you: phone, package size and weight, rates, and Media Mail with QR code.

**Category:** Tools

**Language:** English

**Description:**
Ship Discogs orders faster. When you open the "Purchase a Label" form on discogs.com, Label Autofill fills it in the way you ship every record:

• Unchecks "Return address is different from Ship From address"
• Fills in your phone number and clears the email field, then saves Ship From
• Confirms the validated address
• Enters your package size and weight (13 × 13 × 1 in, 2 lb by default)
• Clicks Calculate Rates, opens Show more rates, and selects Media Mail
• Ticks the QR code option and the Media Mail eligibility box

It never buys anything. You review the form and click Purchase yourself. Insurance and Delivery Confirmation are never switched on.

Everything is adjustable from the toolbar icon: phone number, dimensions, weight, shipping service, and which checkboxes to tick. You can also rerun the autofill from there.

Your settings stay in your browser. The extension sends nothing anywhere, makes no network requests and loads no remote code.

Not affiliated with, endorsed by, or sponsored by Discogs.

**Icon:** `extension/icons/icon128.png`

**Screenshot (1280×800):** `store/screenshot-1280x800.png`
(This one was made on a test copy of the form. A screenshot of the real form with your details blurred will look better.)

## Privacy practices tab

**Single purpose:**
Automatically fills in the Discogs "Purchase a Label" form with the seller's saved phone number, package size, weight and preferred shipping service.

**Permission justification, storage:**
Saves the seller's settings (phone number, package dimensions, weight, shipping service, checkbox keywords) so they can be reused on every label.

**Host permission justification (content script on https://www.discogs.com/\*):**
The extension has to read and fill the "Purchase a Label" form, which appears on discogs.com order pages.

**Remote code:** No, I am not using remote code.

**Data usage:** Leave every data type unchecked. The phone number is stored only in the user's own browser and is never collected or sent to the developer.

Tick all three certifications (no selling data, no unrelated use, no creditworthiness use).

**Privacy policy URL:** host `store/PRIVACY.md` somewhere public (for example a GitHub Gist or GitHub Pages) and paste the link. Replace `[your contact email]` in it first.

## Distribution tab
Visibility: **Unlisted** if it's just for you (only people with the link can install it), or **Public**.
