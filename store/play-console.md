# Publishing Saga on Google Play

The store edition is the starter with these differences: updates come only from Google Play, and Saga doesn't read sites that forbid automated reading (IMDb) or have no public API (JustWatch, blu-ray.com). Files you export from IMDb can still be imported. The old Games and Doctor Who screens are left out.

## Build
`EDITION=play BUNDLETOOL=/path/to/bundletool.jar KS=… KSPW=… bash build.sh` gives `out/Saga.aab`. Use the **starter's key**, never the personal edition's. Never upload the personal edition.

## Creating the app
1. App ID `com.canonsync.starter`. It can never be changed or reused afterwards.
2. App signing: choose **use an existing key** and upload the starter's key with Google's PEPK tool, before the first release. With a key made by Google, the store version can't update copies already installed.
3. Each upload needs a higher version number than the last.

## Form answers (check them against the app before sending)
- **Ads:** no. **Paid or in-app purchases:** no. **News, health, finance, government:** no.
- **App access:** everything works without signing in. Trakt and the other accounts are optional.
- **Target audience:** 13 and over.
- **Content rating:** reference/entertainment app; no user-to-user communication, no violence or gambling of its own. Titles and posters come from outside catalogues.
- **Foreground service:** none (the store edition leaves out the old screens that used one).
- **Privacy policy:** a public web address with `privacy-policy.md`, with the contact address filled in.
- **Data safety:** the developer collects nothing. Google counts data sent off the phone to other companies, so go through its definitions for: titles looked up (app activity), user names for connected accounts (optional), all in transit over HTTPS. Data can be deleted in the app.

## Graphics
`graphics/`: icon 512×512, feature graphic 1024×500, phone screenshots 1080×1920. All data in them is made up.
