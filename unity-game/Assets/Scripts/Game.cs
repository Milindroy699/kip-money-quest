// Beat The Melt (Unity prototype): builds the whole game from code (no scene setup needed).
// World: a curved golden-hour street that scrolls past Kip. Rules: Rules.cs. HUD: Hud.cs.
using System.Collections.Generic;
using UnityEngine;

namespace Kip
{
    public static class Boot
    {
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Start()
        {
            if (Object.FindAnyObjectByType<Game>() == null) new GameObject("Game").AddComponent<Game>();
        }
    }

    public class Game : MonoBehaviour
    {
        const float ROAD_W = Rules.LANE_W * 3 + 1.6f;
        const float SEG = 7.5f;
        const int SIDE_COUNT = 30;

        Shader curved, sprite;
        Font font;
        Camera cam;
        Hud hud;
        AudioSource sfx, music;
        readonly Dictionary<string, AudioClip> clips = new Dictionary<string, AudioClip>();

        State s;
        enum Mode { Loading, Menu, Playing, Over }
        Mode mode = Mode.Loading;
        uint seed;

        // World pieces.
        Material roadMat, paveMat, kerbMat;
        readonly List<Transform> props = new List<Transform>();
        Transform world;
        Transform kip, melt;
        Material kipMat, meltMat;
        Transform kipShadow;
        ParticleSystem sparks;
        readonly Dictionary<int, GameObject> views = new Dictionary<int, GameObject>();
        readonly Dictionary<string, Stack<GameObject>> pools = new Dictionary<string, Stack<GameObject>>();
        readonly Dictionary<string, Material> mats = new Dictionary<string, Material>();
        float shake;
        float travelled;
        float camX;
        Material textMat;

        // Test aids (command line): -autoplay plays itself; -shot <file.png> -shotAt <sec> saves a frame and quits.
        bool autoplay;
        string shotPath;
        float shotAt = 8, runT;
        static string Arg(string name)
        {
            var a = System.Environment.GetCommandLineArgs();
            for (int i = 0; i < a.Length; i++) if (a[i] == name) return i + 1 < a.Length ? a[i + 1] : "";
            return null;
        }

        async void Start()
        {
            Application.targetFrameRate = 60;
            Application.runInBackground = true;
            QualitySettings.vSyncCount = 0;
            Screen.sleepTimeout = SleepTimeout.NeverSleep;
            curved = Resources.Load<Shader>("Shaders/Curved");
            sprite = Resources.Load<Shader>("Shaders/Sprite");
            if (curved == null) curved = Shader.Find("Kip/Curved");
            if (sprite == null) sprite = Shader.Find("Kip/Sprite");
            font = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");

            SetupCamera();
            SetupLight();
            hud = new Hud(font);
            hud.ShowLoading(true);
            SetupAudio();
            BuildStreet();
            BuildCharacters();

            Debug.Log("[Kip] loading models");
            // Never let a slow or failed model load block the game: play with whatever arrived.
            var load = Models.LoadAll(curved);
            float waitUntil = Time.realtimeSinceStartup + 12f;
            while (!load.IsCompleted && Time.realtimeSinceStartup < waitUntil) await System.Threading.Tasks.Task.Yield();
            if (load.IsFaulted) Debug.LogException(load.Exception);
            Debug.Log($"[Kip] models ready: {load.IsCompleted}");
            AddModelProps();

            seed = Rules.DailySeed();
            s = Rules.Create(seed);
            hud.ShowLoading(false);
            mode = Mode.Menu;
            hud.ShowMenu(true, PlayerPrefs.GetInt("best", 0));
            hud.onPlay = StartRun;
            autoplay = Arg("-autoplay") != null;
            shotPath = Arg("-shot");
            if (float.TryParse(Arg("-shotAt") ?? "", System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out var sa)) shotAt = sa;
            if (autoplay) StartRun();
            hud.onBoost = () => { if (s != null && Rules.Burst(s)) { Play("correct", 0.7f); shake = 0.2f; } };
        }

        // ---- Setup ----------------------------------------------------------------------------
        void SetupCamera()
        {
            cam = Camera.main;
            if (cam == null)
            {
                var go = new GameObject("Main Camera");
                go.tag = "MainCamera";
                cam = go.AddComponent<Camera>();
                go.AddComponent<AudioListener>();
            }
            cam.nearClipPlane = 0.1f;
            cam.farClipPlane = 320f;
            cam.clearFlags = CameraClearFlags.Skybox;
            var sky = new Material(Resources.Load<Shader>("Shaders/Sky") ?? Shader.Find("Kip/Sky"));
            RenderSettings.skybox = sky;
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogColor = new Color(1f, 0.8f, 0.68f);
            RenderSettings.fogStartDistance = 55;
            RenderSettings.fogEndDistance = 190;
        }

