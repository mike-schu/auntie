# Auntie

A remote-control-friendly way to watch BBC iPlayer on Android TV. It works on older TVs that the BBC's own TV app no longer supports.

Auntie opens the real BBC iPlayer website (`www.bbc.co.uk/iplayer`) full screen in the TV's built-in browser engine (Android System WebView). It then changes how the site looks and how it responds to the remote.

> **Unofficial.** Auntie is not made, endorsed or supported by the BBC. BBC and BBC iPlayer are trademarks of the British Broadcasting Corporation.
>
> Auntie does not download, record, store or share any programmes. Everything is streamed from the BBC's website, exactly as in a web browser, and the BBC's own servers decide what can be played.
>
> You need a BBC account, and in the UK a TV Licence, to watch BBC iPlayer.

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
  - for the account holder: Home, Channels, Categories, TV Guide, Watchlist, Search, 🎤 Voice, and the profile switcher
  - for child profiles: a simplified header, while the BBC itself shows them a children's iPlayer
- **Voice search:** the 🎤 Voice tab (or the remote's search button) uses the TV's Google voice input.
- **Starts where you left off:** the home page opens with your next Continue Watching episode focused, and programme pages open with Play focused.

## Requirements

- An Android TV running Android 8.0 or later, with an up-to-date **Android System WebView**.
- Video plays at up to 720p. Android WebView supports Widevine DRM only at software security level (L3), which the BBC serves at that resolution.
- A computer with `adb` to install Auntie onto the TV.

## Installing

Auntie isn't on Google Play. Download `auntie.apk` from the [latest release](https://github.com/mike-schu/auntie/releases/latest) and install it on the TV.

**From a computer**, with network debugging turned on on the TV (see below):

```bash
adb connect <tv-ip-address>:5555
adb install -r auntie.apk
```

**On the TV itself**, install a downloader app such as *Downloader*, allow it to install unknown apps, and open the release link in it.

Release APKs are signed with a certificate whose SHA-256 fingerprint is:

```
39:b2:b4:41:1b:1f:9f:33:70:1e:a5:4e:42:76:0f:0f:b8:fa:20:f1:99:86:3b:5c:a9:42:22:98:2d:c4:6a:bb
```

## Building

There's no Gradle project; `build.sh` drives the Android command-line tools directly.

On macOS with Homebrew:

```bash
brew install openjdk android-commandlinetools android-platform-tools
sdkmanager --sdk_root=/opt/homebrew/share/android-commandlinetools "build-tools;36.1.0" "platforms;android-34"
```

Create a signing key once, outside the project folder:

```bash
keytool -genkeypair -keystore ../auntie-signing.jks -alias auntie -keyalg RSA -keysize 2048 -validity 10000
printf '%s' 'the-password-you-chose' > ../auntie-signing.pass && chmod 600 ../auntie-signing.pass
```

Turn on network debugging on the TV: open Settings › Device Preferences › About and press OK on "Build" seven times, then turn on Developer options › USB debugging or Network debugging.

Then tell the build where the TV is, in a file called `auntie.local` (it's ignored by git):

```bash
echo 'AUNTIE_TV=192.168.1.50:5555' > auntie.local
```

Build and install:

```bash
./build.sh install
```

The settings `build.sh` reads, and their defaults, are listed at the top of the script.

The first time Auntie starts, sign in to your BBC account on the TV. After that it remembers you.

## How it works

| Part | What it does |
| --- | --- |
| `src/net/schumo/auntie/MainActivity.java` | One full-screen WebView showing BBC iPlayer. It handles remote buttons (Back, media, subtitles, channel, search), voice input, full screen, and the "Who's watching?" timing. It allows protected (DRM) playback only for BBC sites. |
| `assets/remote.js` | D-pad navigation, sliding rows, the focus ring, watch mode and its on-screen bar, and where focus starts on each page. |
| `assets/header.js` | Auntie's header and menus, the BBC profile switcher, and the "Who's watching?" picker. |
| `assets/drm.js` | If the site asks for a Widevine security level the WebView can't offer, asks again at the level it does support (software). The BBC's licence server still decides what to serve. |
| `assets/auntie.css` | Hides the BBC's own menus and footers, stops tiles growing into preview cards, and styles Auntie's header, player and picker. |
| `make_banner.py` | Draws the launcher banner using only Python's standard library. |

The styling and header are added only to `www.bbc.co.uk` pages. BBC account pages, such as sign-in and the BBC's own profile picker, keep their own look but still work with the remote.

## Tests

`tests/navigation.mjs` presses real remote buttons on the TV through `adb`. It reads the page through the WebView's debugging connection to check each step:
- choose a profile > home page > pick a programme > play it full screen > Back out;
- for the account holder: home page > Search > pick a result.

```bash
node tests/navigation.mjs            # every profile
node tests/navigation.mjs --no-play  # skip playback
```

Node 22 or later is needed. Screenshots of any failures are saved in `tests/output/`.

## Notes and limits

- Auntie depends on how the BBC's website is built. When the BBC changes it, parts of Auntie may need updating.
- WebView remote debugging is switched on, because the tests use it. Anything with `adb` access to the TV can inspect Auntie's pages, so turn network debugging off on the TV when you're not developing.
- The BBC website lets anyone switch from a child profile to the account holder's without a password.

## Licence

MIT; see [LICENSE](LICENSE).
