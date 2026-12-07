# Auntie

A remote-control-friendly way to watch BBC iPlayer on Android TV. It works on older TVs that the BBC's own TV app no longer supports.

Auntie opens the real BBC iPlayer website (`www.bbc.co.uk/iplayer`) full screen in the TV's built-in browser engine (Android System WebView). It then changes how the site looks and how it responds to the remote.

> **Unofficial.** Auntie is not made, endorsed or supported by the BBC. BBC and BBC iPlayer are trademarks of the British Broadcasting Corporation.
>
> Auntie does not download, record, store or share any programmes. Everything is streamed from the BBC's website, exactly as in a web browser, and the BBC's own servers decide what can be played.
>
> You need a BBC account, and in the UK a TV Licence, to watch BBC iPlayer.

- [Features](#features)
- [Requirements](#requirements)
- [Installing](#installing)
- [First start: signing in](#first-start-signing-in)
- [Play Next](#play-next)
- [Using the remote](#using-the-remote)
- [Updating and uninstalling](#updating-and-uninstalling)
- [Checking a download is genuine](#checking-a-download-is-genuine)
- [Troubleshooting](#troubleshooting)
- [Building from source](#building-from-source)
- [How it works](#how-it-works)
- [Tests](#tests)
- [Notes and limits](#notes-and-limits)
- [Licence](#licence)

## Features

- **Remote control:**
  - D-pad navigation with a large pink focus ring
  - rows that slide like a TV app
  - OK to play
  - Back that returns you to the tile you came from
- **Watch mode:**
  - the programme fills the screen, with an on-screen bar showing time and progress
  - OK pauses or plays; ◀ skips back 10 s and ▶ forward 30 s
  - OK presses "Skip trailer" when it's showing
  - the remote's media, subtitle and channel buttons work
- **Who's watching?** Auntie asks at start-up, and again after 30 minutes away. Users are the BBC account's own profiles: the account holder plus any child profiles. Each keeps the BBC's own Continue Watching, watchlist and recommendations.
- **Auntie's header:**
  - for the account holder: Home, Channels, Categories, TV Guide, Watchlist, Search, and the profile switcher
  - for child profiles: a simplified header, while the BBC itself shows them a children's iPlayer
- **No cookie banner:** Auntie answers the BBC's cookie question for you with **Reject additional cookies**, so only the cookies the BBC says are strictly necessary are used.
- **Play Next on the TV's home screen:** your Continue Watching list appears in the TV's own Play Next row, with progress bars. Choose a card to open that episode in Auntie with Play ready. The row follows whichever profile last opened the iPlayer home page. See [Play Next](#play-next) to switch it on.
- **Starts where you left off:** the home page opens with your next Continue Watching episode focused, and programme pages open with Play focused.

## Requirements

- An **Android TV or Google TV** device running **Android 8.0 or later**. That includes TVs from Sony, Philips, TCL and others; Chromecast with Google TV; NVIDIA Shield; and similar boxes. Amazon Fire TV isn't tested.
- An up-to-date **Android System WebView** (see [Troubleshooting](#troubleshooting)).
- A BBC account. In the UK, you also need a TV Licence.
- To install: either a downloader app on the TV, or a computer with `adb` (Android's command-line tool) on the same network as the TV.

Video plays at up to **720p**. Android WebView supports Widevine DRM only at software security level (L3), which the BBC serves at that resolution.

## Installing

Auntie isn't on Google Play: Google doesn't allow apps that show someone else's website without the owner's permission. You install it yourself ("sideloading"), using one of these two methods.

### Method A: on the TV, with a downloader app (no computer needed)

1. On the TV, open **Google Play** and install **Downloader** by AFTVnews (free).
2. Allow Downloader to install apps. The menus vary by TV maker, but it's usually one of these:
   - **Android TV:** Settings › Device Preferences › Security & restrictions › Unknown sources › turn on **Downloader**.
   - **Google TV:** Settings › System › Privacy (or Apps) › Security & restrictions › Unknown sources › turn on **Downloader**.
3. Open Downloader and type this address into its URL box:
   `https://github.com/mike-schu/auntie/releases/latest/download/auntie.apk`
4. When the download finishes, choose **Install**, then **Open** (or **Done**).
5. Auntie appears in your apps row with a pink-and-purple **AUNTIE** banner. You may need to add it to your favourites: hold OK on it, or use the "+" at the end of the apps row.
6. Optional: delete the downloaded file in Downloader (it offers to), and turn Unknown sources back off for Downloader.

### Method B: from a computer, with adb

1. **Install adb** on your computer:
   - macOS: `brew install android-platform-tools`
   - Windows: install Google's "SDK Platform-Tools" and add the folder to your PATH.
   - Linux (Debian or Ubuntu): `sudo apt install adb`
2. **Turn on developer options on the TV.** Find the build number and press OK on it seven times, until it says you're a developer:
   - **Android TV:** Settings › Device Preferences › About › **Build**.
   - **Google TV:** Settings › System › About › **Android TV OS build**.
3. **Turn on debugging.** Go to Settings › Device Preferences (or System) › **Developer options**, then:
   - **Android 8 to 10:** turn on **USB debugging**, and **Network debugging** if your TV lists it separately.
   - **Android 11 or later:** turn on **Wireless debugging**, open it, and choose **Pair device with pairing code**.
4. **Find the TV's IP address:** Settings › Network & Internet › your network. It looks like `192.168.1.50`.
5. **Connect from the computer:**
   - **Android 8 to 10:**
     ```bash
     adb connect 192.168.1.50:5555
     ```
     Accept the "Allow debugging?" prompt on the TV. Ticking "Always allow from this computer" saves accepting it again.
   - **Android 11 or later:** use the pairing code and port shown on the TV, then connect to the port shown on the Wireless debugging screen:
     ```bash
     adb pair 192.168.1.50:37123
     adb connect 192.168.1.50:41234
     ```
6. **Download `auntie.apk`** from the [latest release](https://github.com/mike-schu/auntie/releases/latest), then install it:
   ```bash
   adb install -r auntie.apk
   ```
   It should print `Success`.
7. **Turn debugging off** on the TV when you've finished. Developer options › USB debugging / Wireless debugging › off.

## First start: signing in

1. Open **Auntie** from the TV's apps row.
2. iPlayer opens signed out. Move to **Sign in** with the D-pad, press OK, and sign in with your BBC account using the on-screen keyboard.
   - Tip: typing on a TV is slow. The **Google TV** app on your phone has a remote with a phone keyboard, which also works for Auntie.
   - Some BBC sign-in pages ask you to confirm your age or postcode; follow the prompts.
3. If the BBC asks to **select a profile**, pick one.
4. From then on, Auntie remembers you. Each time it starts, it asks **Who's watching?**. Choose a profile with ◀ ▶ and OK, or press Back to carry on as the current profile.

Child profiles are created and managed on the BBC website, under your BBC account settings ("Add child"). Auntie picks them up automatically.

## Play Next

Auntie puts the current profile's Continue Watching list into the TV home screen's **Play Next** row:
- episodes you've started, with a progress bar;
- the next episode of series you're following.

Choosing a card opens that episode in Auntie, ready to play.

- **Switch it on:** Play Next is off on some TVs. Go to Settings › Device Preferences › Home screen › Customise channels › **Play Next**, and turn it on. Some TVs have it under Settings › Apps or Channels instead.
- **When it updates:** whenever the iPlayer home page opens in Auntie, including at start-up. Signed out, the row is emptied.
- **Profiles:** the row shows the profile that last opened the home page. Switching to a child profile shows their list instead of yours.
- **Removing a card:** hold OK on it and choose Remove. A card for an episode still in your Continue Watching may come back the next time Auntie updates the row; to get rid of it for good, remove it from Continue Watching on iPlayer.

## Using the remote

### Browsing

| Button | What it does |
| --- | --- |
| ◀ ▲ ▶ ▼ | Move the pink focus ring. ◀ ▶ slide along a row; on the big banner at the top of the home page they show the previous or next programme. |
| OK | Open what's focused, or press the button that's focused. On a programme page, Play is focused when the page opens. |
| Back | Close an open menu or message banner. Otherwise go back a page, and focus returns to the tile you came from. On the first page, Back leaves Auntie. |
| Search / 🎤 | Open iPlayer's Search page (if your remote's search button reaches apps; some TVs keep it for Google Assistant). |

### Watching

| Button | What it does |
| --- | --- |
| OK, or ⏯ | Pause or play. If **Skip trailer** is showing, OK presses it. |
| ◀ / ⏪ | Back 10 seconds. |
| ▶ / ⏩ | Forward 30 seconds. |
| ▲ ▼ | Show the on-screen bar: play state, time and progress. |
| Subtitle (CC) button | Subtitles on or off. |
| Channel + / −, ⏭ / ⏮ | On a live channel: next or previous BBC channel. Otherwise: forward 30 s or back 10 s. |
| Back | Leave full screen. Press Back again to go back a page. |

Programmes go full screen by themselves when they start playing.

## Updating and uninstalling

- **To update**, install the new `auntie.apk` the same way you installed it. It replaces the old version and keeps your sign-in.
  - With adb: `adb install -r auntie.apk`
  - With Downloader: use the same address as before; it always fetches the latest release.
- **To uninstall:** Settings › Apps › Auntie › Uninstall, or `adb uninstall net.schumo.auntie`. This also removes your BBC sign-in from Auntie.

## Checking a download is genuine

Every release is signed with the same key. Its certificate is `CN=Auntie`, with this SHA-256 fingerprint:

```
5A:92:17:BA:DB:D7:84:AB:67:AF:C1:32:BB:4E:DB:E5:70:EB:C1:A6:0F:60:A5:2A:BB:BD:E3:E8:D2:22:A4:C4
```

To check a download, use `apksigner`, which comes with Android's build-tools (see [Building from source](#building-from-source)). It needs Java on the PATH:

```bash
export JAVA_HOME=/opt/homebrew/opt/openjdk PATH="/opt/homebrew/opt/openjdk/bin:$PATH"
/opt/homebrew/share/android-commandlinetools/build-tools/36.1.0/apksigner verify --print-certs auntie.apk
```

The line `Signer #1 certificate SHA-256 digest` should read `5a9217badbd784ab67afc132bb4edbe570ebc1a60f60a52abbbde3e8d222a4c4`.

Android also refuses to install an update signed with a different key over an installed copy. So once Auntie is installed, nobody else can replace it with a modified version without you uninstalling first.

## Troubleshooting

| Problem | What to try |
| --- | --- |
| **"App not installed"** when installing | You have a copy signed with a different key, for example one you built yourself. Uninstall Auntie first, then install again. |
| **Blank page, or the home page appears and then goes blank** | Update **Android System WebView**: open Google Play on the TV, search for "Android System WebView", and choose Update. Restart Auntie afterwards. |
| **Programme spins and never plays** | Usually an out-of-date WebView too (see above). Also check you're signed in, and that the programme plays on bbc.co.uk in a computer browser. |
| **Video plays but looks soft** | Expected: the BBC serves 720p to Android WebView. |
| **`adb connect` fails or says "unauthorized"** | Make sure debugging is on and the computer and TV are on the same network. Run `adb kill-server`, connect again, and accept the prompt on the TV. On Android 11 or later, pair again; the ports change. |
| **Something on a BBC page can't be reached with the remote** | The BBC changes its website from time to time. Please [open an issue](https://github.com/mike-schu/auntie/issues) saying which page, what you pressed and what happened. A photo of the screen helps. |

## Building from source

There's no Gradle project; `build.sh` drives the Android command-line tools directly. These steps are for macOS with Homebrew. On Linux, install the same tools and set the paths listed at the top of `build.sh`.

1. **Install the tools:**
   ```bash
   brew install openjdk android-commandlinetools android-platform-tools
   sdkmanager --sdk_root=/opt/homebrew/share/android-commandlinetools "build-tools;36.1.0" "platforms;android-34"
   ```
2. **Get the code:**
   ```bash
   git clone https://github.com/mike-schu/auntie.git
   cd auntie
   ```
3. **Create your own signing key**, once. Keep it outside the project folder: `.gitignore` blocks key files, but keeping them elsewhere is safer.
   ```bash
   openssl rand -base64 30 > ../auntie-signing.pass && chmod 600 ../auntie-signing.pass
   keytool -genkeypair -keystore ../auntie-signing.jks -storetype PKCS12 -alias auntie \
     -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=Auntie (my build)" \
     -storepass:file ../auntie-signing.pass -keypass:file ../auntie-signing.pass
   ```
   Your builds are signed with your key, not the release key. So you can't install them over a release copy (or the other way round) without uninstalling first.
4. **Tell the build where your TV is**, in a file called `auntie.local`, which git ignores:
   ```bash
   echo 'AUNTIE_TV=192.168.1.50:5555' > auntie.local
   ```
   Every setting `build.sh` reads is listed at the top of the script:
   - `AUNTIE_TV`
   - `AUNTIE_KEYSTORE`
   - `AUNTIE_KEYSTORE_PASS_FILE`
   - `ANDROID_SDK`
   - `ANDROID_BUILD_TOOLS`
   - `JAVA_HOME`
5. **Build:**
   ```bash
   ./build.sh            # builds auntie.apk
   ./build.sh install    # builds, installs on the TV and starts Auntie
   ```

**Making a release:** this is for whoever holds the release key.
1. Bump `versionCode` and `versionName` in `AndroidManifest.xml`.
2. Build with the release key.
3. Check the fingerprint (see [Checking a download is genuine](#checking-a-download-is-genuine)).
4. Attach `auntie.apk` to a GitHub release:
   ```bash
   gh release create vX.Y.Z auntie.apk
   ```

## How it works

| Part | What it does |
| --- | --- |
| `src/net/schumo/auntie/MainActivity.java` | One full-screen WebView showing BBC iPlayer. It handles remote buttons (Back, media, subtitles, channel, search), full screen, opening episodes from Play Next cards, and the "Who's watching?" timing. It allows protected (DRM) playback only for BBC sites. |
| `src/net/schumo/auntie/PlayNext.java` | Keeps Auntie's cards in the TV's Play Next row (Android's `TvContract.WatchNextPrograms`) in step with the list from the page. Cards are matched by BBC programme id and updated in place. |
| `assets/playnext.js` | On the iPlayer home page, reads the Continue Watching list the BBC sends with the page and passes it to `PlayNext.java`. |
| `assets/remote.js` | D-pad navigation, sliding rows, the focus ring, watch mode and its on-screen bar, where focus starts on each page, and answering the BBC cookie banner by pressing its own **Reject additional cookies** button. |
| `assets/header.js` | Auntie's header and menus, the BBC profile switcher, and the "Who's watching?" picker. |
| `assets/drm.js` | If the site asks for a Widevine security level the WebView can't offer, asks again at the level it does support (software). The BBC's licence server still decides what to serve. |
| `assets/auntie.css` | Hides the BBC's own menus and footers, stops tiles growing into preview cards, and styles Auntie's header, player and picker. |
| `make_banner.py` | Draws the launcher banner using only Python's standard library. |

The styling and header are added only to `www.bbc.co.uk` pages. BBC account pages, such as sign-in and the BBC's own profile picker, keep their own look but still work with the remote.

Profiles come from the BBC: Auntie reads the account's profile list from the BBC's session service, and switches profile through the BBC's own sign-in link, exactly as the BBC website's own switcher does.

## Tests

`tests/navigation.mjs` presses real remote buttons on the TV through `adb`. It reads the page through the WebView's debugging connection to check each step:
- start-up: the BBC cookie banner has been answered with "reject" without a key press, and the Continue Watching list has been handed to the Play Next row;
- choose a profile > home page > pick a programme > play it full screen > Back out;
- for the account holder: home page > Search > pick a result.

```bash
node tests/navigation.mjs                    # every profile (plays a few seconds of each programme)
node tests/navigation.mjs --no-play          # skip playback
node tests/navigation.mjs --user "Arthur"    # one profile
```

The tests need Node 22 or later, debugging turned on on the TV, Auntie installed and signed in, and `AUNTIE_TV` set (or `--tv host:port`). Screenshots of any failures are saved in `tests/output/`.

## Notes and limits

- Auntie depends on how the BBC's website is built. When the BBC changes it, parts of Auntie may need updating.
- **Debugging:** WebView remote debugging is switched on, because the tests use it. Anything with `adb` access to the TV can inspect Auntie's pages, so leave the TV's debugging options off when you're not developing.
- **Child profiles:** the BBC website lets anyone switch from a child profile to the account holder's without a password, and Auntie doesn't add one.
- **Remote buttons:** Auntie logs which buttons are pressed (`adb logcat -s Auntie:I`), to help map unusual remotes. Nothing leaves the TV.

## Licence

MIT; see [LICENSE](LICENSE).