        void SetupLight()
        {
            var sun = new GameObject("Sun").AddComponent<Light>();
            sun.type = LightType.Directional;
            sun.color = new Color(1f, 0.82f, 0.62f);
            sun.intensity = 1.25f;
            sun.shadows = LightShadows.Soft;
            sun.shadowStrength = 0.55f;
            // Low golden-hour sun ahead and to the left, so shadows run back toward the camera.
            sun.transform.rotation = Quaternion.Euler(28, 160, 0);
            QualitySettings.shadowDistance = 55;
            QualitySettings.shadowCascades = 1;
            RenderSettings.ambientMode = UnityEngine.Rendering.AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = new Color(0.95f, 0.8f, 0.82f) * 0.85f;
            RenderSettings.ambientEquatorColor = new Color(0.95f, 0.72f, 0.66f) * 0.7f;
            RenderSettings.ambientGroundColor = new Color(0.55f, 0.42f, 0.46f) * 0.6f;
        }

        void SetupAudio()
        {
            sfx = gameObject.AddComponent<AudioSource>();
            music = gameObject.AddComponent<AudioSource>();
            music.loop = true;
            music.volume = 0.35f;
            foreach (var n in new[] { "coin", "bank", "hit", "correct", "wrong", "melt", "celebrate", "music_run" })
            {
                var c = Resources.Load<AudioClip>("Audio/" + n);
                if (c != null) clips[n] = c;
            }
            if (clips.TryGetValue("music_run", out var m)) music.clip = m;
        }

        void Play(string n, float vol = 1)
        {
            if (clips.TryGetValue(n, out var c)) sfx.PlayOneShot(c, vol);
        }

        Material Mat(string key, Color c, float emission = 0, Texture tex = null)
        {
            if (mats.TryGetValue(key, out var m)) return m;
            m = new Material(curved) { color = c };
            if (tex != null) m.mainTexture = tex;
            m.SetFloat("_Emission", emission);
            mats[key] = m;
            return m;
        }

        static GameObject Prim(PrimitiveType t, Transform parent, Vector3 pos, Vector3 scale, Material m)
        {
            var g = GameObject.CreatePrimitive(t);
            Object.Destroy(g.GetComponent<Collider>());
            g.transform.SetParent(parent, false);
            g.transform.localPosition = pos;
            g.transform.localScale = scale;
            g.GetComponent<Renderer>().sharedMaterial = m;
            return g;
        }

