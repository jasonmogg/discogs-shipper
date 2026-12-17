# Label Autofill for Discogs (Chrome extension)

When the Discogs seller shipping label form opens, it:

1. Unchecks "Return address is different from Ship From address"
2. Fills in your phone number
3. Clears the email field
4. Clicks Save on the Ship From section, then confirms the validated address if asked
5. Enters package 13 x 13 x 1 in, 2 lb 0 oz
6. Clicks Calculate Rates, then Show more rates
7. Selects Media Mail
8. Ticks the QR code checkbox and the Media Mail eligibility checkbox

It stops there. It never buys the label: you review and click Buy yourself.

## Install

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** (top right).
3. Click **Load unpacked** and choose the `extension` folder in this directory.
4. Click the extension's toolbar icon (pin it from the puzzle-piece menu), enter your phone number, and click **Save**.

## Updating

After replacing the files, open `chrome://extensions` and click the reload arrow on
Label Autofill for Discogs, then reload the Discogs page.

## Use

Open an order's shipping label form on discogs.com and the autofill runs on its own. To run it
again, click the extension's toolbar icon and **Run autofill on this tab**. Insurance and Delivery
Confirmation are never switched on.

The on-page panel (log and field report) is hidden by default. Turn on "Show the on-page panel"
in settings to see each step; a yellow line means a field wasn't found.

## If a step doesn't work

The extension finds fields by their visible labels, since it was written without access to
the live Discogs form. If a step fails, turn the panel on in settings, click **Copy field report**, and
paste the result to Claude so the matching can be tuned to the real form.

The checkbox keywords (default `qr, media mail, certify, eligible, qualif`) and all values can be
changed on the settings page.

## Publishing to the Chrome Web Store

Everything for the store is in the `store` folder:

- `label-autofill-for-discogs-1.0.0.zip`: the package to upload
- `STORE_LISTING.md`: text for each field of the listing and privacy tabs
- `PRIVACY.md`: privacy policy to host at a public URL
- `screenshot-1280x800.png`: listing screenshot

Steps: register at https://chrome.google.com/webstore/devconsole (one-time $5 fee), click
**New item**, upload the zip, then fill in the listing from `STORE_LISTING.md` and submit for review.

For a later update, raise `version` in `extension/manifest.json`, zip the extension folder's
contents again (manifest.json at the top of the zip), and upload it under **Package**.
