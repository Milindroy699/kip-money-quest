# Beat The Melt: Unity prototype

The phone version of the web game (`../web-game`), built in Unity 6 for iOS and Android.

**Prototype scope:**
- One endless run through a curved, golden-hour street.
- Kip and The Melt as animated sprite sheets.
- Coins, INVEST gates, SALE stalls, FEE bars and traffic (the 3D models from the web game).
- Boosters (magnet, FD shield, SIP), Boost and the Emergency Fund Jump.
- Swipe controls, HUD, sounds, a best score, and the menu and game-over screens.

The rules in `Assets/Scripts/Rules.cs` are a line-by-line port of `web-game/src/game.ts`. For the same seed they produce the same road and the same result, which was checked by running both side by side.

## First-time setup (about 30 minutes, mostly downloads)

1. Free about 25 GB of disk.
2. Install **Unity Hub** (unity.com/download) and sign in with a free Unity account (Personal licence).
3. In Hub > Installs, add **Unity 6 LTS** (6000.x) with these modules:
   - **iOS Build Support**
   - **Android Build Support**, including OpenJDK and Android SDK & NDK Tools.
4. In Hub > Projects, choose **Add > Add project from disk** and pick this `unity-game` folder. Open it with Unity 6.
   - The first open takes a few minutes: it downloads glTFast and imports the assets.
5. In Unity's top menu, choose **Kip > Set up project**.
6. Press **Play** to try it in the editor:
   - Arrow keys or A/D change lanes, W/↑ jumps, Space boosts.
   - Mouse drags work as swipes.

## Phone builds

- **Android:** run **Kip > Build Android (APK)**. This writes `Builds/Android/BeatTheMelt.apk`. Copy the file to the phone and open it (allow installing from unknown sources).
- **iPhone:** run **Kip > Build iOS (Xcode project)**. Open `Builds/iOS/Unity-iPhone.xcodeproj` in Xcode, pick your team under Signing, then plug in the phone and press Run.

From the command line (no editor window):

```bash
/Applications/Unity/Hub/Editor/<version>/Unity.app/Contents/MacOS/Unity -batchmode -quit \
  -projectPath unity-game -executeMethod Kip.ProtoBuild.BuildAndroid -logFile -
```

## How it's put together

| File | What it does |
|---|---|
| `Assets/Scripts/Rules.cs` | Game rules (no rendering): lanes, spawning, The Melt, banking, boosters, the Jump Fund |
| `Assets/Scripts/Game.cs` | Builds the world from code, runs the loop, handles touch and keys, effects and sound |
| `Assets/Scripts/Hud.cs` | HUD, menu and game over (uGUI, built in code) |
| `Assets/Scripts/Models.cs` | Loads the `.glb` models with glTFast, normalises and orients them, applies the clay shader |
| `Assets/Resources/Shaders/` | `Curved` (clay look plus the curved-world bend), `Sprite` (Kip and The Melt), `Sky` |
| `Assets/StreamingAssets/models/` | The web game's models, with textures converted from WebP to PNG for glTFast |
| `Assets/Editor/ProtoBuild.cs` | One-click project setup and phone builds |

The scene is empty on purpose: `Boot` in `Game.cs` creates everything at start-up, so there's nothing to wire up in the editor.

**App id:** `com.finlit.beatthemelt`, separate from the Kip: Money Quest app (`com.finlit.kipmoneyquest`).