        // ---- Street -----------------------------------------------------------------------------
        void BuildStreet()
        {
            world = new GameObject("World").transform;
            // Road: one long strip (finely divided so the curve bends it smoothly), texture scrolls.
            var roadTex = Tex(256, 512, (x, y) =>
            {
                float n = Hash(x, y) * 0.06f;
                var c = new Color(0.42f + n, 0.43f + n, 0.47f + n);
                float lane = 256f / (ROAD_W / Rules.LANE_W);
                foreach (float lx in new[] { 128 - lane / 2, 128 + lane / 2 })
                    if (Mathf.Abs(x - lx) < 3 && (y % 128) > 20 && (y % 128) < 90) c = new Color(0.97f, 0.96f, 0.92f);
                return c;
            });
            roadMat = Mat("road", Color.white, 0, roadTex);
            roadMat.mainTextureScale = new Vector2(1, 26);
            Strip("Road", ROAD_W, 0, 0.0f, roadMat);

            var paveTex = Tex(128, 128, (x, y) => (x % 64 < 2 || y % 64 < 2) ? new Color(0.74f, 0.65f, 0.58f) : new Color(0.8f, 0.71f, 0.63f) * (0.97f + Hash(x, y) * 0.05f));
            paveMat = Mat("pave", Color.white, 0, paveTex);
            paveMat.mainTextureScale = new Vector2(2, 65);
            var kerbTex = Tex(32, 64, (x, y) => y < 32 ? new Color(0.12f, 0.13f, 0.16f) : new Color(0.95f, 0.76f, 0.19f));
            kerbMat = Mat("kerb", Color.white, 0, kerbTex);
            kerbMat.mainTextureScale = new Vector2(1, 120);
            var ground = Mat("ground", new Color(0.78f, 0.6f, 0.5f));
            foreach (int side in new[] { -1, 1 })
            {
                Strip("Pavement", 5, side * (ROAD_W / 2 + 2.5f), 0.22f, paveMat);
                Strip("Kerb", 0.35f, side * (ROAD_W / 2 + 0.1f), 0.28f, kerbMat);
                Strip("Ground", 60, side * (ROAD_W / 2 + 34), 0.01f, ground);
            }

            // Buildings both sides, recycled as you run.
            var windows = Tex(64, 128, (x, y) => ((x % 16) > 4 && (x % 16) < 12 && (y % 22) > 6 && (y % 22) < 16) ? new Color(0.55f, 0.72f, 0.82f) : Color.white);
            Color[] pastel = { new Color(0.96f, 0.62f, 0.55f), new Color(0.98f, 0.82f, 0.45f), new Color(0.55f, 0.8f, 0.78f), new Color(0.78f, 0.66f, 0.92f), new Color(0.97f, 0.73f, 0.8f), new Color(0.6f, 0.78f, 0.55f) };
            for (int i = 0; i < SIDE_COUNT; i++)
                foreach (int side in new[] { -1, 1 })
                {
                    var b = new GameObject("Building").transform;
                    b.SetParent(world, false);
                    float w = Random.Range(5f, 8f), h = Random.Range(5f, 13f), d = SEG - 0.4f;
                    var col = pastel[Random.Range(0, pastel.Length)];
                    var m = Mat("bld" + col, col, 0.05f, windows);
                    var body = Prim(PrimitiveType.Cube, b, new Vector3(0, h / 2, 0), new Vector3(w, h, d), m);
                    body.GetComponent<Renderer>().sharedMaterial.mainTextureScale = new Vector2(2, 3);
                    // A coloured awning over the shop front.
                    Prim(PrimitiveType.Cube, b, new Vector3(-side * (w / 2 + 0.5f), 3.2f, 0), new Vector3(1.2f, 0.15f, d * 0.85f), Mat("awn" + (i % 4), pastel[(i + 2) % pastel.Length] * 0.9f));
                    b.localPosition = new Vector3(side * (ROAD_W / 2 + 5 + w / 2), 0, i * SEG + Random.Range(0, 2f));
                    props.Add(b);
                }

            // Bunting across the road every so often.
            for (int i = 0; i < 6; i++)
            {
                var g = new GameObject("Bunting").transform;
                g.SetParent(world, false);
                Color[] flags = { new Color(0.95f, 0.3f, 0.3f), new Color(0.98f, 0.8f, 0.25f), new Color(0.3f, 0.75f, 0.45f), new Color(0.3f, 0.5f, 0.95f), new Color(0.9f, 0.4f, 0.85f) };
                for (int k = 0; k < 11; k++)
                {
                    float x = -ROAD_W / 2 - 2 + k * (ROAD_W + 4) / 10f;
                    float y = 7.2f - Mathf.Sin(k / 10f * Mathf.PI) * 0.9f;
                    var f = Prim(PrimitiveType.Cube, g, new Vector3(x, y, 0), new Vector3(0.5f, 0.6f, 0.04f), Mat("flag" + k % 5, flags[k % 5], 0.15f));
                    f.transform.localRotation = Quaternion.Euler(0, 0, 45);
                }
                g.localPosition = new Vector3(0, 0, i * SEG * 5 + 20);
                props.Add(g);
            }
        }

        void AddModelProps()
        {
            // Trees and lamps on the pavements (real models when they've loaded).
            string[] kinds = { "tree_flower", "lamp", "tree_palm", "lamp", "tree_street", "planter" };
            for (int i = 0; i < SIDE_COUNT; i += 3)
                foreach (int side in new[] { -1, 1 })
                {
                    string n = kinds[(i / 3 + (side > 0 ? 1 : 0)) % kinds.Length];
                    var g = Models.Spawn(n, world, side > 0 ? -0.55f : 0.55f);
                    if (g == null) continue;
                    g.transform.localPosition = new Vector3(side * (ROAD_W / 2 + 2.6f), 0.28f, i * SEG + SEG / 2);
                    props.Add(g.transform);
                }
        }

        void Strip(string name, float width, float x, float y, Material m)
        {
            var go = new GameObject(name);
            go.transform.SetParent(world, false);
            go.transform.localPosition = new Vector3(x, y, 0);
            var mf = go.AddComponent<MeshFilter>();
            var mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = m;
            // 260 m long from 20 m behind Kip, split into 2 m rows so it curves smoothly.
            const int rows = 130;
            var v = new Vector3[(rows + 1) * 2];
            var uv = new Vector2[v.Length];
            var tris = new int[rows * 6];
            for (int i = 0; i <= rows; i++)
            {
                float z = -20 + i * 2f;
                v[i * 2] = new Vector3(-width / 2, 0, z);
                v[i * 2 + 1] = new Vector3(width / 2, 0, z);
                uv[i * 2] = new Vector2(0, i / (float)rows);
                uv[i * 2 + 1] = new Vector2(1, i / (float)rows);
                if (i < rows)
                {
                    int t = i * 6, a = i * 2;
                    tris[t] = a; tris[t + 1] = a + 2; tris[t + 2] = a + 1;
                    tris[t + 3] = a + 1; tris[t + 4] = a + 2; tris[t + 5] = a + 3;
                }
            }
            var mesh = new Mesh { vertices = v, uv = uv, triangles = tris };
            mesh.RecalculateNormals();
            mesh.bounds = new Bounds(new Vector3(0, 0, 110), new Vector3(width, 40, 280));
            mf.sharedMesh = mesh;
            mr.receiveShadows = true;
            mr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
        }

        static float Hash(int x, int y) => Mathf.Repeat(Mathf.Sin(x * 12.9898f + y * 78.233f) * 43758.5453f, 1f);

        static Texture2D Tex(int w, int h, System.Func<int, int, Color> f)
        {
            var t = new Texture2D(w, h, TextureFormat.RGBA32, true) { wrapMode = TextureWrapMode.Repeat, anisoLevel = 4 };
            var px = new Color[w * h];
            for (int y = 0; y < h; y++)
                for (int x = 0; x < w; x++) px[y * w + x] = f(x, y);
            t.SetPixels(px);
            t.Apply(true);
            return t;
        }

        // ---- Characters -------------------------------------------------------------------------
        void BuildCharacters()
        {
            kip = SheetQuad("Kip", "Sprites/kip_run_sheet", 1.75f, 268f / 360f, out kipMat);
            melt = SheetQuad("Melt", "Sprites/melt_chase_sheet", 2.6f, 1.595f, out meltMat);
            kipMat.mainTextureScale = new Vector2(1 / 6f, 1 / 3f);
            meltMat.mainTextureScale = new Vector2(1 / 6f, 1 / 4f);
            // A soft round shadow under Kip.
            var dot = Tex(64, 64, (x, y) =>
            {
                float d = Vector2.Distance(new Vector2(x, y), new Vector2(31.5f, 31.5f)) / 32f;
                return new Color(0.2f, 0.12f, 0.2f, Mathf.Clamp01(1 - d) * 0.5f);
            });
            var sh = GameObject.CreatePrimitive(PrimitiveType.Quad);
            Destroy(sh.GetComponent<Collider>());
            sh.GetComponent<Renderer>().sharedMaterial = new Material(sprite) { mainTexture = dot };
            sh.transform.rotation = Quaternion.Euler(90, 0, 0);
            sh.transform.localScale = new Vector3(1.3f, 0.9f, 1);
            kipShadow = sh.transform;

            // Gold sparkles when you grab coins or bank.
            var ps = new GameObject("Sparks").AddComponent<ParticleSystem>();
            ps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            var main = ps.main;
            main.startLifetime = 0.5f;
            main.startSpeed = new ParticleSystem.MinMaxCurve(2f, 5f);
            main.startSize = new ParticleSystem.MinMaxCurve(0.12f, 0.3f);
            main.startColor = new Color(1f, 0.85f, 0.3f);
            main.gravityModifier = 0.6f;
            main.playOnAwake = false;
            main.maxParticles = 200;
            var em = ps.emission;
            em.rateOverTime = 0;
            var shape = ps.shape;
            shape.shapeType = ParticleSystemShapeType.Sphere;
            shape.radius = 0.3f;
            var r = ps.GetComponent<ParticleSystemRenderer>();
            r.material = new Material(Resources.Load<Shader>("Shaders/Particle")) { mainTexture = Tex(32, 32, (x, y) =>
            {
                float d = Vector2.Distance(new Vector2(x, y), new Vector2(15.5f, 15.5f)) / 16f;
                return new Color(1, 1, 1, Mathf.Clamp01(1 - d * d));
            }) };
            sparks = ps;
        }

        Transform SheetQuad(string name, string tex, float height, float aspect, out Material m)
        {
            var q = GameObject.CreatePrimitive(PrimitiveType.Quad);
            q.name = name;
            Destroy(q.GetComponent<Collider>());
            m = new Material(sprite) { mainTexture = Resources.Load<Texture2D>(tex) };
            q.GetComponent<Renderer>().sharedMaterial = m;
            var root = new GameObject(name + "Root").transform;
            q.transform.SetParent(root, false);
            q.transform.localScale = new Vector3(height * aspect, height, 1);
            q.transform.localPosition = new Vector3(0, height / 2, 0);
            return root;
        }

        static void Frame(Material m, int cols, int rows, int count, float fps, float t)
        {
            int f = (int)(t * fps) % count;
            int c = f % cols, r = f / cols;
            m.mainTextureOffset = new Vector2(c / (float)cols, 1 - (r + 1) / (float)rows);
        }

        // ---- Entities ---------------------------------------------------------------------------
        string Key(Ent e) => e.kind == Kind.Scooter ? "veh_" + Rules.VEHICLES[e.variant % Rules.VEHICLES.Length] : e.kind.ToString();

        GameObject Make(Ent e)
        {
            string key = Key(e);
            if (pools.TryGetValue(key, out var st) && st.Count > 0)
            {
                var r = st.Pop();
                r.SetActive(true);
                return r;
            }
            var g = new GameObject(key);
            g.transform.SetParent(world, false);
            var t = g.transform;
            Color gold = new Color(1f, 0.82f, 0.25f);
            switch (e.kind)
            {
                case Kind.Coin:
                {
                    var c = Prim(PrimitiveType.Cylinder, t, new Vector3(0, 1.0f, 0), new Vector3(0.84f, 0.05f, 0.84f), Mat("coin", gold, 0.45f));
                    c.transform.localRotation = Quaternion.Euler(90, 0, 0);
                    c.name = "spin";
                    break;
                }
                case Kind.Gate:
                {
                    var green = Mat("gate", new Color(0.13f, 0.7f, 0.45f), 0.1f);
                    Prim(PrimitiveType.Cube, t, new Vector3(-1.15f, 1.6f, 0), new Vector3(0.25f, 3.2f, 0.25f), green);
                    Prim(PrimitiveType.Cube, t, new Vector3(1.15f, 1.6f, 0), new Vector3(0.25f, 3.2f, 0.25f), green);
                    Prim(PrimitiveType.Cube, t, new Vector3(0, 3.35f, 0), new Vector3(2.8f, 0.75f, 0.2f), green);
                    var glow = GameObject.CreatePrimitive(PrimitiveType.Quad);
                    Destroy(glow.GetComponent<Collider>());
                    glow.transform.SetParent(t, false);
                    glow.transform.localPosition = new Vector3(0, 1.5f, 0);
                    glow.transform.localScale = new Vector3(2.1f, 3f, 1);
                    glow.GetComponent<Renderer>().sharedMaterial = new Material(sprite) { color = new Color(0.36f, 0.95f, 0.66f, 0.28f) };
                    Label(t, "INVEST", new Vector3(0, 3.35f, -0.12f), 0.075f, Color.white);
                    break;
                }
                case Kind.Sale:
                {
                    Prim(PrimitiveType.Cube, t, new Vector3(0, 0.5f, 0), new Vector3(2.0f, 1f, 1.2f), Mat("wood", new Color(0.6f, 0.41f, 0.25f)));
                    Prim(PrimitiveType.Cube, t, new Vector3(0, 2.4f, 0), new Vector3(2.4f, 0.12f, 1.6f), Mat("red", new Color(0.89f, 0.24f, 0.24f), 0.1f));
                    Prim(PrimitiveType.Cube, t, new Vector3(-1.05f, 1.45f, 0), new Vector3(0.08f, 1.9f, 0.08f), Mat("dark", new Color(0.17f, 0.17f, 0.2f)));
                    Prim(PrimitiveType.Cube, t, new Vector3(1.05f, 1.45f, 0), new Vector3(0.08f, 1.9f, 0.08f), Mat("dark", new Color(0.17f, 0.17f, 0.2f)));
                    Prim(PrimitiveType.Cube, t, new Vector3(0, 1.8f, -0.7f), new Vector3(2.0f, 0.55f, 0.06f), Mat("red", Color.red));
                    Label(t, "SALE 70% OFF", new Vector3(0, 1.8f, -0.75f), 0.03f, new Color(1f, 0.95f, 0.42f));
                    break;
                }
                case Kind.Fee:
                {
                    var stripes = Tex(64, 8, (x, y) => ((x + y) / 8) % 2 == 0 ? new Color(0.89f, 0.24f, 0.24f) : Color.white);
                    Prim(PrimitiveType.Cube, t, new Vector3(-1.1f, 0.45f, 0), new Vector3(0.12f, 0.9f, 0.12f), Mat("dark", new Color(0.17f, 0.17f, 0.2f)));
                    Prim(PrimitiveType.Cube, t, new Vector3(1.1f, 0.45f, 0), new Vector3(0.12f, 0.9f, 0.12f), Mat("dark", new Color(0.17f, 0.17f, 0.2f)));
                    Prim(PrimitiveType.Cube, t, new Vector3(0, 0.75f, 0), new Vector3(2.3f, 0.22f, 0.1f), Mat("fee", Color.white, 0.1f, stripes));
                    Prim(PrimitiveType.Cube, t, new Vector3(0, 1.25f, 0), new Vector3(0.9f, 0.4f, 0.06f), Mat("white", Color.white, 0.2f));
                    Label(t, "FEE", new Vector3(0, 1.25f, -0.05f), 0.045f, new Color(0.89f, 0.24f, 0.24f));
                    break;
                }
                case Kind.Magnet:
                case Kind.Shield:
                case Kind.Sip:
                {
                    var col = e.kind == Kind.Magnet ? new Color(0.9f, 0.25f, 0.25f) : e.kind == Kind.Shield ? new Color(0.2f, 0.45f, 0.85f) : new Color(0.06f, 0.46f, 0.43f);
                    var orb = Prim(PrimitiveType.Sphere, t, new Vector3(0, 1.2f, 0), Vector3.one * 0.8f, Mat("b" + e.kind, col, 0.45f));
                    orb.name = "spin";
                    Label(t, e.kind == Kind.Magnet ? "MAGNET" : e.kind == Kind.Shield ? "FD SHIELD" : "SIP", new Vector3(0, 2.0f, 0), 0.035f, Color.white);
                    break;
                }
                case Kind.Scooter:
                {
                    string n = Rules.VEHICLES[e.variant % Rules.VEHICLES.Length];
                    var v = Models.Vehicle(n, t);
                    if (v == null) Prim(PrimitiveType.Cube, t, new Vector3(0, 0.8f, 0), new Vector3(1.6f, 1.6f, 3.2f), Mat("veh", new Color(0.98f, 0.8f, 0.18f)));
                    break;
                }
                case Kind.Chasm:
                {
                    // The broken flyover: a dark gap across the road with warning barriers either end.
                    var gap = Prim(PrimitiveType.Cube, t, new Vector3(0, 0.02f, 7), new Vector3(ROAD_W + 10.5f, 0.05f, 12), Mat("gap", new Color(0.16f, 0.1f, 0.22f)));
                    gap.GetComponent<Renderer>().shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
                    var warn = Tex(64, 8, (x, y) => ((x + y) / 8) % 2 == 0 ? new Color(0.95f, 0.76f, 0.19f) : new Color(0.12f, 0.13f, 0.16f));
                    Prim(PrimitiveType.Cube, t, new Vector3(-ROAD_W / 2 - 1, 0.6f, 0.4f), new Vector3(3, 0.3f, 0.15f), Mat("warn", Color.white, 0.1f, warn));
                    Prim(PrimitiveType.Cube, t, new Vector3(ROAD_W / 2 + 1, 0.6f, 0.4f), new Vector3(3, 0.3f, 0.15f), Mat("warn", Color.white, 0.1f, warn));
                    Label(t, "EMERGENCY FUND JUMP", new Vector3(0, 4.2f, 0.5f), 0.07f, new Color(1f, 0.95f, 0.8f));
                    break;
                }
            }
            return g;
        }

        void Label(Transform parent, string text, Vector3 pos, float size, Color c)
        {
            var go = new GameObject("label");
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            var tm = go.AddComponent<TextMesh>();
            tm.font = font;
            tm.text = text;
            tm.fontSize = 64;
            tm.characterSize = size;
            tm.anchor = TextAnchor.MiddleCenter;
            tm.alignment = TextAlignment.Center;
            tm.fontStyle = FontStyle.Bold;
            tm.color = c;
            if (textMat == null) textMat = new Material(Resources.Load<Shader>("Shaders/Text")) { mainTexture = font.material.mainTexture };
            go.GetComponent<MeshRenderer>().sharedMaterial = textMat;
        }

        void Release(int id, GameObject g)
        {
            g.SetActive(false);
            if (!pools.TryGetValue(g.name, out var st)) pools[g.name] = st = new Stack<GameObject>();
            st.Push(g);
            views.Remove(id);
        }

        // ---- Loop -------------------------------------------------------------------------------
        void StartRun()
        {
            foreach (var kv in new List<KeyValuePair<int, GameObject>>(views)) Release(kv.Key, kv.Value);
            s = Rules.Create(seed);
            mode = Mode.Playing;
            hud.ShowMenu(false, 0);
            hud.ShowOver(false, null);
            hud.Toast("Swipe ← → for coins · ↑ to jump FEE bars", new Color(0.08f, 0.29f, 0.33f), 2.6f);
            if (music.clip != null) music.Play();
        }

        void Update()
        {
            float dt = Mathf.Min(Time.deltaTime, 0.05f);
            float t = Time.time;
            if (mode == Mode.Loading) return;

            float move;
            if (mode == Mode.Playing)
            {
                HandleInput();
                if (autoplay) Rules.Autopilot(s);
                float before = s.distance;
                Rules.Step(s, dt);
                move = s.distance - before;
                HandleEvents();
                if (s.over) EndRun();
            }
            else move = 8 * dt; // menu / game over: the street drifts past

            Scroll(move, t);
            SyncEntities(t);
            Characters(t, dt);
            CameraFollow(dt);
            if (s != null) hud.Update(s, dt);
            runT += Time.deltaTime;
            if (!string.IsNullOrEmpty(shotPath) && runT >= shotAt && mode != Mode.Loading)
            {
                ScreenCapture.CaptureScreenshot(shotPath);
                shotPath = null;
                Invoke(nameof(Quit), 1f);
            }
        }

        void Quit() => Application.Quit();

        void Scroll(float move, float t)
        {
            travelled += move;
            roadMat.mainTextureOffset = new Vector2(0, travelled / 10f);
            paveMat.mainTextureOffset = new Vector2(0, travelled / 4f);
            kerbMat.mainTextureOffset = new Vector2(0, travelled / 2.5f);
            foreach (var p in props)
            {
                var lp = p.localPosition;
                lp.z -= move;
                if (lp.z < -16) lp.z += SIDE_COUNT * SEG;
                p.localPosition = lp;
            }
            // The road gently drops away and S-bends, like the web game's curved world.
            Shader.SetGlobalFloat("_CurveY", 0.0011f);
            Shader.SetGlobalFloat("_CurveX", Mathf.Sin(travelled / 140f) * 0.0014f);
        }

        void SyncEntities(float t)
        {
            if (s == null) return;
            var alive = new HashSet<int>();
            foreach (var e in s.ents)
            {
                bool show = !(e.done && (e.kind == Kind.Coin || e.kind == Kind.Gate || e.kind == Kind.Magnet || e.kind == Kind.Shield || e.kind == Kind.Sip)) && e.z > -6 && e.z < 140;
                if (!show) continue;
                alive.Add(e.id);
                if (!views.TryGetValue(e.id, out var g)) { g = Make(e); views[e.id] = g; }
                float x = e.kind == Kind.Chasm ? 0 : e.lane * Rules.LANE_W;
                // Traffic slides between lanes rather than snapping.
                var p = g.transform.localPosition;
                if (e.kind == Kind.Scooter && views.ContainsKey(e.id)) x = Mathf.Lerp(p.x, x, 0.12f);
                g.transform.localPosition = new Vector3(x, 0, e.z);
                var spin = g.transform.Find("spin");
                if (spin != null) spin.localRotation = Quaternion.Euler(90, t * 180 + e.id * 20, 0);
            }
            foreach (var kv in new List<KeyValuePair<int, GameObject>>(views))
                if (!alive.Contains(kv.Key)) Release(kv.Key, kv.Value);
        }

        void Characters(float t, float dt)
        {
            float lx = s != null ? s.laneX * Rules.LANE_W : 0;
            float h = s != null ? Rules.JumpHeight(s) : 0;
            kip.position = new Vector3(lx, 0.25f + h, 0);
            kipShadow.position = new Vector3(lx, 0.27f, 0.1f);
            kipShadow.localScale = new Vector3(1.3f, 0.9f, 1) * (1 - Mathf.Min(h, 3) * 0.18f);
            if (mode == Mode.Playing || mode == Mode.Menu) Frame(kipMat, 6, 3, 18, 22, t);
            kipMat.color = s != null && s.hurtT > 0 && Mathf.Repeat(t * 20, 1) > 0.5f ? new Color(1, 0.6f, 0.6f, 0.75f) : Color.white;
            // The Melt follows behind: closer as the gap shrinks.
            float gap = s != null ? s.gap : 0.6f;
            // It looms up from the bottom of the screen as it closes in.
            float mz = -1.2f - gap * 4.2f;
            var mp = melt.position;
            melt.position = new Vector3(Mathf.Lerp(mp.x, lx * 0.5f - 1.2f, dt * 2), -1.1f + (1 - gap) * 0.8f + Mathf.Sin(t * 2.4f) * 0.15f, Mathf.Lerp(mp.z, mz, dt * 3));
            Frame(meltMat, 6, 4, 24, 12, t);
        }

        void CameraFollow(float dt)
        {
            float lx = s != null ? s.laneX * Rules.LANE_W : 0;
            camX = Mathf.Lerp(camX, lx * 0.55f, dt * 6);
            bool portrait = Screen.height > Screen.width;
            cam.fieldOfView = portrait ? 72 : 58;
            var shakeV = shake > 0 ? Random.insideUnitSphere * shake * 0.4f : Vector3.zero;
            shake = Mathf.Max(0, shake - dt);
            cam.transform.position = new Vector3(camX, portrait ? 4.0f : 3.4f, -6.2f) + shakeV;
            cam.transform.LookAt(new Vector3(camX * 1.1f, 1.3f, 7f));
            // Billboards: Kip and The Melt always face the camera (turning only around the vertical).
            var face = Quaternion.Euler(0, cam.transform.eulerAngles.y, 0);
            kip.rotation = face;
            melt.rotation = face;
        }

        // ---- Input ------------------------------------------------------------------------------
        Vector2 downAt;
        bool down, used;

        void HandleInput()
        {
            if (Input.GetKeyDown(KeyCode.LeftArrow) || Input.GetKeyDown(KeyCode.A)) Rules.Input(s, "left");
            if (Input.GetKeyDown(KeyCode.RightArrow) || Input.GetKeyDown(KeyCode.D)) Rules.Input(s, "right");
            if (Input.GetKeyDown(KeyCode.UpArrow) || Input.GetKeyDown(KeyCode.W)) Rules.Input(s, "jump");
            if (Input.GetKeyDown(KeyCode.Space) && Rules.Burst(s)) Play("correct", 0.7f);

            // Swipes (one finger; a quick tap on the left/right half also changes lane).
            bool isDown = Input.touchCount > 0 ? Input.GetTouch(0).phase != TouchPhase.Ended && Input.GetTouch(0).phase != TouchPhase.Canceled : Input.GetMouseButton(0);
            Vector2 pos = Input.touchCount > 0 ? Input.GetTouch(0).position : (Vector2)Input.mousePosition;
            if (isDown && !down)
            {
                if (hud.OverUI(pos)) return;
                down = true; used = false; downAt = pos;
            }
            else if (isDown && down && !used)
            {
                var d = pos - downAt;
                float min = Mathf.Max(30f, Screen.dpi > 0 ? Screen.dpi * 0.12f : 40f);
                if (d.magnitude > min)
                {
                    used = true;
                    if (Mathf.Abs(d.x) > Mathf.Abs(d.y)) Rules.Input(s, d.x > 0 ? "right" : "left");
                    else if (d.y > 0) Rules.Input(s, "jump");
                }
            }
            else if (!isDown && down)
            {
                if (!used) Rules.Input(s, downAt.x < Screen.width / 2f ? "left" : "right");
                down = false;
            }
        }

        // ---- Events -----------------------------------------------------------------------------
        void HandleEvents()
        {
            var red = new Color(0.89f, 0.24f, 0.24f);
            var green = new Color(0.08f, 0.54f, 0.33f);
            foreach (var e in s.events)
            {
                switch (e.kind)
                {
                    case EvKind.Coin:
                        Play("coin", 0.5f);
                        Burst(8);
                        break;
                    case EvKind.Bank:
                        Play("bank");
                        hud.Toast(e.amount > 0 ? $"BANKED +₹{e.amount}" : "NOTHING TO BANK", green, 0.9f);
                        if (e.amount > 0) Burst(30);
                        break;
                    case EvKind.AutoBank:
                        hud.Toast($"SIP +₹{e.amount}", new Color(0.06f, 0.46f, 0.43f), 0.7f);
                        break;
                    case EvKind.Sale:
                        Play("hit"); shake = 0.3f; Vibrate();
                        hud.Toast($"IMPULSE BUY −₹{e.amount}", red, 0.9f);
                        break;
                    case EvKind.Fee:
                        Play("hit"); shake = 0.2f; Vibrate();
                        hud.Toast($"FEE −₹{e.amount}", red, 0.9f);
                        break;
                    case EvKind.Scooter:
                        Play("hit"); shake = 0.35f; Vibrate();
                        hud.Toast($"CRASH! −₹{e.amount}", red, 0.9f);
                        break;
                    case EvKind.Blocked:
                        hud.Toast("SHIELD SAVED YOU!", new Color(0.18f, 0.44f, 0.84f), 0.9f);
                        break;
                    case EvKind.Booster:
                        Play("correct", 0.7f);
                        hud.Toast(e.booster == Kind.Magnet ? "COIN MAGNET!" : e.booster == Kind.Shield ? "FD SHIELD!" : "SIP AUTO-BANK!", new Color(0.18f, 0.44f, 0.84f), 0.9f);
                        break;
                    case EvKind.Combo:
                        if (e.amount == 3) hud.Banner("3X", "COIN STREAK!");
                        break;
                    case EvKind.Leap:
                        Play("celebrate");
                        hud.Toast("JUMP CLEARED!", green, 1.2f);
                        break;
                    case EvKind.LevelUp:
                        hud.Banner($"LEVEL {e.amount}", "Keep saving!");
                        break;
                }
            }
            s.events.Clear();
        }

        void Burst(int n)
        {
            sparks.transform.position = new Vector3(s.laneX * Rules.LANE_W, 1.3f, 0.6f);
            sparks.Emit(n);
        }

        static void Vibrate()
        {
#if UNITY_ANDROID || UNITY_IOS
            // Handheld.Vibrate is long; only use it for hits.
            Handheld.Vibrate();
#endif
        }

        void EndRun()
        {
            mode = Mode.Over;
            music.Stop();
            Play(s.outcome == "fell" ? "wrong" : "melt");
            int score = Rules.Score(s);
            int best = PlayerPrefs.GetInt("best", 0);
            if (score > best) { PlayerPrefs.SetInt("best", score); PlayerPrefs.Save(); }
            string why = s.outcome == "fell"
                ? $"Not enough in your Jump Fund (needed ₹{Rules.JumpNeed(s.level)})."
                : "The Melt caught you! Idle coins melt. Bank them at INVEST gates.";
            hud.ShowOver(true, $"{why}\n\nScore ₹{score}{(score > best ? "  · NEW BEST!" : "")}\nBanked ₹{Mathf.RoundToInt(s.banked)} · {Mathf.RoundToInt(s.distance)} m");
        }
    }
}
